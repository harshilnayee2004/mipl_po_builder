import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { calculatePOFinancials, generateTempPoNumber, recalculateVendorTotals } from '../utils/poHelpers';
import { syncSequenceFromImportedPoNumber } from '../services/poNumberService';
import { resolveStateCode, resolveTaxType } from '../utils/gst';
import { isAllowedStoredLogo } from './settingsRoutes';

const router = Router();

const importVendorSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(200),
  code: z.string().trim().max(80).optional().default(''),
  contactPerson: z.string().trim().max(150).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  phone: z.string().trim().max(50).optional().default(''),
  address: z.string().trim().max(500).optional().default(''),
  gstin: z.string().trim().max(40).optional().default(''),
  pan: z.string().trim().max(40).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  stateCode: z.string().trim().max(20).optional().default(''),
  category: z.string().trim().max(100).optional().default(''),
  status: z.enum(['Active', 'Inactive']).optional().default('Active'),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
});

const importProductSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().max(80).optional().default(''),
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  unit: z.string().trim().max(40).optional().default('Pcs'),
  standardRate: z.coerce.number().min(0).optional().default(0),
  taxPercent: z.coerce.number().min(0).max(100).optional().default(18),
  category: z.string().trim().max(100).optional().default(''),
  stockQty: z.coerce.number().min(0).nullable().optional(),
  sku: z.string().trim().max(100).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

const importPOItemSchema = z.object({
  productId: z.string().nullable().optional(),
  srNo: z.coerce.number().int().min(1).optional(),
  description: z.string().trim().max(2000).optional().default('Imported Item'),
  qty: z.coerce.number().min(0).optional().default(1),
  unit: z.string().trim().max(40).optional().default('Pcs'),
  rate: z.coerce.number().min(0).optional().default(0),
  discountPercent: z.coerce.number().min(0).max(100).optional().default(0),
  taxPercent: z.coerce.number().min(0).max(100).optional().default(18),
  hsnCode: z.string().trim().max(20).optional().default(''),
});

const importMilestoneSchema = z.object({
  id: z.string().optional(),
  percentage: z.coerce.number().min(0).max(100).optional().default(0),
  condition: z.string().optional().default(''),
  dueDate: z.string().optional().default(''),
});

const importPOSchema = z.object({
  id: z.string().optional(),
  poNumber: z.string().trim().max(120).optional().default(''),
  poDate: z.string().trim().max(40).optional().default(() => new Date().toISOString().split('T')[0]),
  dateOfSupply: z.string().trim().max(40).optional().default(() => new Date().toISOString().split('T')[0]),
  reverseCharge: z.enum(['Y', 'N']).optional().default('N'),
  state: z.string().trim().max(100).optional().default('Gujarat'),
  stateCode: z.string().trim().max(10).optional().default('24'),
  panNo: z.string().trim().max(30).optional().default(''),
  fax: z.string().trim().max(100).nullable().optional(),
  phone: z.string().trim().max(100).nullable().optional(),
  email: z.string().trim().max(200).nullable().optional(),
  currency: z.string().trim().max(10).optional().default('INR'),
  vendorId: z.string().nullable().optional(),
  vendorName: z.string().trim().max(200).optional().default('Vendor'),
  contactPerson: z.string().trim().max(150).optional().default(''),
  vendorPhone: z.string().trim().max(50).optional().default(''),
  vendorEmail: z.string().trim().max(200).optional().default(''),
  vendorAddress: z.string().trim().max(500).optional().default(''),
  vendorGstNo: z.string().trim().max(40).optional().default(''),
  vendorState: z.string().trim().max(100).optional().default(''),
  deliveryAddress: z.string().trim().max(1000).optional().default(''),
  billingAddress: z.string().trim().max(1000).optional().default(''),
  items: z.array(importPOItemSchema).optional().default([]),
  taxRate: z.coerce.number().min(0).max(100).optional().default(18),
  grandTotal: z.coerce.number().min(0).optional(),
  amountInWords: z.string().trim().max(500).optional().default(''),
  paymentTermsMilestones: z.array(importMilestoneSchema).optional().default([]),
  termsAndConditions: z.array(z.string()).optional().default([]),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(['Draft', 'Pending', 'Approved', 'Sent', 'Completed', 'Cancelled']).optional().default('Approved'),
});

