import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma, connectDB } from '../src/config/db';
import { hashPassword } from '../src/models/User';
import { recordStockMovement, StockLedgerError } from '../src/services/stockLedgerService';
import { processDailyReminders } from '../src/services/reminderScheduler';
import { POInventorySyncService } from '../src/services/poInventorySync';
import { parseRecipientEmails, sendEmail, verifyEmailConnection } from '../src/services/emailService';
import { getJwtExpiryMs } from '../src/config/jwt';
import { calculatePOFinancials, serializePurchaseOrder, serializeActivityLog } from '../src/utils/poHelpers';
import { renderReminderEmailText } from '../src/utils/emailTemplates';
import nodemailer from 'nodemailer';
import { vi } from 'vitest';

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
  const password = 'Password@123';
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
  const res = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password });
  expect(res.status).toBe(200);
  return { user, password, cookie: res.headers['set-cookie'] };
}

describe('Phase 7 Step 3 — Server Error Paths & Branch Coverage', () => {
  beforeAll(async () => {
    const dbUrl = new URL(process.env.DATABASE_URL!);
    expect(dbUrl.pathname).toBe('/po_builder_test');
    await connectDB();
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await resetTestDatabase();
    await prisma.$disconnect();
  });

  it('covers PO create/update/status/delete/receipts/attachments error paths', async () => {
    const admin = await createAndLoginUser({ name: 'Admin', email: 'err-admin@test.com', isAdmin: true });
    const imsOnly = await createAndLoginUser({
      name: 'No PO',
      email: 'err-nopo@test.com',
      hasPoAccess: false,
      hasImsAccess: true,
    });

    const inactiveVendor = await prisma.vendor.create({
      data: {
        name: 'Inactive V',
        code: 'V-INACT',
        state: 'Gujarat',
        stateCode: '24',
        gstin: '24AAJCM0488L1Z4',
        status: 'Inactive',
      },
    });
    const activeVendor = await prisma.vendor.create({
      data: {
        name: 'Active V',
        code: 'V-ACT',
        state: 'Maharashtra',
        stateCode: '27',
        gstin: '27AABCU9603R1ZM',
        status: 'Active',
      },
    });
    const inactiveProd = await prisma.product.create({
      data: {
        code: 'P-INACT',
        name: 'Dead Product',
        isActive: false,
        standardRate: 100,
        taxPercent: 18,
      },
    });
    const activeProd = await prisma.product.create({
      data: {
        code: 'P-ACT',
        name: 'Live Product',
        isActive: true,
        standardRate: 500,
        taxPercent: 18,
      },
    });
    const project = await prisma.project.create({
      data: { name: 'Proj X', code: 'PRJX', createdBy: admin.user.id },
    });

    // Missing auth & no PO access
    expect((await request(app).get('/api/purchase-orders')).status).toBe(401);
    expect((await request(app).get('/api/purchase-orders').set('Cookie', imsOnly.cookie)).status).toBe(403);
    expect((await request(app).get('/api/purchase-orders/nonexistent-id').set('Cookie', admin.cookie)).status).toBe(404);

    // Invalid PO create inputs
    expect((await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({})).status).toBe(400);
    expect((await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-10',
      dateOfSupply: '2026-12-20',
      vendorName: 'Test',
      vendorId: 'missing-v',
      items: [{ description: 'Item', qty: 1, rate: 10 }],
    })).status).toBe(400);
    expect((await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-10',
      dateOfSupply: '2026-12-20',
      vendorName: 'Test',
      vendorId: inactiveVendor.id,
      items: [{ description: 'Item', qty: 1, rate: 10 }],
    })).status).toBe(400);
    expect((await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-10',
      dateOfSupply: '2026-12-20',
      vendorName: 'Test',
      vendorId: activeVendor.id,
      items: [{ description: 'Item', productId: inactiveProd.id, qty: 1, rate: 10 }],
    })).status).toBe(400);
    expect((await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-10',
      dateOfSupply: '2026-12-20',
      vendorName: 'Test',
      vendorId: activeVendor.id,
      projectId: 'missing-proj',
      items: [{ description: 'Item', qty: 1, rate: 10 }],
    })).status).toBe(400);
    expect((await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-10',
      dateOfSupply: '2026-12-20',
      vendorName: 'Test',
      status: 'Received',
      items: [{ description: 'Item', qty: 1, rate: 10 }],
    })).status).toBe(400);

    // Create draft then test PUT / PATCH / DELETE / attachment / receipt errors
    const draft = await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-10',
      dateOfSupply: '2026-12-20',
      vendorName: activeVendor.name,
      vendorId: activeVendor.id,
      vendorState: activeVendor.state,
      vendorGstNo: activeVendor.gstin,
      projectId: project.id,
      projectCode: project.code,
      items: [{ description: 'Live Product', productId: activeProd.id, qty: 5, rate: 500, taxPercent: 18 }],
    });
    expect(draft.status).toBe(201);
    const poId = draft.body.data.id;
    const poItemId = draft.body.data.items[0].id;

    // Receipt on Draft rejected; missing PO receipt rejected
    expect((await request(app).get('/api/purchase-orders/missing-id/receipts').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).post(`/api/purchase-orders/${poId}/receipts`).set('Cookie', admin.cookie).send({
      receivedDate: '2026-12-10',
      lines: [{ poItemId, qtyReceived: 1 }],
    })).status).toBe(400);

    // PUT missing PO, bad vendorId, inactive vendor, inactive product, bad status, missing projectId
    expect((await request(app).put('/api/purchase-orders/missing-id').set('Cookie', admin.cookie).send({ notes: 'x' })).status).toBe(404);
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({ status: 'Partially Received' })).status).toBe(400);
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({ vendorId: 'no-vendor' })).status).toBe(400);
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({ vendorId: inactiveVendor.id })).status).toBe(400);
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({
      items: [{ description: 'Bad', productId: inactiveProd.id, qty: 1, rate: 100 }],
    })).status).toBe(400);

    // Attachments error branches
    expect((await request(app).post(`/api/purchase-orders/${poId}/attachments`).set('Cookie', admin.cookie)).status).toBe(400);
    expect((await request(app).post('/api/purchase-orders/missing-po/attachments').set('Cookie', admin.cookie)
      .attach('file', Buffer.from('abc'), { filename: 'a.txt', contentType: 'text/plain' })).status).toBe(404);
    expect((await request(app).get(`/api/purchase-orders/${poId}/attachments/missing-att`).set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).delete(`/api/purchase-orders/${poId}/attachments/missing-att`).set('Cookie', admin.cookie)).status).toBe(404);

    // PATCH status error branches
    expect((await request(app).patch('/api/purchase-orders/missing-id/status').set('Cookie', admin.cookie).send({ status: 'Approved' })).status).toBe(404);
    expect((await request(app).patch(`/api/purchase-orders/${poId}/status`).set('Cookie', admin.cookie).send({ status: 'BadStatus' })).status).toBe(400);
    expect((await request(app).patch(`/api/purchase-orders/${poId}/status`).set('Cookie', admin.cookie).send({ status: 'Received' })).status).toBe(400);

    // Finalise and receive goods -> test locked edits & receipt errors
    expect((await request(app).patch(`/api/purchase-orders/${poId}/status`).set('Cookie', admin.cookie).send({ status: 'Approved' })).status).toBe(200);
    expect((await request(app).post(`/api/purchase-orders/${poId}/receipts`).set('Cookie', admin.cookie).send({
      receivedDate: '2026-12-10',
      lines: [],
    })).status).toBe(400);
    expect((await request(app).post(`/api/purchase-orders/${poId}/receipts`).set('Cookie', admin.cookie).send({
      receivedDate: '2026-12-10',
      lines: [{ poItemId: 'bad-line', qtyReceived: 1 }],
    })).status).toBe(400);
    expect((await request(app).post(`/api/purchase-orders/${poId}/receipts`).set('Cookie', admin.cookie).send({
      receivedDate: '2026-12-10',
      lines: [{ poItemId, qtyReceived: 2 }],
    })).status).toBe(201);

    // Locked PO rejects changing items, projectId, vendorId, and deleting
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({
      items: [{ description: 'Changed', qty: 1, rate: 100 }],
    })).status).toBe(409);
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({
      projectId: null,
    })).status).toBe(409);
    expect((await request(app).put(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie).send({
      vendorId: null,
    })).status).toBe(409);
    expect((await request(app).delete(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie)).status).toBe(409);
    expect((await request(app).delete('/api/purchase-orders/missing-id').set('Cookie', admin.cookie)).status).toBe(404);
  });

  it('covers inventory, stock ledger, and project error paths across roles', async () => {
    const admin = await createAndLoginUser({ name: 'Admin', email: 'inv-err-admin@test.com', isAdmin: true });
    const noIms = await createAndLoginUser({
      name: 'No IMS',
      email: 'inv-noims@test.com',
      hasPoAccess: true,
      hasImsAccess: false,
    });
    const viewer = await createAndLoginUser({
      name: 'Viewer',
      email: 'inv-viewer@test.com',
      hasPoAccess: false,
      hasImsAccess: true,
    });
    const outsider = await createAndLoginUser({
      name: 'Outsider',
      email: 'inv-outsider@test.com',
      hasPoAccess: false,
      hasImsAccess: true,
    });

    const project = await prisma.project.create({
      data: {
        name: 'Locked Project',
        code: 'LOCKP',
        createdBy: admin.user.id,
        members: { create: [{ userId: viewer.user.id, role: 'VIEWER' }] },
      },
    });
    const projItem = await prisma.inventoryItem.create({
      data: {
        name: 'Proj Sensor',
        quantity: 5,
        unit: 'Pcs',
        projectId: project.id,
        sourceType: 'MANUAL',
        createdBy: 'Admin',
      },
    });
    const genItem = await prisma.inventoryItem.create({
      data: {
        name: 'Gen Bolt',
        quantity: 5,
        unit: 'Nos',
        projectId: null,
        sourceType: 'MANUAL',
        createdBy: 'Admin',
      },
    });

    // Project route 404/400/403 paths
    expect((await request(app).post('/api/projects').set('Cookie', admin.cookie).send({})).status).toBe(400);
    expect((await request(app).get('/api/projects/nonexistent').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).put('/api/projects/nonexistent').set('Cookie', admin.cookie).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).put(`/api/projects/${project.id}`).set('Cookie', viewer.cookie).send({ name: 'X' })).status).toBe(403);
    expect((await request(app).delete('/api/projects/nonexistent').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).post(`/api/projects/${project.id}/members`).set('Cookie', viewer.cookie).send({
      userId: outsider.user.id,
      role: 'EDITOR',
    })).status).toBe(403);
    expect((await request(app).post(`/api/projects/${project.id}/members`).set('Cookie', admin.cookie).send({
      userId: outsider.user.id,
      role: 'BAD_ROLE',
    })).status).toBe(400);
    expect((await request(app).delete(`/api/projects/${project.id}/members/nonexistent-user`).set('Cookie', admin.cookie)).status).toBe(404);

    // Inventory read/write 403/404/400 paths
    expect((await request(app).get('/api/inventory/items?isGeneral=true').set('Cookie', noIms.cookie)).status).toBe(403);
    expect((await request(app).get(`/api/inventory/items?projectId=${project.id}`).set('Cookie', outsider.cookie)).status).toBe(403);
    expect((await request(app).get('/api/inventory/items/missing-id').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).get(`/api/inventory/items/${genItem.id}`).set('Cookie', noIms.cookie)).status).toBe(403);
    expect((await request(app).get(`/api/inventory/items/${projItem.id}`).set('Cookie', outsider.cookie)).status).toBe(403);

    expect((await request(app).post('/api/inventory/items').set('Cookie', admin.cookie).send({ name: '' })).status).toBe(400);
    expect((await request(app).post('/api/inventory/items').set('Cookie', admin.cookie).send({ name: 'Neg', quantity: -1 })).status).toBe(400);
    expect((await request(app).post('/api/inventory/items').set('Cookie', admin.cookie).send({ name: 'NegMin', minQty: -2 })).status).toBe(400);
    expect((await request(app).post('/api/inventory/items').set('Cookie', viewer.cookie).send({ name: 'V', projectId: project.id })).status).toBe(403);

    expect((await request(app).put('/api/inventory/items/missing-id').set('Cookie', admin.cookie).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).put(`/api/inventory/items/${projItem.id}`).set('Cookie', viewer.cookie).send({ name: 'X' })).status).toBe(403);
    expect((await request(app).put(`/api/inventory/items/${projItem.id}`).set('Cookie', admin.cookie).send({ quantity: 99 })).status).toBe(400);
    expect((await request(app).put(`/api/inventory/items/${projItem.id}`).set('Cookie', admin.cookie).send({ minQty: -5 })).status).toBe(400);
    expect((await request(app).put(`/api/inventory/items/${projItem.id}`).set('Cookie', admin.cookie).send({
      minQty: null,
      partNumber: 'P-99',
      description: 'Updated',
      unit: 'Set',
    })).status).toBe(200);

    // Movements / adjust / delete error paths
    expect((await request(app).get('/api/inventory/items/missing/movements').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).get(`/api/inventory/items/${genItem.id}/movements`).set('Cookie', noIms.cookie)).status).toBe(403);
    expect((await request(app).get(`/api/inventory/items/${projItem.id}/movements`).set('Cookie', outsider.cookie)).status).toBe(403);

    expect((await request(app).post('/api/inventory/items/missing/adjust').set('Cookie', admin.cookie).send({ qty: 1, reason: 'r' })).status).toBe(404);
    expect((await request(app).post(`/api/inventory/items/${projItem.id}/adjust`).set('Cookie', admin.cookie).send({ qty: 0, reason: '' })).status).toBe(400);
    expect((await request(app).post(`/api/inventory/items/${projItem.id}/adjust`).set('Cookie', viewer.cookie).send({ qty: 1, reason: 'r' })).status).toBe(403);
    expect((await request(app).post(`/api/inventory/items/${projItem.id}/movements`).set('Cookie', admin.cookie).send({
      type: 'OUT',
      qty: 2,
      reason: 'Consumed',
    })).status).toBe(201);
    expect((await request(app).post(`/api/inventory/items/${projItem.id}/movements`).set('Cookie', admin.cookie).send({
      type: 'OUT',
      qty: 50,
      reason: 'Overdraw',
    })).status).toBe(400);

    expect((await request(app).delete('/api/inventory/items/missing').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).delete(`/api/inventory/items/${projItem.id}`).set('Cookie', viewer.cookie)).status).toBe(403);
    expect((await request(app).post('/api/inventory/sync/po').set('Cookie', admin.cookie).send({ projectId: project.id, items: [] })).status).toBe(400);

    // Direct stockLedgerService error guards
    await expect(
      prisma.$transaction((tx) =>
        recordStockMovement(tx, {
          inventoryItemId: projItem.id,
          type: 'IN',
          qty: 0,
          reason: 'Zero IN',
          userId: admin.user.id,
        })
      )
    ).rejects.toThrow(StockLedgerError);
    await expect(
      prisma.$transaction((tx) =>
        recordStockMovement(tx, {
          inventoryItemId: 'nonexistent-inv',
          type: 'OUT',
          qty: 1,
          reason: 'Missing',
          userId: admin.user.id,
        })
      )
    ).rejects.toThrow(StockLedgerError);
    await expect(
      prisma.$transaction((tx) =>
        recordStockMovement(tx, {
          inventoryItemId: projItem.id,
          type: 'BAD' as any,
          qty: 1,
          reason: 'Bad type',
          userId: admin.user.id,
        })
      )
    ).rejects.toThrow(StockLedgerError);
  });

  it('covers vendor, product, user, auth, settings, reminder, audit, and scheduler error branches', async () => {
    const admin = await createAndLoginUser({ name: 'Admin', email: 'misc-admin@test.com', isAdmin: true });
    const viewer = await createAndLoginUser({ name: 'Viewer', email: 'misc-viewer@test.com', isAdmin: false, hasPoAccess: true });

    // Audit & Settings unauthorized / missing branches
    expect((await request(app).get('/api/audit-logs').set('Cookie', viewer.cookie)).status).toBe(403);
    expect((await request(app).get('/api/settings/logo').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).delete('/api/settings/logo').set('Cookie', viewer.cookie)).status).toBe(403);
    expect((await request(app).put('/api/settings').set('Cookie', admin.cookie).send({ gstin: 'INVALID' })).status).toBe(400);

    // Vendor error branches
    expect((await request(app).get('/api/vendors/missing-v').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).put('/api/vendors/missing-v').set('Cookie', admin.cookie).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).patch('/api/vendors/missing-v/status').set('Cookie', admin.cookie).send({ status: 'Inactive' })).status).toBe(404);
    expect((await request(app).patch('/api/vendors/missing-v/status').set('Cookie', admin.cookie).send({ status: 'Bad' })).status).toBe(400);
    expect((await request(app).delete('/api/vendors/missing-v').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).post('/api/vendors').set('Cookie', viewer.cookie).send({ name: 'V' })).status).toBe(403);
    expect((await request(app).post('/api/vendors').set('Cookie', admin.cookie).send({ name: '' })).status).toBe(400);

    // Product error branches
    expect((await request(app).get('/api/products/missing-p').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).put('/api/products/missing-p').set('Cookie', admin.cookie).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).patch('/api/products/missing-p/status').set('Cookie', admin.cookie).send({ isActive: false })).status).toBe(404);
    expect((await request(app).patch('/api/products/missing-p/status').set('Cookie', admin.cookie).send({ isActive: 'nope' })).status).toBe(400);
    expect((await request(app).delete('/api/products/missing-p').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).post('/api/products').set('Cookie', viewer.cookie).send({ name: 'P' })).status).toBe(403);
    expect((await request(app).post('/api/products').set('Cookie', admin.cookie).send({ name: 'Bad Tax', taxPercent: 99 })).status).toBe(400);

    const prod1 = await request(app).post('/api/products').set('Cookie', admin.cookie).send({ code: 'P-UNIQ-1', name: 'Prod 1' });
    const prod2 = await request(app).post('/api/products').set('Cookie', admin.cookie).send({ code: 'P-UNIQ-2', name: 'Prod 2' });
    expect((await request(app).put(`/api/products/${prod2.body.data.id}`).set('Cookie', admin.cookie).send({ code: 'P-UNIQ-1' })).status).toBe(409);

    // Auth & Users error branches
    expect((await request(app).get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'not-email', password: '' })).status).toBe(400);
    expect((await request(app).post('/api/auth/setup').send({ name: '', email: 'x', password: '123' })).status).toBe(400);
    expect((await request(app).get('/api/users').set('Cookie', viewer.cookie)).status).toBe(403);
    expect((await request(app).post('/api/users').set('Cookie', admin.cookie).send({ name: '', email: 'bad', password: '1' })).status).toBe(400);
    expect((await request(app).put('/api/users/missing-u').set('Cookie', admin.cookie).send({ name: 'X' })).status).toBe(404);
    expect((await request(app).post('/api/users/me/password').set('Cookie', viewer.cookie).send({ currentPassword: '', newPassword: '12' })).status).toBe(400);
    expect((await request(app).put(`/api/users/${admin.user.id}`).set('Cookie', admin.cookie).send({ password: 'NewPassword123' })).status).toBe(400);
    expect((await request(app).put(`/api/users/${admin.user.id}`).set('Cookie', admin.cookie).send({
      password: 'NewPassword123',
      currentPassword: 'WrongPassword',
    })).status).toBe(401);

    // Reminders error branches & scheduler Weekly/Monthly + skipped
    expect((await request(app).get('/api/reminders/missing-r').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).put('/api/reminders/missing-r').set('Cookie', admin.cookie).send({ title: 'X' })).status).toBe(404);
    expect((await request(app).delete('/api/reminders/missing-r').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).post('/api/reminders').set('Cookie', admin.cookie).send({ title: '' })).status).toBe(400);

    const todayStr = new Date().toISOString().split('T')[0];
    const origEmailUser = process.env.EMAIL_USER;
    const origEmailPass = process.env.EMAIL_PASS;
    const origReceiver = process.env.RECEIVER_EMAIL;
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
    delete process.env.RECEIVER_EMAIL;

    try {
      await prisma.reminder.createMany({
        data: [
          {
            title: 'Weekly Due',
            description: 'Weekly',
            reminderDate: todayStr,
            repeat: 'Weekly',
            status: 'Pending',
            email_to_send: 'weekly@test.local',
            createdById: admin.user.id,
          },
          {
            title: 'Monthly Due',
            description: 'Monthly',
            reminderDate: todayStr,
            repeat: 'Monthly',
            status: 'Pending',
            email_to_send: 'monthly@test.local',
            createdById: admin.user.id,
          },
          {
            title: 'No Recipient',
            description: 'Skip',
            reminderDate: todayStr,
            repeat: 'None',
            status: 'Pending',
            email_to_send: null,
            createdById: admin.user.id,
          },
        ],
      });

      const sched = await processDailyReminders();
      expect(sched.processedCount).toBe(3);
      expect(sched.details.some((d) => d.status === 'skipped')).toBe(true);
    } finally {
      if (origEmailUser !== undefined) process.env.EMAIL_USER = origEmailUser;
      if (origEmailPass !== undefined) process.env.EMAIL_PASS = origEmailPass;
      if (origReceiver !== undefined) process.env.RECEIVER_EMAIL = origReceiver;
    }
  });

  it('covers TL user listing, vendor filters/data-issues, email failures, sync fallbacks, and helper branches', async () => {
    const admin = await createAndLoginUser({ name: 'Admin', email: 'b-admin@test.com', isAdmin: true });
    const tl = await createAndLoginUser({ name: 'TL', email: 'b-tl@test.com', isAdmin: false, hasPoAccess: true, hasImsAccess: true });
    const proj = await prisma.project.create({
      data: {
        name: 'Branch Proj',
        code: 'BRP',
        createdBy: admin.user.id,
        members: { create: [{ userId: tl.user.id, role: 'TL' }] },
      },
    });

    // TL can list users (covers non-admin TL branch in userRoutes GET /)
    const tlUsers = await request(app).get('/api/users').set('Cookie', tl.cookie);
    expect(tlUsers.status).toBe(200);

    // Self-update name only (non-admin)
    expect((await request(app).put(`/api/users/${tl.user.id}`).set('Cookie', tl.cookie).send({ name: 'TL Renamed' })).status).toBe(200);

    // Admin promotes user with valid adminPassword
    expect((await request(app).put(`/api/users/${tl.user.id}`).set('Cookie', admin.cookie).send({
      isAdmin: true,
      adminPassword: 'Password@123',
    })).status).toBe(200);

    // Vendors: paginated + status=Inactive/ALL + search + data-issues edge cases
    await prisma.vendor.createMany({
      data: [
        { name: 'Dup Vendor', code: 'V-D1', state: 'Narnia', stateCode: '', gstin: '', status: 'Active' },
        { name: 'Dup Vendor', code: 'V-D2', state: 'Gujarat', stateCode: '99', gstin: '99BADGST', status: 'Inactive' },
        { name: 'NoState', code: 'V-NS', state: '', stateCode: '', gstin: '', status: 'Active' },
        { name: 'BadPrefix', code: 'V-BP', state: 'Gujarat', stateCode: '24', gstin: '99AAAAA0000A1Z5', status: 'Active' },
      ],
    });
    expect((await request(app).get('/api/vendors?status=Inactive').set('Cookie', admin.cookie)).body.data.length).toBe(1);
    const pagedV = await request(app).get('/api/vendors?status=ALL&search=Dup&page=1&limit=5').set('Cookie', admin.cookie);
    expect(pagedV.status).toBe(200);
    expect(pagedV.body.pagination.total).toBe(2);

    const issues = await request(app).get('/api/vendors/data-issues').set('Cookie', admin.cookie);
    expect(issues.status).toBe(200);
    expect(issues.body.data.missingOrInvalid.length).toBeGreaterThanOrEqual(4);
    expect(issues.body.data.duplicates.length).toBeGreaterThanOrEqual(1);

    // Reminders full create/update fields & Audit log invalid date / ISO dateTo
    const r = await request(app).post('/api/reminders').set('Cookie', admin.cookie).send({
      title: 'Full R',
      description: 'D',
      reminderDate: '2026-12-10',
      repeat: 'Weekly',
      status: 'Pending',
      is_read: true,
      email_to_send: 'r@test.local',
      phone_no_to_send: '9999999999',
    });
    expect(r.status).toBe(201);
    expect((await request(app).put(`/api/reminders/${r.body.data.id}`).set('Cookie', admin.cookie).send({
      poId: null,
      poNumber: null,
      title: 'Full R2',
      description: null,
      reminderDate: '2026-12-20',
      repeat: 'Monthly',
      status: 'Overdue',
      is_read: false,
      email_to_send: null,
      phone_no_to_send: null,
    })).status).toBe(200);

    expect((await request(app).get(`/api/audit-logs?userId=${admin.user.id}&dateFrom=bad-date&dateTo=2026-12-31T23:59:59Z&page=0&limit=500`).set('Cookie', admin.cookie)).status).toBe(200);

    // POInventorySyncService fallback branches (no poLineItemId, qty=0, same qty repeat)
    const syncedZero = await POInventorySyncService.syncPOItemsToInventory({
      projectId: proj.id,
      items: [{ poId: 'po-zero', description: 'Zero Item', qty: 0, unit: 'Pcs' }],
      createdBy: 'Admin',
      createdById: admin.user.id,
    });
    expect(Number(syncedZero[0].quantity)).toBe(0);

    const syncedSame = await POInventorySyncService.syncPOItemsToInventory({
      projectId: proj.id,
      items: [{ poId: 'po-zero', description: 'Zero Item', qty: 0, unit: 'Pcs' }],
      createdBy: 'Admin',
      createdById: admin.user.id,
    });
    expect(Number(syncedSame[0].quantity)).toBe(0);

    // Email service failure & array recipient branches
    expect(parseRecipientEmails(['x@y.com, z@w.com', 'recipient1@gmail.com'])).toEqual(['x@y.com', 'z@w.com']);
    const origUser = process.env.EMAIL_USER;
    const origPass = process.env.EMAIL_PASS;
    const origJwtExp = process.env.JWT_EXPIRES_IN;
    process.env.EMAIL_USER = 'sender@test.local';
    process.env.EMAIL_PASS = 'test-pass-vitest';
    const failSpy = vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      verify: vi.fn().mockRejectedValue(new Error('SMTP down')),
      sendMail: vi.fn().mockRejectedValue(new Error('Send failed')),
    } as any);
    try {
      const vFail = await verifyEmailConnection();
      expect(vFail.verified).toBe(false);
      await expect(sendEmail({ to: 'a@test.local', subject: 'S', text: 'T' })).rejects.toThrow(/Failed to send email/i);

      process.env.JWT_EXPIRES_IN = '30s';
      expect(getJwtExpiryMs()).toBe(30000);
      process.env.JWT_EXPIRES_IN = '10m';
      expect(getJwtExpiryMs()).toBe(600000);
      process.env.JWT_EXPIRES_IN = '2d';
      expect(getJwtExpiryMs()).toBe(2 * 24 * 60 * 60 * 1000);
      process.env.JWT_EXPIRES_IN = 'invalid';
      expect(getJwtExpiryMs()).toBe(8 * 60 * 60 * 1000);
    } finally {
      failSpy.mockRestore();
      if (origUser === undefined) delete process.env.EMAIL_USER; else process.env.EMAIL_USER = origUser;
      if (origPass === undefined) delete process.env.EMAIL_PASS; else process.env.EMAIL_PASS = origPass;
      if (origJwtExp === undefined) delete process.env.JWT_EXPIRES_IN; else process.env.JWT_EXPIRES_IN = origJwtExp;
    }

    // Helper coverage: poHelpers & emailTemplates
    const fin = calculatePOFinancials(
      [{ description: 'A', qty: 1, rate: 100 }, { description: 'B', qty: 2, rate: 50, taxPercent: 5 }],
      18,
      { taxType: 'INTER' }
    );
    expect(fin.igstAmount).toBe(23);
    const serPo = serializePurchaseOrder({
      id: 'p-x',
      poNumber: 'TMP/PO/1',
      subtotal: 100,
      taxRate: 18,
      taxAmount: 18,
      gstSplitStored: false,
      state: 'Gujarat',
      stateCode: '24',
      vendorState: 'Gujarat',
      vendorGstNo: '',
      items: [{ id: 'i1', srNo: 1, description: 'D', qty: 1, rate: 100 }],
      goodsReceipts: [{ id: 'g1', grnNumber: 'G1', poId: 'p-x', receivedDate: '2026-12-10', receivedById: 'u', receivedBy: 'U', createdAt: new Date(), lines: [{ id: 'gl1', grnId: 'g1', poItemId: 'i1', inventoryItemId: 'inv', qtyReceived: 1, createdAt: new Date() }] }],
      attachments: [{ id: 'att1', name: 'f.pdf', size: 10, mimeType: 'application/pdf', uploadedAt: new Date() }],
    });
    expect(serPo.attachments).toHaveLength(1);
    expect(serializeActivityLog({ id: 'l1', poId: 'p1', poNumber: 'PO1', timestamp: new Date(), action: 'A', actorName: 'U', actorId: 'u1', details: 'D' }).action).toBe('A');
    expect(renderReminderEmailText({ title: 'Only Title', reminderDate: '2026-12-10' })).toContain('Only Title');
  });
});
