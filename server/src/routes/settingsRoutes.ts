import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import multer from 'multer';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { isValidGstin, normalizeGstin, validateAndDeriveStateCode } from '../utils/gst';
import { recordAudit, getClientIp } from '../services/auditService';
import { requireAdmin } from '../middleware/permissionsMiddleware';
import { isEmailConfigured } from '../services/emailService';

const router = Router();

const PNG_DATA_URL_PREFIX = 'data:image/png;base64,';
const JPEG_DATA_URL_PREFIX = 'data:image/jpeg;base64,';

export function isAllowedStoredLogo(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    (val.startsWith(PNG_DATA_URL_PREFIX) || val.startsWith(JPEG_DATA_URL_PREFIX))
  );
}

function parseStoredLogo(val: unknown): { mime: 'image/png' | 'image/jpeg'; buffer: Buffer } | null {
  if (!isAllowedStoredLogo(val)) return null;
  const isPng = val.startsWith(PNG_DATA_URL_PREFIX);
  const base64Part = val.slice(isPng ? PNG_DATA_URL_PREFIX.length : JPEG_DATA_URL_PREFIX.length);
  if (!base64Part) return null;
  return {
    mime: isPng ? 'image/png' : 'image/jpeg',
    buffer: Buffer.from(base64Part, 'base64'),
  };
}

const DEFAULT_COMPANY_SETTINGS = {
  id: 'default',
  companyName: 'MAHARSHI INDUSTRIES PVT. LTD.',
  tagline: 'Solutions for a Smarter World',
  addressLine1: '506, 5th Floor, Aarya Epoch, Opp. Passport Seva Kendra - 2,',
  addressLine2: 'Vijay Cross Road, Navrangpura',
  city: 'Ahmedabad',
  state: 'Gujarat',
  stateCode: '24',
  pincode: '380 009',
  phone: '+91-079-27495348, 27470712, 27470713',
  fax: '079-27470714',
  email: 'info@miplsolns.com',
  website: 'www.miplsolns.com',
  cinNo: 'U31501GJ2014PTC078341',
  gstin: '24AAJCM0488L1Z4',
  panNo: 'AAJCM0488L',
  isoCertText: 'ISO 9001 BUREAU VERITAS Certification',
  managingDirectorName: 'MAHARSHI INDUSTRIES PVT. LTD.',
  jurisdictionCity: 'Ahmedabad',
  defaultTerms: [
    'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.',
    'Material damaged in transit will be returned at vendor cost.',
    'Quality inspection certificate required prior to dispatch.',
  ],
  defaultPaymentTerms:
    '50% After acceptance of PO.\n50% against successful testing video before dispatch; faulty components shall be replaced free of cost.',
  defaultDeliveryTerms:
    'The Delivery at 506, Aarya Epoch, Nr. Vijay Cross Road, Opp. Passport Seva Kendra, Navrangpura, Ahmedabad, Gujarat - 380009 Within 25 Days from the date of PO.\nMaterial damaged in transit will be returned at vendor cost.\nQuality inspection certificate required prior to dispatch.',
};

const settingsUpdateSchema = z.object({
  companyName: z.string().trim().min(1).max(200).optional(),
  tagline: z.string().trim().max(300).optional(),
  addressLine1: z.string().trim().max(300).optional(),
  addressLine2: z.string().trim().max(300).optional(),
  city: z.string().trim().max(100).optional(),
  state: z.string().trim().max(100).optional(),
  stateCode: z.string().trim().max(10).optional(),
  pincode: z.string().trim().max(20).optional(),
  phone: z.string().trim().max(100).optional(),
  fax: z.string().trim().max(100).optional(),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email address')
    .optional(),
  website: z.string().trim().max(200).optional(),
  cinNo: z.string().trim().max(100).optional(),
  gstin: z.string().trim().max(50).optional(),
  panNo: z
    .string()
    .trim()
    .max(50)
    .transform((v) => v.toUpperCase())
    .refine((v) => v === '' || /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(v), 'PAN must match format AAAAA9999A')
    .optional(),
  isoCertText: z.string().trim().max(200).optional(),
  managingDirectorName: z.string().trim().max(200).optional(),
  jurisdictionCity: z.string().trim().max(100).optional(),
  defaultTerms: z.array(z.string()).optional(),
  // Phase 6B fix 4: separate default payment & delivery terms
  defaultPaymentTerms: z.string().trim().max(2000).optional(),
  defaultDeliveryTerms: z.string().trim().max(4000).optional(),
  // Phase 6B fix 1: only null (to clear) is allowed via PUT; uploads go through POST /api/settings/logo
  logoUrl: z.null().optional(),
  // Phase 6B step 4: bank details for the PO PDF
  bankName: z.string().trim().max(200).optional(),
  bankAccountNumber: z.string().trim().max(60).optional(),
  bankIfscCode: z.string().trim().max(30).optional(),
});

