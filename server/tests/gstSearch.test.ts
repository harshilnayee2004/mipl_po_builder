import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';

async function resetTestDatabase() {
  await prisma.lowStockEmailState.deleteMany();
  await prisma.stockMovement.deleteMany();
  await prisma.goodsReceiptLine.deleteMany();
  await prisma.goodsReceipt.deleteMany();
  await prisma.pOActivityLog.deleteMany();
  await prisma.pOAttachment.deleteMany();
  await prisma.pOItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.product.deleteMany();
  await prisma.companySettings.deleteMany();
  await prisma.poSequence.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.reminder.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
}

async function createAndLoginUser(opts: {
  name: string;
  email: string;
  isAdmin?: boolean;
  hasPoAccess?: boolean;
  hasImsAccess?: boolean;
}) {
  const password = 'SecretPass123!';
  const hashedPassword = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      name: opts.name,
      email: opts.email.toLowerCase(),
      password: hashedPassword,
      isAdmin: opts.isAdmin ?? false,
      hasPoAccess: opts.hasPoAccess ?? true,
      hasImsAccess: opts.hasImsAccess ?? true,
      mustChangePassword: false,
    },
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password });
  expect(loginRes.status).toBe(200);
  return { user, cookie: loginRes.headers['set-cookie'] };
}

