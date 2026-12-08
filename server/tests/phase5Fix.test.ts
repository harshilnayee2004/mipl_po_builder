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

    const res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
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

    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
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

    const draft = await prisma.purchaseOrder.create({
      data: {
        poNumber: 'TMP/PO/2026-27/99999',
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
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
});
