import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';

async function resetTestDatabase() {
  await prisma.auditLog.deleteMany();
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

describe('Phase 5 Fix-up Tests', () => {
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

  it('fix 1: old PO returns null splits/line tax with display-only derived taxType, original totals unchanged', async () => {
    const editor = await createAndLoginUser({ name: 'Fix Editor', email: 'fix1-editor@test.local' });

    // Simulate a pre-Phase-5 row: stored totals only, gstSplitStored=false
    const legacy = await prisma.purchaseOrder.create({
      data: {
        poNumber: 'MIPL/PO/2025-26/GEN/901',
        poDate: '2026-01-15',
        dateOfSupply: '2026-02-01',
        vendorName: 'Old Maharashtra Vendor',
        vendorState: 'Maharashtra',
        vendorGstNo: '27FSQPK8765M1ZI',
        subtotal: 2000,
        taxRate: 18,
        taxAmount: 360,
        roundOff: 0,
        grandTotal: 2360,
        status: 'Approved',
        createdById: editor.user.id,
        createdByName: editor.user.name,
        items: {
          create: [
            { srNo: 1, description: 'Legacy Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18, total: 2000 },
          ],
        },
      },
    });
    expect(legacy.gstSplitStored).toBe(false);

    const res = await request(app)
      .get(`/api/purchase-orders/${legacy.id}`)
      .set('Cookie', editor.cookie);
    expect(res.status).toBe(200);
    const po = res.body.data;

    // Display-only derived type for an inter-state old PO (never written)
    expect(po.gstSplitStored).toBe(false);
    expect(po.taxType).toBe('INTER');
    expect(po.cgstAmount).toBeNull();
    expect(po.sgstAmount).toBeNull();
    expect(po.igstAmount).toBeNull();
    expect(po.items[0].cgstAmount).toBeNull();
    expect(po.items[0].sgstAmount).toBeNull();
    expect(po.items[0].igstAmount).toBeNull();
    expect(po.items[0].taxAmount).toBeNull();

    // Original stored tax and grand total print unchanged
    expect(po.subtotal).toBe(2000);
    expect(po.taxAmount).toBe(360);
    expect(po.grandTotal).toBe(2360);

    // The stored row itself was not rewritten by the read
    const stored = await prisma.purchaseOrder.findUnique({ where: { id: legacy.id } });
    expect(stored?.taxType).toBe('INTRA'); // column default, untouched
    expect(Number(stored?.cgstAmount)).toBe(0);
  });

  it('fix 1: a newly finalised PO is marked gstSplitStored with numeric splits', async () => {
    const editor = await createAndLoginUser({ name: 'Fix Editor', email: 'fix1-new@test.local' });
    const gjVendor = await prisma.vendor.create({
      data: { name: 'Gujarat Vendor', code: 'FX1-GJV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: gjVendor.id,
        vendorName: 'Gujarat Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'New Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });
    expect(res.status).toBe(201);
    expect(res.body.data.gstSplitStored).toBe(true);
    expect(res.body.data.cgstAmount).toBe(180);
    expect(res.body.data.sgstAmount).toBe(180);
    expect(res.body.data.items[0].taxAmount).toBe(360);
  });

  it('fix 2: editing notes with unchanged lines on a finalised PO does not recalculate totals or taxType', async () => {
    const editor = await createAndLoginUser({ name: 'Fix2 Editor', email: 'fix2-editor@test.local' });
    const gjVendor = await prisma.vendor.create({
      data: { name: 'Gujarat Vendor', code: 'FX2-GJV', gstin: '', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: gjVendor.id,
        vendorName: 'Gujarat Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [
          { description: 'Line A', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 },
          { description: 'Line B', qty: 10, unit: 'Pcs', rate: 100, taxPercent: 5 },
        ],
      });
    expect(createRes.status).toBe(201);
    const po = createRes.body.data;
    expect(po.cgstAmount).toBe(205); // 180 + 25
    expect(po.taxType).toBe('INTRA');

    const sameItems = po.items.map((i: any) => ({
      description: i.description,
      qty: i.qty,
      unit: i.unit,
      rate: i.rate,
      taxPercent: i.taxPercent,
    }));

    // Notes-only style edit submitting the identical lines (as the UI does),
    // even carrying a different typed vendor state: nothing is recalculated.
    const editRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ notes: 'Dispatch soon', vendorState: 'Maharashtra', items: sameItems });
    expect(editRes.status).toBe(200);
    expect(editRes.body.data.notes).toBe('Dispatch soon');
    expect(editRes.body.data.taxType).toBe('INTRA');
    expect(editRes.body.data.subtotal).toBe(po.subtotal);
    expect(editRes.body.data.taxAmount).toBe(po.taxAmount);
    expect(editRes.body.data.cgstAmount).toBe(205);
    expect(editRes.body.data.sgstAmount).toBe(205);
    expect(editRes.body.data.igstAmount).toBe(0);
    expect(editRes.body.data.grandTotal).toBe(po.grandTotal);

    // Changing a line on the same non-Draft PO does recalculate
    const changedItems = sameItems.map((i: any, idx: number) =>
      idx === 0 ? { ...i, qty: 3 } : i
    );
    const recalcRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ items: changedItems });
    expect(recalcRes.status).toBe(200);
    expect(recalcRes.body.data.subtotal).toBe(4000);
    expect(recalcRes.body.data.cgstAmount).toBe(295); // 270 + 25
    expect(recalcRes.body.data.taxType).toBe('INTRA'); // stored type kept
  });

  it('fix 2: PUT finalise without items writes per-line GST splits', async () => {
    const editor = await createAndLoginUser({ name: 'Fix2 Editor', email: 'fix2-finalise@test.local' });
    const gjVendor = await prisma.vendor.create({
      data: { name: 'Gujarat Vendor', code: 'FX2-GJV2', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const draft = await prisma.purchaseOrder.create({
      data: {
        poNumber: 'TMP/PO/2026-27/99999',
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: gjVendor.id,
        vendorName: 'Gujarat Vendor',
        vendorState: 'Gujarat',
        subtotal: 2000,
        taxRate: 18,
        taxAmount: 360,
        grandTotal: 2360,
        status: 'Draft',
        createdById: editor.user.id,
        createdByName: editor.user.name,
        items: {
          create: [
            { srNo: 1, description: 'Draft Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18, total: 2000 },
          ],
        },
      },
      include: { items: true },
    });
    expect(Number(draft.items[0].cgstAmount)).toBe(0);

    const res = await request(app)
      .put(`/api/purchase-orders/${draft.id}`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved' });
    expect(res.status).toBe(200);
    expect(res.body.data.gstSplitStored).toBe(true);
    expect(res.body.data.cgstAmount).toBe(180);
    expect(res.body.data.items[0].cgstAmount).toBe(180);
    expect(res.body.data.items[0].sgstAmount).toBe(180);
    expect(res.body.data.items[0].taxAmount).toBe(360);

    const storedLine = await prisma.pOItem.findUnique({ where: { id: draft.items[0].id } });
    expect(Number(storedLine?.cgstAmount)).toBe(180);
  });

  it('fix 2: notes-only edit on an old PO keeps null splits and original totals', async () => {
    const editor = await createAndLoginUser({ name: 'Fix2 Editor', email: 'fix2-old@test.local' });

    const legacy = await prisma.purchaseOrder.create({
      data: {
        poNumber: 'MIPL/PO/2025-26/GEN/902',
        poDate: '2026-01-15',
        dateOfSupply: '2026-02-01',
        vendorName: 'Old Vendor',
        vendorState: 'Maharashtra',
        subtotal: 2000,
        taxRate: 18,
        taxAmount: 360,
        grandTotal: 2360,
        status: 'Approved',
        createdById: editor.user.id,
        createdByName: editor.user.name,
        items: {
          create: [
            { srNo: 1, description: 'Legacy Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18, total: 2000 },
          ],
        },
      },
    });

    const res = await request(app)
      .put(`/api/purchase-orders/${legacy.id}`)
      .set('Cookie', editor.cookie)
      .send({ notes: 'Checked paperwork' });
    expect(res.status).toBe(200);
    expect(res.body.data.gstSplitStored).toBe(false);
    expect(res.body.data.cgstAmount).toBeNull();
    expect(res.body.data.taxAmount).toBe(360);
    expect(res.body.data.grandTotal).toBe(2360);
    // Display-only derived type (Maharashtra vs Gujarat company) stays INTER
    expect(res.body.data.taxType).toBe('INTER');
  });

  it('fix 3: unknown states are rejected, aliases resolve, GSTIN prefix must match state', async () => {
    const admin = await createAndLoginUser({
      name: 'State Admin',
      email: 'fix3-admin@test.local',
      isAdmin: true,
    });

    // "Gujrat" (typo) rejected on vendor create
    const typo = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Typo Vendor', state: 'Gujrat' });
    expect(typo.status).toBe(400);
    expect(typo.body.error).toMatch(/unknown state/i);

    // Alias Orissa resolves to Odisha code 21 without a GSTIN
    const alias = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Alias Vendor', state: 'Orissa' });
    expect(alias.status).toBe(201);
    expect(alias.body.data.stateCode).toBe('21');

    // NCT of Delhi alias resolves to 07
    const delhi = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Delhi Vendor', state: 'NCT of Delhi' });
    expect(delhi.status).toBe(201);
    expect(delhi.body.data.stateCode).toBe('07');

    // GSTIN prefix/state mismatch rejected
    const mismatch = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Mismatch Vendor', state: 'Gujarat', gstin: '27FSQPK8765M1ZI' });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error).toMatch(/does not match/i);

    // Unknown GSTIN prefix rejected
    const unknownPrefix = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Nowhere Vendor', gstin: '99ABCDE1234F1Z5' });
    expect(unknownPrefix.status).toBe(400);

    // PO with a typo vendor state is rejected too
    const badPo = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Typo PO Vendor',
        vendorState: 'Gujrat',
        status: 'Approved',
        items: [{ description: 'Item', qty: 1, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(badPo.status).toBe(400);
    expect(badPo.body.error).toMatch(/unknown state/i);
  });

  it('fix 3: company settings re-derive stateCode on state change and reject unknown states', async () => {
    const admin = await createAndLoginUser({
      name: 'Settings Admin',
      email: 'fix3-settings@test.local',
      isAdmin: true,
    });

    const typo = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ state: 'Gujrat' });
    expect(typo.status).toBe(400);
    expect(typo.body.error).toMatch(/unknown state/i);

    // State + matching GSTIN: code derived from GSTIN prefix
    const mh = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ state: 'Maharashtra', gstin: '27FSQPK8765M1ZI' });
    expect(mh.status).toBe(200);
    expect(mh.body.data.stateCode).toBe('27');

    // Changing only the state (GSTIN cleared) re-derives from the name
    const cleared = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ gstin: '' });
    expect(cleared.status).toBe(200);

    const gj = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ state: 'Gujarat' });
    expect(gj.status).toBe(200);
    expect(gj.body.data.stateCode).toBe('24');

    // Mismatched GSTIN vs state rejected
    const mismatch = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ state: 'Gujarat', gstin: '27FSQPK8765M1ZI' });
    expect(mismatch.status).toBe(400);
  });

  it('fix 4: vendor record decides tax type over typed PO values', async () => {
    const admin = await createAndLoginUser({
      name: 'Fix4 Admin',
      email: 'fix4-admin@test.local',
      isAdmin: true,
    });

    const mhVendor = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'MH Record Vendor', gstin: '27FSQPK8765M1ZI', state: 'Maharashtra' });
    expect(mhVendor.status).toBe(201);
    const mhVendorId = mhVendor.body.data.id;
    expect(mhVendor.body.data.stateCode).toBe('27');

    // Typed as Gujarat on the PO, but the linked record is Maharashtra -> IGST
    const interRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: mhVendorId,
        vendorName: 'MH Record Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Record Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });
    expect(interRes.status).toBe(201);
    expect(interRes.body.data.taxType).toBe('INTER');
    expect(interRes.body.data.vendorStateCode).toBe('27');
    expect(interRes.body.data.igstAmount).toBe(360);
    expect(interRes.body.data.cgstAmount).toBe(0);

    // And the reverse: Gujarat record, Maharashtra typed on the PO -> CGST/SGST
    const gjVendor = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'GJ Record Vendor', gstin: '24AAACR8890P1Z1', state: 'Gujarat' });
    expect(gjVendor.status).toBe(201);

    const intraRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: gjVendor.body.data.id,
        vendorName: 'GJ Record Vendor',
        vendorState: 'Maharashtra',
        vendorGstNo: '27FSQPK8765M1ZI',
        status: 'Approved',
        items: [{ description: 'Record Item 2', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });
    expect(intraRes.status).toBe(201);
    expect(intraRes.body.data.taxType).toBe('INTRA');
    expect(intraRes.body.data.vendorStateCode).toBe('24');
    expect(intraRes.body.data.cgstAmount).toBe(180);
    expect(intraRes.body.data.igstAmount).toBe(0);
  });

  it('fix 4: import resolves tax type from the vendor record', async () => {
    const admin = await createAndLoginUser({
      name: 'Import Admin',
      email: 'fix4-import@test.local',
      isAdmin: true,
    });

    const res = await request(app)
      .post('/api/import/local')
      .set('Cookie', admin.cookie)
      .send({
        vendors: [
          {
            id: 'v-fx4-mh',
            name: 'Imported MH Vendor',
            code: 'IMP-FX4-MH',
            gstin: '27FSQPK8765M1ZI',
            state: 'Maharashtra',
            stateCode: '27',
          },
        ],
        products: [],
        purchaseOrders: [
          {
            id: 'po-fx4-1',
            poNumber: 'MIPL/PO/2025-26/GEN/950',
            poDate: '2026-01-15',
            dateOfSupply: '2026-02-01',
            vendorId: 'v-fx4-mh',
            vendorName: 'Imported MH Vendor',
            vendorState: 'Gujarat',
            status: 'Approved',
            items: [{ description: 'Imported Item', qty: 2, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
          },
        ],
        reminders: [],
        settings: null,
      });
    expect(res.status).toBe(200);

    const po = await prisma.purchaseOrder.findUnique({ where: { poNumber: 'MIPL/PO/2025-26/GEN/950' } });
    expect(po).toBeTruthy();
    expect(po?.taxType).toBe('INTER');
    expect(Number(po?.igstAmount)).toBe(360);
    expect(po?.vendorStateCode).toBe('27');
  });

  it('fix 5: general-stock reads require IMS/admin; project members still read their own projects without IMS', async () => {
    const admin = await createAndLoginUser({
      name: 'Read Admin',
      email: 'fix5-admin@test.local',
      isAdmin: true,
    });
    const memberNoIms = await createAndLoginUser({
      name: 'Member No IMS',
      email: 'fix5-member@test.local',
      hasImsAccess: false,
    });
    const imsUser = await createAndLoginUser({
      name: 'IMS Reader',
      email: 'fix5-ims@test.local',
      hasImsAccess: true,
    });

    const projectA = await prisma.project.create({
      data: { name: 'Read A', code: 'RDA', createdBy: admin.user.id },
    });
    const projectB = await prisma.project.create({
      data: { name: 'Read B', code: 'RDB', createdBy: admin.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: projectA.id, userId: memberNoIms.user.id, role: 'EDITOR' },
    });

    const aItem = await prisma.inventoryItem.create({
      data: { name: 'Alpha Read Item', quantity: 1, minQty: 5, unit: 'pcs', projectId: projectA.id, createdBy: 'Admin' },
    });
    await prisma.inventoryItem.create({
      data: { name: 'Beta Read Item', quantity: 1, minQty: 5, unit: 'pcs', projectId: projectB.id, createdBy: 'Admin' },
    });
    const generalItem = await prisma.inventoryItem.create({
      data: { name: 'General Read Item', quantity: 1, minQty: 5, unit: 'pcs', projectId: null, createdBy: 'Admin' },
    });

    const names = (res: any) => res.body.data.map((i: any) => i.name).sort();

    // Member without IMS: project-scoped reads work
    const scoped = await request(app)
      .get(`/api/inventory/items?projectId=${projectA.id}`)
      .set('Cookie', memberNoIms.cookie);
    expect(scoped.status).toBe(200);
    expect(names(scoped)).toEqual(['Alpha Read Item']);

    // Unfiltered list excludes general stock and other projects for them
    const unfiltered = await request(app)
      .get('/api/inventory/items')
      .set('Cookie', memberNoIms.cookie);
    expect(unfiltered.status).toBe(200);
    expect(names(unfiltered)).toEqual(['Alpha Read Item']);

    // General-stock reads are denied without IMS access
    expect((await request(app)
      .get('/api/inventory/items?isGeneral=true')
      .set('Cookie', memberNoIms.cookie)).status).toBe(403);
    expect((await request(app)
      .get(`/api/inventory/items/${generalItem.id}`)
      .set('Cookie', memberNoIms.cookie)).status).toBe(403);
    expect((await request(app)
      .get('/api/inventory/low-stock?isGeneral=true')
      .set('Cookie', memberNoIms.cookie)).status).toBe(403);

    // Single project item read still works for the member
    expect((await request(app)
      .get(`/api/inventory/items/${aItem.id}`)
      .set('Cookie', memberNoIms.cookie)).status).toBe(200);

    // Low-stock unfiltered excludes general stock for the member
    const low = await request(app)
      .get('/api/inventory/low-stock')
      .set('Cookie', memberNoIms.cookie);
    expect(low.status).toBe(200);
    expect(names(low)).toEqual(['Alpha Read Item']);

    // Writes remain IMS-gated for this user (even on their own project)
    expect((await request(app)
      .post(`/api/inventory/items/${aItem.id}/adjust`)
      .set('Cookie', memberNoIms.cookie)
      .send({ qty: -1, reason: 'No IMS write attempt' })).status).toBe(403);

    // IMS user can read general stock; admin can read everything
    const imsGeneral = await request(app)
      .get('/api/inventory/items?isGeneral=true')
      .set('Cookie', imsUser.cookie);
    expect(imsGeneral.status).toBe(200);
    expect(names(imsGeneral)).toEqual(['General Read Item']);
    expect((await request(app)
      .get(`/api/inventory/items/${generalItem.id}`)
      .set('Cookie', imsUser.cookie)).status).toBe(200);
  });
});