const importReminderSchema = z.object({
  id: z.string().optional(),
  poId: z.string().nullable().optional(),
  poNumber: z.string().trim().max(120).nullable().optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional().default(''),
  reminderDate: z.string().trim().min(1).max(40),
  repeat: z.enum(['None', 'Daily', 'Weekly', 'Monthly']).optional().default('None'),
  status: z.enum(['Pending', 'Completed', 'Overdue']).optional().default('Pending'),
  is_read: z.boolean().optional().default(false),
  email_to_send: z.string().trim().max(200).nullable().optional(),
  phone_no_to_send: z.string().trim().max(50).nullable().optional(),
});

const importSettingsSchema = z.object({
  companyName: z.string().trim().min(1).max(200),
  tagline: z.string().trim().max(300).optional().default(''),
  addressLine1: z.string().trim().max(300).optional().default(''),
  addressLine2: z.string().trim().max(300).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  pincode: z.string().trim().max(20).optional().default(''),
  phone: z.string().trim().max(100).optional().default(''),
  fax: z.string().trim().max(100).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  website: z.string().trim().max(200).optional().default(''),
  cinNo: z.string().trim().max(100).optional().default(''),
  gstin: z.string().trim().max(50).optional().default(''),
  panNo: z.string().trim().max(50).optional().default(''),
  isoCertText: z.string().trim().max(200).optional().default(''),
  managingDirectorName: z.string().trim().max(150).optional().default(''),
  jurisdictionCity: z.string().trim().max(100).optional().default('Ahmedabad'),
  defaultTerms: z.array(z.string()).optional().default([]),
  defaultPaymentTerms: z.string().trim().max(2000).optional().default(''),
  defaultDeliveryTerms: z.string().trim().max(4000).optional().default(''),
  logoUrl: z.string().max(500).nullable().optional(),
});

const importLocalSchema = z.object({
  vendors: z.array(importVendorSchema).optional().default([]),
  products: z.array(importProductSchema).optional().default([]),
  purchaseOrders: z.array(importPOSchema).optional().default([]),
  reminders: z.array(importReminderSchema).optional().default([]),
  settings: importSettingsSchema.nullable().optional(),
});