function serializeSettings(settings: any) {
  // Phase 6B step 4: expose only whether email is configured — never values.
  // Phase 6B fix 1: expose only hasLogo + /api/settings/logo URL (never arbitrary/legacy strings).
  const validLogo = isAllowedStoredLogo(settings?.logoUrl);
  return {
    ...settings,
    hasLogo: validLogo,
    logoUrl: validLogo ? '/api/settings/logo' : null,
    emailConfigured: isEmailConfigured(),
  };
}

// GET /api/settings
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    let settings = await prisma.companySettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      settings = await prisma.companySettings.create({
        data: DEFAULT_COMPANY_SETTINGS,
      });
    }
    res.json({ success: true, data: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
});

// POST /api/settings/logo (Admin only — Phase 6B step 4)
// PNG/JPG only, max 1 MB, magic-byte checked; stored as a data URL.
const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'image/png' || file.mimetype === 'image/jpeg') cb(null, true);
    else cb(new Error('Logo must be a PNG or JPG image'));
  },
});

router.post('/logo', requireAdmin, (req: AuthRequest, res: Response, next: NextFunction) => {
  logoUpload.single('logo')(req, res, async (err: any) => {
    try {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Logo must be at most 1 MB'
            : err.message || 'Invalid logo upload';
        res.status(400).json({ success: false, error: message });
        return;
      }
      const file = (req as any).file as Express.Multer.File | undefined;
      if (!file) {
        res.status(400).json({ success: false, error: 'Logo file is required' });
        return;
      }
      const buf = file.buffer;
      const isPng = buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!isPng && !isJpeg) {
        res.status(400).json({ success: false, error: 'Logo must be a PNG or JPG image' });
        return;
      }

      const mime = isPng ? 'image/png' : 'image/jpeg';
      const logoUrl = `${isPng ? PNG_DATA_URL_PREFIX : JPEG_DATA_URL_PREFIX}${buf.toString('base64')}`;
      if (!isAllowedStoredLogo(logoUrl)) {
        res.status(400).json({ success: false, error: 'Logo must be a PNG or JPG image' });
        return;
      }

      const existing = await prisma.companySettings.findUnique({ where: { id: 'default' } });
      const settings = existing
        ? await prisma.companySettings.update({ where: { id: 'default' }, data: { logoUrl } })
        : await prisma.companySettings.create({ data: { ...DEFAULT_COMPANY_SETTINGS, logoUrl, id: 'default' } });

      await recordAudit(prisma, {
        userId: req.user?.id ?? null,
        action: 'SETTINGS_UPDATED',
        entityType: 'CompanySettings',
        entityId: 'default',
        summary: 'Updated company logo',
        before: { logoUploaded: !!existing?.logoUrl },
        after: { logoUploaded: true },
        ip: getClientIp(req),
      });

      res.json({ success: true, data: serializeSettings(settings) });
    } catch (error) {
      next(error);
    }
  });
});

// GET /api/settings/logo — serves validated PNG/JPEG binary logo
router.get('/logo', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const settings = await prisma.companySettings.findUnique({ where: { id: 'default' } });
    const parsed = parseStoredLogo(settings?.logoUrl);
    if (!parsed) {
      res.status(404).json({ success: false, error: 'Company logo not configured' });
      return;
    }

    res.setHeader('Content-Type', parsed.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'no-store');
    res.send(parsed.buffer);
  } catch (error) {
    next(error);
  }
});