describe('Phase 5 GST Split and Inventory Search Tests', () => {
  beforeAll(async () => {
    const dbUrl = new URL(process.env.DATABASE_URL!);
    expect(dbUrl.pathname).toBe('/po_builder_test');
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await resetTestDatabase();
    await prisma.$disconnect();
  });

  it('intra-state 18% splits into CGST 9% + SGST 9%', async () => {
    const editor = await createAndLoginUser({ name: 'GST Editor', email: 'gst-intra@test.local' });
    const v = await prisma.vendor.create({
      data: { name: 'Gujarat Vendor', code: 'GST-GJ1', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: v.id,
        vendorName: 'Gujarat Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Intra Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });

    expect(res.status).toBe(201);
    const po = res.body.data;
    expect(po.taxType).toBe('INTRA');
    expect(po.vendorStateCode).toBe('24');
    expect(po.subtotal).toBe(2000);
    expect(po.cgstAmount).toBe(180);
    expect(po.sgstAmount).toBe(180);
    expect(po.igstAmount).toBe(0);
    expect(po.taxAmount).toBe(360);
    expect(po.grandTotal).toBe(2360);
    expect(po.items[0].cgstAmount).toBe(180);
    expect(po.items[0].sgstAmount).toBe(180);
    expect(po.items[0].igstAmount).toBe(0);
    expect(po.items[0].taxAmount).toBe(360);
  });

  it('inter-state 18% is fully IGST (vendor state resolved from GSTIN)', async () => {
    const editor = await createAndLoginUser({ name: 'GST Editor', email: 'gst-inter@test.local' });
    await prisma.vendor.create({
      data: { name: 'Maharashtra Vendor', code: 'GST-MH1', gstin: '27FSQPK8765M1ZI', state: 'Maharashtra', stateCode: '27', status: 'Active' },
    });

    const res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Maharashtra Vendor',
        vendorState: 'Maharashtra',
        vendorGstNo: '27FSQPK8765M1ZI',
        status: 'Approved',
        items: [{ description: 'Inter Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });

    expect(res.status).toBe(201);
    const po = res.body.data;
    expect(po.taxType).toBe('INTER');
    expect(po.vendorStateCode).toBe('27');
    expect(po.cgstAmount).toBe(0);
    expect(po.sgstAmount).toBe(0);
    expect(po.igstAmount).toBe(360);
    expect(po.taxAmount).toBe(360);
    expect(po.grandTotal).toBe(2360);
    expect(po.items[0].igstAmount).toBe(360);
    expect(po.items[0].cgstAmount).toBe(0);
  });

  it('mixed per-line GST rates (0/5/12/18/28) split correctly', async () => {
    const editor = await createAndLoginUser({ name: 'GST Editor', email: 'gst-mixed@test.local' });
    const v = await prisma.vendor.create({
      data: { name: 'Gujarat Vendor', code: 'GST-GJ2', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: v.id,
        vendorName: 'Gujarat Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [
          { description: 'Rate 18', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 },
          { description: 'Rate 5', qty: 10, unit: 'Pcs', rate: 100, taxPercent: 5 },
          { description: 'Rate 12', qty: 4, unit: 'Pcs', rate: 250, taxPercent: 12 },
          { description: 'Rate 0', qty: 1, unit: 'Pcs', rate: 500, taxPercent: 0 },
          { description: 'Rate 28', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 28 },
        ],
      });

    expect(res.status).toBe(201);
    const po = res.body.data;
    expect(po.subtotal).toBe(6500);
    expect(po.cgstAmount).toBe(545); // 180 + 25 + 60 + 0 + 280
    expect(po.sgstAmount).toBe(545);
    expect(po.igstAmount).toBe(0);
    expect(po.taxAmount).toBe(1090);
    expect(po.grandTotal).toBe(7590);

    const byDesc = new Map(po.items.map((i: any) => [i.description, i]));
    expect(byDesc.get('Rate 5').cgstAmount).toBe(25);
    expect(byDesc.get('Rate 12').sgstAmount).toBe(60);
    expect(byDesc.get('Rate 0').taxAmount).toBe(0);
    expect(byDesc.get('Rate 28').cgstAmount).toBe(280);
  });

  it('rounds per-line GST amounts to 2 decimals', async () => {
    const editor = await createAndLoginUser({ name: 'GST Editor', email: 'gst-round@test.local' });
    const v = await prisma.vendor.create({
      data: { name: 'Gujarat Vendor', code: 'GST-GJ3', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: v.id,
        vendorName: 'Gujarat Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [
          // 333.33 @ 18% -> CGST 29.9997 rounds to 30.00, SGST 30.00
          { description: 'Round A', qty: 1, unit: 'Pcs', rate: 333.33, taxPercent: 18 },
          // 3 x 10.15 = 30.45 @ 12% -> CGST 1.827 rounds to 1.83, SGST 1.83
          { description: 'Round B', qty: 3, unit: 'Pcs', rate: 10.15, taxPercent: 12 },
        ],
      });

    expect(res.status).toBe(201);
    const po = res.body.data;
    expect(po.items[0].cgstAmount).toBe(30);
    expect(po.items[0].sgstAmount).toBe(30);
    expect(po.items[1].cgstAmount).toBe(1.83);
    expect(po.items[1].sgstAmount).toBe(1.83);
    expect(po.subtotal).toBe(363.78);
    expect(po.cgstAmount).toBe(31.83);
    expect(po.sgstAmount).toBe(31.83);
    expect(po.taxAmount).toBe(63.66);
    expect(po.grandTotal).toBe(427);
    expect(po.roundOff).toBe(-0.44);
  });

  it('blocks finalise (POST, PUT and PATCH) when the vendor state is missing', async () => {
    const editor = await createAndLoginUser({ name: 'GST Editor', email: 'gst-block@test.local' });

    // Direct finalise on create is rejected
    const directRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Stateless Vendor',
        status: 'Approved',
        items: [{ description: 'Blocked Item', qty: 1, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(directRes.status).toBe(400);
    expect(directRes.body.error).toMatch(/vendor state is required/i);

    // Draft creation without a vendor state is fine...
    const draftRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Stateless Vendor',
        status: 'Draft',
        items: [{ description: 'Blocked Item', qty: 1, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(draftRes.status).toBe(201);
    const po = draftRes.body.data;

    // ...but PUT finalise is blocked, and the PO stays Draft
    const putRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved' });
    expect(putRes.status).toBe(400);
    expect(putRes.body.error).toMatch(/vendor state is required/i);

    // ...and so is PATCH finalise
    const patchRes = await request(app)
      .patch(`/api/purchase-orders/${po.id}/status`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved' });
    expect(patchRes.status).toBe(400);
    expect(patchRes.body.error).toMatch(/vendor state is required/i);

    const afterRes = await request(app)
      .get(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie);
    expect(afterRes.body.data.status).toBe('Draft');

    //Supplying the vendor state + active vendor lets the same finalise succeed with splits
    const activeV = await prisma.vendor.create({
      data: { name: 'Stateless Vendor', code: 'GST-STATV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });
    const okRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved', vendorId: activeV.id, vendorState: 'Gujarat' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.taxType).toBe('INTRA');
    expect(okRes.body.data.cgstAmount).toBe(9);
    expect(okRes.body.data.sgstAmount).toBe(9);
  });

  it('stores the GST split when finalising via PATCH status', async () => {
    const editor = await createAndLoginUser({ name: 'GST Editor', email: 'gst-patch@test.local' });
    const kaV = await prisma.vendor.create({
      data: { name: 'Karnataka Vendor', code: 'GST-KAV', gstin: '29ABCDE1234F1Z5', state: 'Karnataka', stateCode: '29', status: 'Active' },
    });

    const draftRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: kaV.id,
        vendorName: 'Karnataka Vendor',
        vendorState: 'Karnataka',
        status: 'Draft',
        items: [{ description: 'Patch Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });
    expect(draftRes.status).toBe(201);

    const patchRes = await request(app)
      .patch(`/api/purchase-orders/${draftRes.body.data.id}/status`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Sent' });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.taxType).toBe('INTER');
    expect(patchRes.body.data.vendorStateCode).toBe('29');
    expect(patchRes.body.data.igstAmount).toBe(360);
    expect(patchRes.body.data.items[0].igstAmount).toBe(360);
  });

  it('old POs keep their stored values (never recalculated on read)', async () => {
    const editor = await createAndLoginUser({ name: 'Legacy Editor', email: 'gst-legacy@test.local' });

    const legacy = await prisma.purchaseOrder.create({
      data: {
        poNumber: 'MIPL/PO/2025-26/GEN/900',
        poDate: '2026-01-15',
        dateOfSupply: '2026-02-01',
        vendorName: 'Legacy Vendor',
        vendorState: 'Maharashtra',
        subtotal: 1000,
        taxRate: 18,
        taxAmount: 180,
        roundOff: 0,
        grandTotal: 1180,
        status: 'Approved',
        createdById: editor.user.id,
        createdByName: editor.user.name,
        items: {
          create: [
            { srNo: 1, description: 'Legacy Item', qty: 1, unit: 'Pcs', rate: 1000, taxPercent: 18, total: 1000 },
          ],
        },
      },
      include: { items: true },
    });
    // Legacy row has no Phase-5 split backfill: zeros + INTRA default
    expect(Number(legacy.cgstAmount)).toBe(0);
    expect(legacy.taxType).toBe('INTRA');

    const res = await request(app)
      .get(`/api/purchase-orders/${legacy.id}`)
      .set('Cookie', editor.cookie);
    expect(res.status).toBe(200);
    expect(res.body.data.subtotal).toBe(1000);
    expect(res.body.data.taxAmount).toBe(180);
    expect(res.body.data.grandTotal).toBe(1180);
    // Phase 5 fix 1: old POs return null splits/line tax (display derives type)
    expect(res.body.data.gstSplitStored).toBe(false);
    expect(res.body.data.cgstAmount).toBeNull();
    expect(res.body.data.items[0].total).toBe(1000);
    expect(res.body.data.items[0].cgstAmount).toBeNull();
    expect(res.body.data.items[0].taxAmount).toBeNull();
  });

  it('vendor GSTIN is validated when given and stateCode is derived from it; company settings likewise', async () => {
    const admin = await createAndLoginUser({
      name: 'Settings Admin',
      email: 'gst-settings@test.local',
      isAdmin: true,
    });

    // Invalid GSTIN format is rejected
    const badVendor = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Bad GSTIN Vendor', gstin: 'NOT-A-GSTIN' });
    expect(badVendor.status).toBe(400);
    expect(badVendor.body.error).toMatch(/invalid gstin/i);

    // Valid GSTIN: stateCode derived from first 2 digits (overrides supplied)
    const goodVendor = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'MH Vendor', gstin: '27fsqpk8765m1zi', state: 'Maharashtra', stateCode: '99' });
    expect(goodVendor.status).toBe(201);
    expect(goodVendor.body.data.gstin).toBe('27FSQPK8765M1ZI');
    expect(goodVendor.body.data.stateCode).toBe('27');

    // GSTIN is optional
    const noGstinVendor = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'No GSTIN Vendor', state: 'Gujarat' });
    expect(noGstinVendor.status).toBe(201);
    expect(noGstinVendor.body.data.gstin).toBe('');

    // Company settings: invalid GSTIN rejected, valid derives stateCode
    const badSettings = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ gstin: '12345' });
    expect(badSettings.status).toBe(400);

    const goodSettings = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ gstin: '24AAJCM0488L1Z4', state: 'Gujarat' });
    expect(goodSettings.status).toBe(200);
    expect(goodSettings.body.data.stateCode).toBe('24');
    expect(goodSettings.body.data.gstin).toBe('24AAJCM0488L1Z4');
  });

  it('search ANDs with access: non-admins only see accessible matches, admins see all', async () => {
    const admin = await createAndLoginUser({
      name: 'Search Admin',
      email: 'search-admin@test.local',
      isAdmin: true,
    });
    const member = await createAndLoginUser({
      name: 'Project Member',
      email: 'search-member@test.local',
      hasImsAccess: true,
    });
    const outsider = await createAndLoginUser({
      name: 'Outsider',
      email: 'search-outsider@test.local',
      hasImsAccess: true,
    });

    const projectA = await prisma.project.create({
      data: { name: 'Search A', code: 'SCHA', createdBy: admin.user.id },
    });
    const projectB = await prisma.project.create({
      data: { name: 'Search B', code: 'SCHB', createdBy: admin.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: projectA.id, userId: member.user.id, role: 'EDITOR' },
    });

    await prisma.inventoryItem.createMany({
      data: [
        { name: 'Alpha Widget', quantity: 10, minQty: 5, unit: 'pcs', projectId: projectA.id, createdBy: 'Admin' },
        { name: 'Alpha Gadget', quantity: 1, minQty: 5, unit: 'pcs', projectId: projectA.id, createdBy: 'Admin' },
        { name: 'Beta Widget', quantity: 1, minQty: 5, unit: 'pcs', projectId: projectB.id, createdBy: 'Admin' },
        { name: 'General Widget', quantity: 1, minQty: 5, unit: 'pcs', projectId: null, createdBy: 'Admin' },
        { name: 'General Gadget', quantity: 10, minQty: 5, unit: 'pcs', projectId: null, createdBy: 'Admin' },
      ],
    });

    const names = (res: any) => res.body.data.map((i: any) => i.name).sort();

    // Member of A: search finds A + general matches, never B's Beta Widget
    const memberSearch = await request(app)
      .get('/api/inventory/items?search=Widget')
      .set('Cookie', member.cookie);
    expect(memberSearch.status).toBe(200);
    expect(names(memberSearch)).toEqual(['Alpha Widget', 'General Widget']);

    // Outsider (no projects): only general matches
    const outsiderSearch = await request(app)
      .get('/api/inventory/items?search=Widget')
      .set('Cookie', outsider.cookie);
    expect(names(outsiderSearch)).toEqual(['General Widget']);

    // Admin: all matches across projects
    const adminSearch = await request(app)
      .get('/api/inventory/items?search=Widget')
      .set('Cookie', admin.cookie);
    expect(names(adminSearch)).toEqual(['Alpha Widget', 'Beta Widget', 'General Widget']);

    // lowStock filter intersects with search + access (Beta Widget is low but inaccessible)
    const memberLow = await request(app)
      .get('/api/inventory/items?search=Widget&lowStock=true')
      .set('Cookie', member.cookie);
    expect(names(memberLow)).toEqual(['General Widget']);

    // category (sourceType) filter also ANDs: no PO-sourced widgets exist
    const memberCategory = await request(app)
      .get('/api/inventory/items?search=Widget&category=PO')
      .set('Cookie', member.cookie);
    expect(memberCategory.body.data).toHaveLength(0);

    // Low-stock endpoint with search: accessible low matches only
    const memberLowStockSearch = await request(app)
      .get('/api/inventory/low-stock?search=Widget')
      .set('Cookie', member.cookie);
    expect(names(memberLowStockSearch)).toEqual(['General Widget']);
  });
});
