import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { isValidGstin, normalizeGstin, validateAndDeriveStateCode } from '../utils/gst';
import { recordAudit, getClientIp } from '../services/auditService';

const router = Router();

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
  email: z.string().trim().max(200).optional(),
  website: z.string().trim().max(200).optional(),
  cinNo: z.string().trim().max(100).optional(),
  gstin: z.string().trim().max(50).optional(),
  panNo: z.string().trim().max(50).optional(),
  isoCertText: z.string().trim().max(200).optional(),
  managingDirectorName: z.string().trim().max(200).optional(),
  jurisdictionCity: z.string().trim().max(100).optional(),
  defaultTerms: z.array(z.string()).optional(),
  logoUrl: z.string().max(1000).nullable().optional(),
});

// GET /api/settings
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    let settings = await prisma.companySettings.findUnique({ where: { id: 'default' } });
    if (!settings) {
      settings = await prisma.companySettings.create({
        data: DEFAULT_COMPANY_SETTINGS,
      });
    }
    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
});

// PUT /api/settings
router.put('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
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
          }
        : null,
      after: {
        companyName: settings.companyName,
        state: settings.state,
        stateCode: settings.stateCode,
        gstin: settings.gstin,
        panNo: settings.panNo,
        email: settings.email,
      },
      ip: getClientIp(req),
    });

    res.json({ success: true, data: settings });
  } catch (error) {
    next(error);
  }
});

export default router;