// DELETE /api/settings/logo (Admin only — audited)
router.delete('/logo', requireAdmin, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.companySettings.findUnique({ where: { id: 'default' } });
    const settings = existing
      ? await prisma.companySettings.update({
          where: { id: 'default' },
          data: { logoUrl: null },
        })
      : await prisma.companySettings.create({
          data: { ...DEFAULT_COMPANY_SETTINGS, id: 'default', logoUrl: null },
        });

    await recordAudit(prisma, {
      userId: req.user?.id ?? null,
      action: 'SETTINGS_UPDATED',
      entityType: 'CompanySettings',
      entityId: 'default',
      summary: 'Removed company logo',
      before: { logoUploaded: isAllowedStoredLogo(existing?.logoUrl) },
      after: { logoUploaded: false },
      ip: getClientIp(req),
    });

    res.json({ success: true, data: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
});

// PUT /api/settings (Admin only — Phase 6B step 4)
router.put('/', requireAdmin, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid settings payload',
      });
      return;
    }

    const existing = await prisma.companySettings.findUnique({ where: { id: 'default' } });
    const data = { ...parsed.data };

    // Phase 5 step 1 + fix 3: GSTIN validated when given; state validated
    // against the official GST state list; stateCode re-derived from the
    // GSTIN prefix or the (changed) state name, and GSTIN/state mismatches
    // are rejected.
    if (data.gstin !== undefined) {
      data.gstin = normalizeGstin(data.gstin);
      if (!isValidGstin(data.gstin)) {
        res.status(400).json({ success: false, error: 'Invalid GSTIN format' });
        return;
      }
    }
    if (data.state !== undefined || data.gstin !== undefined || data.stateCode !== undefined) {
      const effectiveState = data.state ?? existing?.state ?? '';
      const effectiveGstin = data.gstin !== undefined ? data.gstin : existing?.gstin || '';
      const check = validateAndDeriveStateCode({
        state: effectiveState,
        stateCode: data.stateCode,
        gstin: effectiveGstin,
      });
      if (check.error) {
        res.status(400).json({ success: false, error: check.error });
        return;
      }
      if (data.state !== undefined || data.gstin !== undefined) {
        data.stateCode = check.stateCode;
      }
    }

    const settings = existing
      ? await prisma.companySettings.update({
          where: { id: 'default' },
          data,
        })
      : await prisma.companySettings.create({
          data: {
            ...DEFAULT_COMPANY_SETTINGS,
            ...data,
            id: 'default',
          },
        });

    // Phase 6A step 4: audit company settings changes
    await recordAudit(prisma, {
      userId: req.user?.id ?? null,
      action: 'SETTINGS_UPDATED',
      entityType: 'CompanySettings',
      entityId: 'default',
      summary: 'Updated company settings',
      before: existing
        ? {
            companyName: existing.companyName,
            state: existing.state,
            stateCode: existing.stateCode,
            gstin: existing.gstin,
            panNo: existing.panNo,
            email: existing.email,
            defaultPaymentTerms: existing.defaultPaymentTerms,
            defaultDeliveryTerms: existing.defaultDeliveryTerms,
            hasBankDetails: !!existing.bankAccountNumber,
            logoUploaded: !!existing.logoUrl,
          }
        : null,
      after: {
        companyName: settings.companyName,
        state: settings.state,
        stateCode: settings.stateCode,
        gstin: settings.gstin,
        panNo: settings.panNo,
        email: settings.email,
        defaultPaymentTerms: settings.defaultPaymentTerms,
        defaultDeliveryTerms: settings.defaultDeliveryTerms,
        hasBankDetails: !!settings.bankAccountNumber,
        logoUploaded: !!settings.logoUrl,
      },
      ip: getClientIp(req),
    });

    res.json({ success: true, data: serializeSettings(settings) });
  } catch (error) {
    next(error);
  }
});

export default router;