// POST /api/import/local
// One-time idempotent import of legacy browser localStorage (pf_*) data into PostgreSQL.
router.post('/local', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = importLocalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Invalid localStorage import payload',
      });
      return;
    }

    const { vendors, products, purchaseOrders, reminders, settings } = parsed.data;
    const actorId = req.user!.id;
    const actorName = req.user!.name || req.user!.email;

    const result = await prisma.$transaction(async (tx) => {
      let importedVendors = 0;
      let skippedVendors = 0;
      let importedProducts = 0;
      let skippedProducts = 0;
      let importedPurchaseOrders = 0;
      let skippedPurchaseOrders = 0;
      let importedReminders = 0;
      let skippedReminders = 0;
      let settingsImported = false;

      const vendorIdMap = new Map<string, string>();
      const vendorNameMap = new Map<string, string>();
      const productIdMap = new Map<string, string>();
      const poNumberToDbIdMap = new Map<string, string>();
      const touchedVendorIds = new Set<string>();

      // Preload existing vendors for fast name/code resolution
      const existingVendors = await tx.vendor.findMany({
        select: { id: true, code: true, name: true },
      });
      for (const ev of existingVendors) {
        vendorIdMap.set(ev.id, ev.id);
        vendorNameMap.set(ev.name.trim().toLowerCase(), ev.id);
      }

      // 1. Import Vendors idempotently (by code or exact lowercase name)
      for (let i = 0; i < vendors.length; i++) {
        const v = vendors[i];
        const normalizedName = v.name.trim();
        const code =
          v.code.trim() ||
          `IMP-V-${normalizedName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12).toUpperCase() || i + 1}`;

        const matchByCode = await tx.vendor.findUnique({ where: { code } });
        const existingId = matchByCode?.id || vendorNameMap.get(normalizedName.toLowerCase());

        if (existingId) {
          if (v.id) vendorIdMap.set(v.id, existingId);
          vendorNameMap.set(normalizedName.toLowerCase(), existingId);
          skippedVendors++;
          continue;
        }

        const created = await tx.vendor.create({
          data: {
            name: normalizedName,
            code,
            contactPerson: v.contactPerson,
            email: v.email,
            phone: v.phone,
            address: v.address,
            gstin: v.gstin,
            pan: v.pan,
            state: v.state,
            stateCode: v.stateCode,
            category: v.category,
            status: v.status,
            rating: v.rating ?? null,
            notes: v.notes ?? null,
          },
        });

        if (v.id) vendorIdMap.set(v.id, created.id);
        vendorIdMap.set(created.id, created.id);
        vendorNameMap.set(normalizedName.toLowerCase(), created.id);
        importedVendors++;
      }

      // 2. Import Products idempotently (by code)
      for (let i = 0; i < products.length; i++) {
        const p = products[i];
        const code =
          p.code.trim() ||
          `IMP-P-${p.name.trim().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12).toUpperCase() || i + 1}`;

        const existing = await tx.product.findUnique({ where: { code } });
        if (existing) {
          if (p.id) productIdMap.set(p.id, existing.id);
          skippedProducts++;
          continue;
        }

        const created = await tx.product.create({
          data: {
            code,
            name: p.name.trim(),
            description: p.description,
            unit: p.unit || 'Pcs',
            standardRate: p.standardRate,
            taxPercent: p.taxPercent,
            category: p.category,
            stockQty: p.stockQty ?? null,
            sku: p.sku ?? null,
            isActive: p.isActive,
          },
        });

        if (p.id) productIdMap.set(p.id, created.id);
        productIdMap.set(created.id, created.id);
        importedProducts++;
      }

      // 3. Import Purchase Orders idempotently (keyed on poNumber; keeps existing PO numbers)
      for (const po of purchaseOrders) {
        const poNumber = po.poNumber.trim() || (await generateTempPoNumber(tx));
        const parsedImportedNumber = await syncSequenceFromImportedPoNumber(tx, poNumber);

        const existingPO = await tx.purchaseOrder.findUnique({
          where: { poNumber },
          select: { id: true, vendorId: true },
        });
        if (existingPO) {
          poNumberToDbIdMap.set(poNumber, existingPO.id);
          skippedPurchaseOrders++;
          continue;
        }

        const resolvedVendorId =
          (po.vendorId ? vendorIdMap.get(po.vendorId) : undefined) ||
          vendorNameMap.get((po.vendorName || '').trim().toLowerCase()) ||
          null;

        const rawItems =
          po.items && po.items.length > 0
            ? po.items.map((item, idx) => ({
                productId: item.productId ? productIdMap.get(item.productId) || null : null,
                srNo: item.srNo ?? idx + 1,
                description: item.description.trim() || `Item ${idx + 1}`,
                qty: item.qty,
                unit: item.unit || 'Pcs',
                rate: item.rate,
                discountPercent: item.discountPercent ?? 0,
                taxPercent: item.taxPercent ?? po.taxRate ?? 18,
                hsnCode: (item as any).hsnCode || '',
              }))
            : [
                {
                  productId: null,
                  srNo: 1,
                  description: 'Imported Purchase Order Item',
                  qty: 1,
                  unit: 'Pcs',
                  rate: Number(po.grandTotal || 0),
                  discountPercent: 0,
                  taxPercent: po.taxRate ?? 18,
                },
              ];

        // Phase 5 fix 4: resolve the tax type from the linked vendor record
        // (its GSTIN/state/stateCode) when present, not only the PO payload.
        const vendorRecordForTax = resolvedVendorId
          ? await tx.vendor.findUnique({
              where: { id: resolvedVendorId },
              select: { gstin: true, state: true, stateCode: true },
            })
          : null;
        const importTax = resolveTaxType({
          companyState: po.state || 'Gujarat',
          companyStateCode: po.stateCode || '',
          vendorState: vendorRecordForTax?.state || po.vendorState,
          vendorStateCode: vendorRecordForTax?.stateCode || '',
          vendorGstin: vendorRecordForTax?.gstin || po.vendorGstNo,
        });

        const financials = calculatePOFinancials(rawItems, po.taxRate ?? 18, {
          taxType: importTax.taxType ?? 'INTRA',
        });

        const createdPO = await tx.purchaseOrder.create({
          data: {
            poNumber,
            poDate: po.poDate,
            dateOfSupply: po.dateOfSupply,
            reverseCharge: po.reverseCharge,
            state: po.state,
            stateCode: po.stateCode,
            panNo: po.panNo,
            fax: po.fax ?? null,
            phone: po.phone ?? null,
            email: po.email ?? null,
            currency: po.currency,
            projectCode: parsedImportedNumber?.projectCode ?? null,
            vendorId: resolvedVendorId,
            vendorName: po.vendorName.trim() || 'Vendor',
            contactPerson: po.contactPerson,
            vendorPhone: po.vendorPhone,
            vendorEmail: po.vendorEmail,
            vendorAddress: po.vendorAddress,
            vendorGstNo: po.vendorGstNo,
            vendorState: po.vendorState,
            deliveryAddress: po.deliveryAddress,
            billingAddress: po.billingAddress,
            subtotal: financials.subtotal,
            taxRate: financials.taxRate,
            taxAmount: financials.taxAmount,
            cgstAmount: financials.cgstAmount,
            sgstAmount: financials.sgstAmount,
            igstAmount: financials.igstAmount,
            taxType: financials.taxType,
            vendorStateCode:
              importTax.vendorStateCode ||
              resolveStateCode({ state: po.vendorState, gstin: po.vendorGstNo }),
            gstSplitStored: true,
            roundOff: financials.roundOff,
            grandTotal: financials.grandTotal,
            amountInWords: po.amountInWords,
            paymentTermsMilestones: po.paymentTermsMilestones,
            termsAndConditions: po.termsAndConditions,
            notes: po.notes ?? null,
            status: po.status,
            createdById: actorId,
            createdByName: actorName,
            items: {
              create: financials.items,
            },
            activityLogs: {
              create: {
                poNumber,
                actorId,
                actorName,
                action: 'Imported',
                details: 'Imported from legacy browser localStorage',
              },
            },
          },
        });

        poNumberToDbIdMap.set(poNumber, createdPO.id);
        if (resolvedVendorId) {
          touchedVendorIds.add(resolvedVendorId);
        }
        importedPurchaseOrders++;
      }

      for (const vId of touchedVendorIds) {
        await recalculateVendorTotals(tx, vId);
      }

      // 4. Import Reminders idempotently (by title + reminderDate + poNumber)
      for (const r of reminders) {
        const normalizedPoNum = r.poNumber?.trim() || null;
        const existingReminder = await tx.reminder.findFirst({
          where: {
            title: r.title.trim(),
            reminderDate: r.reminderDate.trim(),
            poNumber: normalizedPoNum,
          },
          select: { id: true },
        });

        if (existingReminder) {
          skippedReminders++;
          continue;
        }

        const linkedPoId = normalizedPoNum ? poNumberToDbIdMap.get(normalizedPoNum) ?? null : null;

        await tx.reminder.create({
          data: {
            poId: linkedPoId,
            poNumber: normalizedPoNum,
            title: r.title.trim(),
            description: r.description,
            reminderDate: r.reminderDate.trim(),
            repeat: r.repeat,
            status: r.status,
            is_read: r.is_read,
            email_to_send: r.email_to_send ?? null,
            phone_no_to_send: r.phone_no_to_send ?? null,
            createdById: actorId,
          },
        });
        importedReminders++;
      }

      // 5. Import Company Settings only if DB has no settings row yet
      if (settings) {
        const existingSettings = await tx.companySettings.findUnique({ where: { id: 'default' } });
        if (!existingSettings) {
          await tx.companySettings.create({
            data: {
              id: 'default',
              companyName: settings.companyName,
              tagline: settings.tagline,
              addressLine1: settings.addressLine1,
              addressLine2: settings.addressLine2,
              city: settings.city,
              state: settings.state,
              pincode: settings.pincode,
              phone: settings.phone,
              fax: settings.fax,
              email: settings.email,
              website: settings.website,
              cinNo: settings.cinNo,
              gstin: settings.gstin,
              panNo: settings.panNo,
              isoCertText: settings.isoCertText,
              managingDirectorName: settings.managingDirectorName,
              jurisdictionCity: settings.jurisdictionCity,
              defaultTerms: settings.defaultTerms,
              defaultPaymentTerms: settings.defaultPaymentTerms ?? '',
              defaultDeliveryTerms: settings.defaultDeliveryTerms ?? '',
              logoUrl: isAllowedStoredLogo(settings.logoUrl) ? settings.logoUrl : null,
            },
          });
          settingsImported = true;
        }
      }

      return {
        imported: {
          vendors: importedVendors,
          products: importedProducts,
          purchaseOrders: importedPurchaseOrders,
          reminders: importedReminders,
          settings: settingsImported ? 1 : 0,
        },
        skipped: {
          vendors: skippedVendors,
          products: skippedProducts,
          purchaseOrders: skippedPurchaseOrders,
          reminders: skippedReminders,
          settings: settings && !settingsImported ? 1 : 0,
        },
      };
    });

    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

export default router;
