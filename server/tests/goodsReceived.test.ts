import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';
import { sendDailyLowStockDigest } from '../src/services/lowStockService';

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

describe('Phase 4 Goods Received, Stock Ledger, and Low Stock Tests', () => {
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

  it('creates separate per-line inventory items from multi-line PO, handles partial + repeat receipts, and rejects over-receipt', async () => {
    const editor = await createAndLoginUser({
      name: 'Project Editor',
      email: 'editor-grn@test.local',
      hasPoAccess: true,
      hasImsAccess: true,
    });

    const project = await prisma.project.create({
      data: { name: 'ROV Alpha', code: 'ROVA', createdBy: editor.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: editor.user.id, role: 'EDITOR' },
    });
    const vendor = await prisma.vendor.create({
      data: { name: 'Marine Supply Co', code: 'GRN-V1', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    // Draft PO cannot receive goods yet
    const draftRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        projectId: project.id,
        vendorId: vendor.id,
        vendorName: 'Marine Supply Co',
        vendorState: 'Gujarat',
        status: 'Draft',
        items: [
          { description: 'Thruster T200', qty: 10, unit: 'Pcs', rate: 1000, taxPercent: 18 },
          { description: 'Tether 100m', qty: 5, unit: 'Roll', rate: 2000, taxPercent: 18 },
          { description: 'Subsea Connector', qty: 8, unit: 'Pcs', rate: 500, taxPercent: 18 },
        ],
      });
    expect(draftRes.status).toBe(201);
    const po = draftRes.body.data;
    expect(po.items).toHaveLength(3);

    const draftGrnRes = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({ lines: [{ poItemId: po.items[0].id, qtyReceived: 2 }] });
    expect(draftGrnRes.status).toBe(400);

    // Finalise PO
    const finaliseRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved' });
    expect(finaliseRes.status).toBe(200);
    expect(finaliseRes.body.data.status).toBe('Approved');

    const [line1, line2, line3] = finaliseRes.body.data.items;

    // GRN 1: partial on line 1 (4/10), full on line 2 (5/5)
    const grn1Res = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({
        receivedDate: '2026-12-09',
        notes: 'Batch 1 delivery',
        lines: [
          { poItemId: line1.id, qtyReceived: 4 },
          { poItemId: line2.id, qtyReceived: 5 },
        ],
      });
    expect(grn1Res.status).toBe(201);
    expect(grn1Res.body.data.grn.grnNumber).toMatch(/^GRN\//);
    expect(grn1Res.body.data.purchaseOrder.status).toBe('Partially Received');

    // Over-receipt on line 1 (trying to receive 7 when only 6 remaining) must fail with 400
    const overRes = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({
        lines: [{ poItemId: line1.id, qtyReceived: 7 }],
      });
    expect(overRes.status).toBe(400);

    // GRN 2: repeat receipt on line 1 (6 remaining) + full on line 3 (8)
    const grn2Res = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({
        receivedDate: '2026-12-10',
        notes: 'Final batch delivery',
        lines: [
          { poItemId: line1.id, qtyReceived: 6 },
          { poItemId: line3.id, qtyReceived: 8 },
        ],
      });
    expect(grn2Res.status).toBe(201);
    expect(grn2Res.body.data.purchaseOrder.status).toBe('Received');

    // Verify 3 distinct InventoryItem rows exist (no multi-line collapse), with accurate stocks
    const invRes = await request(app)
      .get(`/api/inventory/items?projectId=${project.id}`)
      .set('Cookie', editor.cookie);
    expect(invRes.status).toBe(200);
    expect(invRes.body.data).toHaveLength(3);

    const bySource = new Map<string, any>(
      invRes.body.data.map((it: any) => [it.sourceId, it])
    );
    expect(bySource.get(line1.id).quantity).toBe(10); // 4 + 6 added cumulatively
    expect(bySource.get(line2.id).quantity).toBe(5);
    expect(bySource.get(line3.id).quantity).toBe(8);

    // Verify line 1 item has 2 IN stock movements linked to the GRNs and PO
    const movRes = await request(app)
      .get(`/api/inventory/items/${bySource.get(line1.id).id}/movements`)
      .set('Cookie', editor.cookie);
    expect(movRes.status).toBe(200);
    expect(movRes.body.data).toHaveLength(2);
    expect(movRes.body.data.every((m: any) => m.type === 'IN' && m.poItemId === line1.id)).toBe(true);
  });

  it('enforces movement-only stock changes and rejects negative stock and missing adjust reasons', async () => {
    const editor = await createAndLoginUser({
      name: 'Stock Editor',
      email: 'stock-ledger@test.local',
      hasImsAccess: true,
    });

    // Reject negative initial quantity
    const negCreate = await request(app)
      .post('/api/inventory/items')
      .set('Cookie', editor.cookie)
      .send({ name: 'Capacitor', quantity: -1, unit: 'pcs' });
    expect(negCreate.status).toBe(400);

    // Valid creation records initial IN movement
    const createRes = await request(app)
      .post('/api/inventory/items')
      .set('Cookie', editor.cookie)
      .send({ name: 'Capacitor', quantity: 5, unit: 'pcs' });
    expect(createRes.status).toBe(201);
    const itemId = createRes.body.data.id;

    // Direct quantity mutation via PUT /items/:id is rejected
    const directPut = await request(app)
      .put(`/api/inventory/items/${itemId}`)
      .set('Cookie', editor.cookie)
      .send({ name: 'Capacitor', quantity: 99 });
    expect(directPut.status).toBe(400);

    // Adjust without reason rejected
    const noReason = await request(app)
      .post(`/api/inventory/items/${itemId}/adjust`)
      .set('Cookie', editor.cookie)
      .send({ qty: -2, reason: '   ' });
    expect(noReason.status).toBe(400);

    // Adjust making stock negative (-6 when qty is 5) rejected with 400
    const negAdjust = await request(app)
      .post(`/api/inventory/items/${itemId}/adjust`)
      .set('Cookie', editor.cookie)
      .send({ qty: -6, reason: 'Bench test' });
    expect(negAdjust.status).toBe(400);

    // OUT movement exceeding stock (6 when qty is 5) rejected with 400
    const negOut = await request(app)
      .post(`/api/inventory/items/${itemId}/movements`)
      .set('Cookie', editor.cookie)
      .send({ type: 'OUT', qty: 6, reason: 'Over issue' });
    expect(negOut.status).toBe(400);

    // Valid adjust -3 leaves 2
    const okAdjust = await request(app)
      .post(`/api/inventory/items/${itemId}/adjust`)
      .set('Cookie', editor.cookie)
      .send({ qty: -3, reason: 'Used in prototype #2' });
    expect(okAdjust.status).toBe(201);
    expect(okAdjust.body.data.item.quantity).toBe(2);

    const movList = await request(app)
      .get(`/api/inventory/items/${itemId}/movements`)
      .set('Cookie', editor.cookie);
    expect(movList.status).toBe(200);
    expect(movList.body.data).toHaveLength(2); // Initial IN (5) + ADJUST (-3)
  });

  it('denies VIEWERs from creating GRNs or adjusting project stock, and blocks general GRN without IMS access', async () => {
    const admin = await createAndLoginUser({
      name: 'Admin User',
      email: 'admin-grn@test.local',
      isAdmin: true,
    });
    const viewer = await createAndLoginUser({
      name: 'Viewer User',
      email: 'viewer-grn@test.local',
      hasPoAccess: true,
      hasImsAccess: true,
    });
    const poOnly = await createAndLoginUser({
      name: 'PO Only User',
      email: 'po-only-grn@test.local',
      hasPoAccess: true,
      hasImsAccess: false,
    });

    const project = await prisma.project.create({
      data: { name: 'AUV Beta', code: 'AUVB', createdBy: admin.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: viewer.user.id, role: 'VIEWER' },
    });
    const activeVendor = await prisma.vendor.create({
      data: { name: 'Vendor P', code: 'GRN-V2', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    // Finalised Project PO
    const projPoRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-18',
        projectId: project.id,
        vendorId: activeVendor.id,
        vendorName: 'Vendor P',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Sonar Unit', qty: 2, unit: 'Pcs', rate: 5000, taxPercent: 18 }],
      });
    const projPo = projPoRes.body.data;

    // Viewer cannot create GRN on project PO
    const viewerGrn = await request(app)
      .post(`/api/purchase-orders/${projPo.id}/receipts`)
      .set('Cookie', viewer.cookie)
      .send({ lines: [{ poItemId: projPo.items[0].id, qtyReceived: 1 }] });
    expect(viewerGrn.status).toBe(403);

    // Admin creates GRN -> generates inventory item in project
    const adminGrn = await request(app)
      .post(`/api/purchase-orders/${projPo.id}/receipts`)
      .set('Cookie', admin.cookie)
      .send({ lines: [{ poItemId: projPo.items[0].id, qtyReceived: 2 }] });
    expect(adminGrn.status).toBe(201);
    const createdInvItemId = adminGrn.body.data.grn.lines[0].inventoryItemId;

    // Viewer cannot adjust that project item
    const viewerAdj = await request(app)
      .post(`/api/inventory/items/${createdInvItemId}/adjust`)
      .set('Cookie', viewer.cookie)
      .send({ qty: -1, reason: 'Viewer attempt' });
    expect(viewerAdj.status).toBe(403);

    // Finalised General Stock PO -> PO-only user without IMS access gets 403 on GRN
    const genPoRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', poOnly.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-18',
        vendorId: activeVendor.id,
        vendorName: 'Vendor G',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Bolt Pack', qty: 10, unit: 'Box', rate: 100, taxPercent: 18 }],
      });
    const genPo = genPoRes.body.data;

    const poOnlyGrn = await request(app)
      .post(`/api/purchase-orders/${genPo.id}/receipts`)
      .set('Cookie', poOnly.cookie)
      .send({ lines: [{ poItemId: genPo.items[0].id, qtyReceived: 5 }] });
    expect(poOnlyGrn.status).toBe(403);
  });

  it('filters low-stock items accurately and sends scoped low-stock digest to admins and TLs', async () => {
    const admin = await createAndLoginUser({
      name: 'Super Admin',
      email: 'admin-low@test.local',
      isAdmin: true,
    });
    const tl = await createAndLoginUser({
      name: 'Project TL',
      email: 'tl-low@test.local',
      hasImsAccess: true,
    });
    const editor = await createAndLoginUser({
      name: 'Regular Editor',
      email: 'editor-low@test.local',
      hasImsAccess: true,
    });

    const p1 = await prisma.project.create({
      data: { name: 'Submarine P1', code: 'SUB1', createdBy: admin.user.id },
    });
    const p2 = await prisma.project.create({
      data: { name: 'Glider P2', code: 'GLD2', createdBy: admin.user.id },
    });

    await prisma.projectMember.create({
      data: { projectId: p1.id, userId: tl.user.id, role: 'TL' },
    });
    await prisma.projectMember.create({
      data: { projectId: p1.id, userId: editor.user.id, role: 'EDITOR' },
    });

    // P1 low-stock item (qty 2 <= minQty 5)
    await prisma.inventoryItem.create({
      data: { name: 'O-Ring Kit', quantity: 2, minQty: 5, unit: 'sets', projectId: p1.id, createdBy: 'Admin' },
    });
    // P1 healthy item (qty 10 > minQty 5)
    await prisma.inventoryItem.create({
      data: { name: 'Ballast Weight', quantity: 10, minQty: 5, unit: 'pcs', projectId: p1.id, createdBy: 'Admin' },
    });
    // P1 no threshold (minQty null)
    await prisma.inventoryItem.create({
      data: { name: 'M4 Screw', quantity: 0, minQty: null, unit: 'pcs', projectId: p1.id, createdBy: 'Admin' },
    });
    // P2 low-stock item (TL is NOT in P2)
    await prisma.inventoryItem.create({
      data: { name: 'Buoyancy Foam', quantity: 1, minQty: 3, unit: 'blocks', projectId: p2.id, createdBy: 'Admin' },
    });

    // Admin sees both low-stock items
    const adminLow = await request(app)
      .get('/api/inventory/items?lowStock=true')
      .set('Cookie', admin.cookie);
    expect(adminLow.status).toBe(200);
    expect(adminLow.body.data.map((i: any) => i.name).sort()).toEqual(['Buoyancy Foam', 'O-Ring Kit']);

    // TL only sees P1's low-stock item via /api/inventory/low-stock
    const tlLow = await request(app)
      .get('/api/inventory/low-stock')
      .set('Cookie', tl.cookie);
    expect(tlLow.status).toBe(200);
    expect(tlLow.body.data.map((i: any) => i.name)).toEqual(['O-Ring Kit']);

    // Verify daily low-stock digest sends server-templated emails only to Admin and TL (not Editor)
    const sentMessages: Array<{ to: string | string[]; subject: string; text: string }> = [];
    const mockSend = vi.fn(async (opts: { to: string | string[]; subject: string; text: string }) => {
      sentMessages.push(opts);
      const recipients = Array.isArray(opts.to) ? opts.to : [opts.to];
      return {
        total: recipients.length,
        successCount: recipients.length,
        failedCount: 0,
        results: recipients.map((recipient) => ({ recipient, status: 'sent' as const })),
      };
    });

    const summary = await sendDailyLowStockDigest({
      skipConfigCheck: true,
      sendEmailFn: mockSend,
    });

    expect(summary.lowStockItemCount).toBe(2);
    expect(summary.recipientCount).toBe(2); // Admin + TL only
    expect(summary.sentCount).toBe(2);

    const adminEmail = sentMessages.find((m) => m.to === 'admin-low@test.local');
    const tlEmail = sentMessages.find((m) => m.to === 'tl-low@test.local');
    const editorEmail = sentMessages.find((m) => m.to === 'editor-low@test.local');

    expect(adminEmail?.text).toContain('O-Ring Kit');
    expect(adminEmail?.text).toContain('Buoyancy Foam');
    expect(tlEmail?.text).toContain('O-Ring Kit');
    expect(tlEmail?.text).not.toContain('Buoyancy Foam');
    expect(editorEmail).toBeUndefined();
  });

  it('Phase 4 fix A: locks PO lines, project and vendor after a partial receipt and blocks deletion', async () => {
    const editor = await createAndLoginUser({
      name: 'Lock Editor',
      email: 'lock-po@test.local',
      hasPoAccess: true,
      hasImsAccess: true,
    });

    const project = await prisma.project.create({
      data: { name: 'Lock Project', code: 'LOCKP', createdBy: editor.user.id },
    });
    const otherProject = await prisma.project.create({
      data: { name: 'Other Project', code: 'OTHERP', createdBy: editor.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: editor.user.id, role: 'EDITOR' },
    });
    const lockVendor = await prisma.vendor.create({
      data: { name: 'Lock Vendor', code: 'GRN-LOCKV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        projectId: project.id,
        vendorId: lockVendor.id,
        vendorName: 'Lock Vendor',
        vendorState: 'Gujarat',
        status: 'Draft',
        items: [
          { description: 'Locked Item A', qty: 10, unit: 'Pcs', rate: 100, taxPercent: 18 },
          { description: 'Locked Item B', qty: 4, unit: 'Pcs', rate: 200, taxPercent: 18 },
        ],
      });
    expect(createRes.status).toBe(201);
    const po = createRes.body.data;

    const finaliseRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved' });
    expect(finaliseRes.status).toBe(200);
    const [line1, line2] = finaliseRes.body.data.items;
    const originalItemIds = finaliseRes.body.data.items.map((i: any) => i.id);

    // Partial receipt: 4 of 10 on line 1
    const grnRes = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({ lines: [{ poItemId: line1.id, qtyReceived: 4 }] });
    expect(grnRes.status).toBe(201);
    expect(grnRes.body.data.purchaseOrder.status).toBe('Partially Received');

    const itemPayload = (qty1: number) => [
      { description: 'Locked Item A', qty: qty1, unit: 'Pcs', rate: 100, taxPercent: 18 },
      { description: 'Locked Item B', qty: 4, unit: 'Pcs', rate: 200, taxPercent: 18 },
    ];

    // Editing items after a partial receipt is rejected with 409
    const editItemsRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ items: itemPayload(9) });
    expect(editItemsRes.status).toBe(409);

    // Changing project or vendor is likewise rejected with 409
    const editProjectRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ projectId: otherProject.id });
    expect(editProjectRes.status).toBe(409);
    expect((await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ vendorName: 'Changed Vendor' })).status).toBe(409);

    // Deleting a PO with receipts is blocked with 409
    const deleteRes = await request(app)
      .delete(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie);
    expect(deleteRes.status).toBe(409);

    // Receipt history and remaining quantity are unchanged after the rejected edits,
    // and the original POItem rows were not deleted/recreated (ids preserved).
    const afterRes = await request(app)
      .get(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie);
    expect(afterRes.status).toBe(200);
    expect(afterRes.body.data.status).toBe('Partially Received');
    expect(afterRes.body.data.projectId).toBe(project.id);
    expect(afterRes.body.data.vendorName).toBe('Lock Vendor');
    expect(afterRes.body.data.goodsReceipts).toHaveLength(1);
    expect(afterRes.body.data.goodsReceipts[0].lines).toHaveLength(1);
    expect(afterRes.body.data.goodsReceipts[0].lines[0].qtyReceived).toBe(4);
    expect(afterRes.body.data.items[0].qty).toBe(10);
    expect(afterRes.body.data.items[0].receivedQty).toBe(4);
    expect(afterRes.body.data.items[0].remainingQty).toBe(6);
    expect(afterRes.body.data.items[1].remainingQty).toBe(4);
    expect(afterRes.body.data.items.map((i: any) => i.id)).toEqual(originalItemIds);
    expect(line2.id).toBeTruthy();
  });

  it('Phase 4 fix B: Partially Received / Received statuses can only be set by a goods receipt', async () => {
    const editor = await createAndLoginUser({
      name: 'Status Editor',
      email: 'status-grn@test.local',
      hasPoAccess: true,
      hasImsAccess: true,
    });

    const project = await prisma.project.create({
      data: { name: 'Status Project', code: 'STATP', createdBy: editor.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: editor.user.id, role: 'EDITOR' },
    });
    const statusVendor = await prisma.vendor.create({
      data: { name: 'Status Vendor', code: 'GRN-STATV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const createRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        projectId: project.id,
        vendorId: statusVendor.id,
        vendorName: 'Status Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Status Item', qty: 3, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(createRes.status).toBe(201);
    const po = createRes.body.data;
    expect(po.status).toBe('Approved');

    // PATCH cannot set GRN-only statuses
    for (const status of ['Partially Received', 'Received']) {
      const patchRes = await request(app)
        .patch(`/api/purchase-orders/${po.id}/status`)
        .set('Cookie', editor.cookie)
        .send({ status });
      expect(patchRes.status).toBe(400);
      expect(patchRes.body.error).toMatch(/goods receipt/i);
    }

    // PUT cannot set GRN-only statuses either
    for (const status of ['Partially Received', 'Received']) {
      const putRes = await request(app)
        .put(`/api/purchase-orders/${po.id}`)
        .set('Cookie', editor.cookie)
        .send({ status });
      expect(putRes.status).toBe(400);
      expect(putRes.body.error).toMatch(/goods receipt/i);
    }

    // Status is unchanged after the rejected attempts
    const afterRes = await request(app)
      .get(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie);
    expect(afterRes.body.data.status).toBe('Approved');

    // ...but the GRN service itself still sets both statuses
    const grn1 = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({ lines: [{ poItemId: po.items[0].id, qtyReceived: 1 }] });
    expect(grn1.status).toBe(201);
    expect(grn1.body.data.purchaseOrder.status).toBe('Partially Received');

    const grn2 = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({ lines: [{ poItemId: po.items[0].id, qtyReceived: 2 }] });
    expect(grn2.status).toBe(201);
    expect(grn2.body.data.purchaseOrder.status).toBe('Received');
  });

  it('Phase 4 fix C: a user without IMS access gets 403 on general stock, and receipts share the PO read check', async () => {
    const admin = await createAndLoginUser({
      name: 'General Admin',
      email: 'general-admin@test.local',
      isAdmin: true,
    });
    const noIms = await createAndLoginUser({
      name: 'No IMS User',
      email: 'no-ims@test.local',
      hasPoAccess: true,
      hasImsAccess: false,
    });
    const imsOnly = await createAndLoginUser({
      name: 'IMS Only User',
      email: 'ims-only-receipts@test.local',
      hasPoAccess: false,
      hasImsAccess: true,
    });

    // General-stock item (projectId null), created by admin
    const createRes = await request(app)
      .post('/api/inventory/items')
      .set('Cookie', admin.cookie)
      .send({ name: 'General Bolt', quantity: 5, unit: 'pcs' });
    expect(createRes.status).toBe(201);
    const generalItemId = createRes.body.data.id;
    expect(createRes.body.data.projectId).toBeFalsy();

    // Without IMS access: adjust, movement, create, update and delete on general stock are all 403
    expect((await request(app)
      .post(`/api/inventory/items/${generalItemId}/adjust`)
      .set('Cookie', noIms.cookie)
      .send({ qty: -1, reason: 'No IMS attempt' })).status).toBe(403);
    expect((await request(app)
      .post(`/api/inventory/items/${generalItemId}/movements`)
      .set('Cookie', noIms.cookie)
      .send({ type: 'IN', qty: 1, reason: 'No IMS attempt' })).status).toBe(403);
    expect((await request(app)
      .post('/api/inventory/items')
      .set('Cookie', noIms.cookie)
      .send({ name: 'Sneaky General Item', quantity: 1, unit: 'pcs' })).status).toBe(403);
    expect((await request(app)
      .put(`/api/inventory/items/${generalItemId}`)
      .set('Cookie', noIms.cookie)
      .send({ name: 'Renamed Without IMS' })).status).toBe(403);
    expect((await request(app)
      .delete(`/api/inventory/items/${generalItemId}`)
      .set('Cookie', noIms.cookie)).status).toBe(403);

    // Stock is unchanged
    const itemAfter = await prisma.inventoryItem.findUnique({ where: { id: generalItemId } });
    expect(itemAfter?.quantity).toBe(5);
    expect(itemAfter?.name).toBe('General Bolt');

    // GET /:id/receipts uses the same access check as GET /:id:
    // an IMS-only user (no PO access) is denied both, a PO user can read both.
    const rVendor = await prisma.vendor.create({
      data: { name: 'Receipts Vendor', code: 'GRN-RV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });
    const poRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: rVendor.id,
        vendorName: 'Receipts Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Receipts Item', qty: 2, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.data.id;

    expect((await request(app).get(`/api/purchase-orders/${poId}`).set('Cookie', imsOnly.cookie)).status).toBe(403);
    expect((await request(app).get(`/api/purchase-orders/${poId}/receipts`).set('Cookie', imsOnly.cookie)).status).toBe(403);
    expect((await request(app).get(`/api/purchase-orders/${poId}`).set('Cookie', noIms.cookie)).status).toBe(200);
    expect((await request(app).get(`/api/purchase-orders/${poId}/receipts`).set('Cookie', noIms.cookie)).status).toBe(200);
  });

  it('Phase 4 fix E: two digest runs on the same IST day send only one email (date persisted in DB)', async () => {
    const admin = await createAndLoginUser({
      name: 'Digest Admin',
      email: 'digest-admin@test.local',
      isAdmin: true,
    });

    const project = await prisma.project.create({
      data: { name: 'Digest Project', code: 'DIGP', createdBy: admin.user.id },
    });
    await prisma.inventoryItem.create({
      data: { name: 'Digest Widget', quantity: 1, minQty: 5, unit: 'pcs', projectId: project.id, createdBy: 'Admin' },
    });

    const sentMessages: Array<{ to: string | string[]; subject: string; text: string }> = [];
    const mockSend = vi.fn(async (opts: { to: string | string[]; subject: string; text: string }) => {
      sentMessages.push(opts);
      const recipients = Array.isArray(opts.to) ? opts.to : [opts.to];
      return {
        total: recipients.length,
        successCount: recipients.length,
        failedCount: 0,
        results: recipients.map((recipient) => ({ recipient, status: 'sent' as const })),
      };
    });

    // First run of the day sends the digest and persists today's IST date
    const first = await sendDailyLowStockDigest({ skipConfigCheck: true, sendEmailFn: mockSend });
    expect(first.sentCount).toBe(1);
    expect(sentMessages).toHaveLength(1);

    const persisted = await prisma.lowStockEmailState.findUnique({ where: { id: 'default' } });
    expect(persisted?.lastSentDateIST).toBe(first.date);

    // Second run on the same IST day (e.g. after a server restart, which used
    // to lose the in-memory date) sends no further email
    const second = await sendDailyLowStockDigest({ skipConfigCheck: true, sendEmailFn: mockSend });
    expect(second.sentCount).toBe(0);
    expect(second.skippedReason).toMatch(/already sent today/i);
    expect(sentMessages).toHaveLength(1);
    expect(mockSend).toHaveBeenCalledTimes(1);
  });
});
