import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import nodemailer from 'nodemailer';
import app from '../src/index';
import { prisma, connectDB } from '../src/config/db';
import { hashPassword } from '../src/models/User';
import {
  parseRecipientEmails,
  RateLimiter,
  isEmailConfigured,
  verifyEmailConnection,
  sendEmail,
  sendEmailOptimized,
  sendTestEmail,
  emailRateLimiter,
} from '../src/services/emailService';
import {
  processDailyReminders,
  getLastRunTimestamp,
  getSchedulerLogs,
} from '../src/services/reminderScheduler';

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

describe('Phase 6D Step 2 — Server Routes & Services Coverage Flows', () => {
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

  it('auth setup, login failures/success, /me, /logout, user CRUD, and audit-log filters', async () => {
    // 1. Setup status when 0 users exist
    const statusEmpty = await request(app).get('/api/auth/setup-status');
    expect(statusEmpty.status).toBe(200);
    expect(statusEmpty.body.setupRequired).toBe(true);

    // 2. Initial bootstrap admin creation
    const setupRes = await request(app).post('/api/auth/setup').send({
      name: 'Bootstrap Admin',
      email: 'bootadmin@test.com',
      password: 'Password@123',
    });
    expect(setupRes.status).toBe(201);
    expect(setupRes.body.user.isAdmin).toBe(true);
    const adminCookie = setupRes.headers['set-cookie'];

    // Setup cannot be run twice
    const setupAgain = await request(app).post('/api/auth/setup').send({
      name: 'Evil Admin',
      email: 'evil@test.com',
      password: 'Password@123',
    });
    expect(setupAgain.status).toBe(400);

    const statusDone = await request(app).get('/api/auth/setup-status');
    expect(statusDone.status).toBe(200);
    expect(statusDone.body.setupRequired).toBe(false);

    // 3. Invalid & valid login, /me, /logout
    expect((await request(app).post('/api/auth/login').send({ email: 'missing@test.com', password: 'x' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: 'bootadmin@test.com', password: 'wrong' })).status).toBe(401);

    const meRes = await request(app).get('/api/auth/me').set('Cookie', adminCookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('bootadmin@test.com');

    const proj = await prisma.project.create({ data: { name: 'Alpha', code: 'ALP', createdBy: setupRes.body.user.id } });

    // 4. User creation & role management (including admin password confirmation & TL demotion)
    const createUser = await request(app)
      .post('/api/users')
      .set('Cookie', adminCookie)
      .send({
        name: 'Member One',
        email: 'member1@test.com',
        password: 'Password@123',
        hasPoAccess: true,
        hasImsAccess: true,
        projectAssignments: [{ projectId: proj.id, role: 'TL' }],
      });
    expect(createUser.status).toBe(201);
    const member1Id = createUser.body.data.id;

    // Duplicate email rejected
    expect((await request(app).post('/api/users').set('Cookie', adminCookie).send({
      name: 'Dup',
      email: 'member1@test.com',
      password: 'Password@123',
    })).status).toBe(400);

    // Promoting to admin requires valid adminPassword
    expect((await request(app).put(`/api/users/${member1Id}`).set('Cookie', adminCookie).send({
      isAdmin: true,
    })).status).toBe(400);
    expect((await request(app).put(`/api/users/${member1Id}`).set('Cookie', adminCookie).send({
      isAdmin: true,
      adminPassword: 'wrong-password',
    })).status).toBe(401);

    // Updating permissions works & writes USER_PERMISSIONS_CHANGED audit
    const permUpdate = await request(app)
      .put(`/api/users/${member1Id}`)
      .set('Cookie', adminCookie)
      .send({ hasPoAccess: false, hasImsAccess: true });
    expect(permUpdate.status).toBe(200);
    expect(permUpdate.body.data.hasPoAccess).toBe(false);

    const listUsers = await request(app).get('/api/users').set('Cookie', adminCookie);
    expect(listUsers.status).toBe(200);
    expect(listUsers.body.data.length).toBeGreaterThanOrEqual(2);

    // Audit log filters & pagination
    const today = new Date().toISOString().split('T')[0];
    const auditRes = await request(app)
      .get(`/api/audit-logs?action=USER_PERMISSIONS_CHANGED&entityType=User&dateFrom=${today}&dateTo=${today}&page=1&limit=10`)
      .set('Cookie', adminCookie);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(auditRes.body.pagination.total).toBeGreaterThanOrEqual(1);

    const logoutRes = await request(app).post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);
  });

  it('project CRUD, member role promotion/removal, inventory CRUD, and legacy PO sync', async () => {
    const admin = await createAndLoginUser({ name: 'Admin', email: 'proj-admin@test.com', isAdmin: true });
    const staff1 = await createAndLoginUser({ name: 'Staff1', email: 'staff1@test.com', hasImsAccess: true });
    const staff2 = await createAndLoginUser({ name: 'Staff2', email: 'staff2@test.com', hasImsAccess: true });

    // Create project as staff1 (staff1 becomes EDITOR)
    const createProj = await request(app)
      .post('/api/projects')
      .set('Cookie', staff1.cookie)
      .send({ name: 'Project Beta', code: 'BETA', description: 'Phase 6D test project' });
    expect(createProj.status).toBe(201);
    const projectId = createProj.body.data.id;

    // Duplicate code rejected
    expect((await request(app).post('/api/projects').set('Cookie', staff1.cookie).send({ name: 'Dup', code: 'beta' })).status).toBe(400);

    // List & get & update
    expect((await request(app).get('/api/projects').set('Cookie', staff1.cookie)).body.data.length).toBe(1);
    expect((await request(app).get('/api/projects').set('Cookie', admin.cookie)).body.data.length).toBe(1);
    expect((await request(app).get(`/api/projects/${projectId}`).set('Cookie', staff1.cookie)).status).toBe(200);

    const putProj = await request(app)
      .put(`/api/projects/${projectId}`)
      .set('Cookie', staff1.cookie)
      .send({ name: 'Project Beta Updated', description: 'Updated desc' });
    expect(putProj.status).toBe(200);
    expect(putProj.body.data.name).toBe('Project Beta Updated');

    // Add staff2 as TL, then staff1 as TL (demoting staff2 -> EDITOR)
    expect((await request(app).post(`/api/projects/${projectId}/members`).set('Cookie', admin.cookie).send({
      userId: staff2.user.id,
      role: 'TL',
    })).status).toBe(200);

    expect((await request(app).post(`/api/projects/${projectId}/members`).set('Cookie', admin.cookie).send({
      userId: staff1.user.id,
      role: 'TEAM_LEADER',
    })).status).toBe(200);

    const oldTl = await prisma.projectMember.findUnique({
      where: { projectId_userId: { projectId, userId: staff2.user.id } },
    });
    expect(oldTl?.role).toBe('EDITOR');

    // Downgrade staff2 to VIEWER, check viewer cannot delete inventory item
    await request(app).post(`/api/projects/${projectId}/members`).set('Cookie', admin.cookie).send({
      userId: staff2.user.id,
      role: 'VIEWER',
    });

    // Inventory CRUD + search + deprecated PO sync
    const invCreate = await request(app)
      .post('/api/inventory/items')
      .set('Cookie', staff1.cookie)
      .send({
        name: 'Servo Drive 400W',
        partNumber: 'SD-400',
        quantity: 5,
        minQty: 2,
        unit: 'Pcs',
        projectId,
      });
    expect(invCreate.status).toBe(201);
    const itemId = invCreate.body.data.id;

    const invGet = await request(app).get(`/api/inventory/items/${itemId}`).set('Cookie', staff2.cookie);
    expect(invGet.status).toBe(200);

    const invList = await request(app)
      .get(`/api/inventory/items?projectId=${projectId}&search=Servo&sourceType=MANUAL&category=MANUAL`)
      .set('Cookie', staff2.cookie);
    expect(invList.status).toBe(200);
    expect(invList.body.data.length).toBe(1);

    // Viewer cannot delete item
    expect((await request(app).delete(`/api/inventory/items/${itemId}`).set('Cookie', staff2.cookie)).status).toBe(403);

    // Deprecated PO sync creates and updates via stock ledger
    const syncRes1 = await request(app)
      .post('/api/inventory/sync/po')
      .set('Cookie', staff1.cookie)
      .send({
        projectId,
        items: [{ poId: 'legacy-po-1', poNumber: 'PO-OLD-1', poLineItemId: 'line-1', description: 'Bearing 6205', qty: 10, unit: 'Nos' }],
      });
    expect(syncRes1.status).toBe(200);
    expect(Number(syncRes1.body.data[0].quantity)).toBe(10);

    const syncRes2 = await request(app)
      .post('/api/inventory/sync/po')
      .set('Cookie', staff1.cookie)
      .send({
        projectId,
        items: [{ poId: 'legacy-po-1', poNumber: 'PO-OLD-1', poLineItemId: 'line-1', description: 'Bearing 6205', qty: 14, unit: 'Nos' }],
      });
    expect(syncRes2.status).toBe(200);
    expect(Number(syncRes2.body.data[0].quantity)).toBe(14);

    // Remove member and delete item/project
    expect((await request(app).delete(`/api/inventory/items/${itemId}`).set('Cookie', staff1.cookie)).status).toBe(200);
    expect((await request(app).delete(`/api/projects/${projectId}/members/${staff2.user.id}`).set('Cookie', admin.cookie)).status).toBe(200);
    expect((await request(app).delete(`/api/projects/${projectId}`).set('Cookie', admin.cookie)).status).toBe(200);
  });

  it('PO list filters, attachments upload/download/delete, products lookup, and reminders CRUD', async () => {
    const admin = await createAndLoginUser({ name: 'PO Admin', email: 'po-admin@test.com', isAdmin: true });

    const prod = await request(app).post('/api/products').set('Cookie', admin.cookie).send({
      code: 'PROD-6D',
      name: 'Linear Rail',
      hsnCode: '84821010',
      standardRate: 2500,
      taxPercent: 18,
    });
    expect(prod.status).toBe(201);
    expect((await request(app).post('/api/products').set('Cookie', admin.cookie).send({ code: 'PROD-6D', name: 'Dup' })).status).toBe(400);
    expect((await request(app).get(`/api/products/${prod.body.data.id}`).set('Cookie', admin.cookie)).status).toBe(200);
    expect((await request(app).get('/api/products?search=Linear&includeInactive=true').set('Cookie', admin.cookie)).body.data.length).toBe(1);

    const poRes = await request(app).post('/api/purchase-orders').set('Cookie', admin.cookie).send({
      poDate: '2026-12-09',
      dateOfSupply: '2026-12-20',
      vendorName: 'Attachment Vendor',
      items: [{ description: 'Linear Rail', productId: prod.body.data.id, qty: 2, rate: 2500, taxPercent: 18 }],
    });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.data.id;

    // PO listing, project-options, activity logs, get by id
    expect((await request(app).get('/api/purchase-orders?status=Draft&search=Attachment').set('Cookie', admin.cookie)).body.data.length).toBe(1);
    expect((await request(app).get(`/api/purchase-orders/${poId}`).set('Cookie', admin.cookie)).status).toBe(200);
    expect((await request(app).get('/api/purchase-orders/project-options').set('Cookie', admin.cookie)).status).toBe(200);
    expect((await request(app).get('/api/purchase-orders/activity-logs').set('Cookie', admin.cookie)).status).toBe(200);

    // Attachments upload -> download -> delete
    const upRes = await request(app)
      .post(`/api/purchase-orders/${poId}/attachments`)
      .set('Cookie', admin.cookie)
      .attach('file', Buffer.from('sample pdf bytes'), { filename: 'quote.pdf', contentType: 'application/pdf' });
    expect(upRes.status).toBe(201);
    const attId = upRes.body.data.id;

    const dlRes = await request(app).get(`/api/purchase-orders/${poId}/attachments/${attId}`).set('Cookie', admin.cookie);
    expect(dlRes.status).toBe(200);

    const delAtt = await request(app).delete(`/api/purchase-orders/${poId}/attachments/${attId}`).set('Cookie', admin.cookie);
    expect(delAtt.status).toBe(200);

    // Reminders CRUD
    const remCreate = await request(app).post('/api/reminders').set('Cookie', admin.cookie).send({
      title: 'Follow up quote',
      reminderDate: '2026-12-10',
      poId,
      poNumber: poRes.body.data.poNumber,
    });
    expect(remCreate.status).toBe(201);
    const remId = remCreate.body.data.id;
    expect((await request(app).get(`/api/reminders/${remId}`).set('Cookie', admin.cookie)).status).toBe(200);
    expect((await request(app).get(`/api/reminders?status=Pending&poId=${poId}`).set('Cookie', admin.cookie)).body.data.length).toBe(1);
    expect((await request(app).put(`/api/reminders/${remId}`).set('Cookie', admin.cookie).send({ status: 'Completed', is_read: true })).status).toBe(200);
    expect((await request(app).delete(`/api/reminders/${remId}`).set('Cookie', admin.cookie)).status).toBe(200);
  });

  it('email service, routes, and reminder scheduler process due reminders cleanly with mocked transport', async () => {
    const admin = await createAndLoginUser({ name: 'Mail Admin', email: 'mail-admin@test.com', isAdmin: true });

    const origUser = process.env.EMAIL_USER;
    const origPass = process.env.EMAIL_PASS;
    const origReceiver = process.env.RECEIVER_EMAIL;

    const sendMailSpy = vi.fn().mockResolvedValue({ messageId: 'mock-msg-id-1' });
    const verifySpy = vi.fn().mockResolvedValue(true);
    const createTransportSpy = vi.spyOn(nodemailer, 'createTransport').mockReturnValue({
      sendMail: sendMailSpy,
      verify: verifySpy,
    } as any);

    try {
      // Unconfigured checks
      delete process.env.EMAIL_USER;
      delete process.env.EMAIL_PASS;
      expect(isEmailConfigured()).toBe(false);
      const unconfVerify = await verifyEmailConnection();
      expect(unconfVerify.configured).toBe(false);

      // parseRecipientEmails filtering & rate limiter helpers
      expect(parseRecipientEmails('a@b.com, "a@b.com", your_google_email@gmail.com, bad')).toEqual(['a@b.com']);
      const limiter = new RateLimiter();
      expect(limiter.getRateLimitPerMinute()).toBeGreaterThan(0);
      expect(await limiter.acquireSlot()).toBe(0);
      expect(limiter.getActiveWindowCount()).toBe(1);
      limiter.reset();
      emailRateLimiter.reset();

      // Test routes when unconfigured -> 400 / verified:false
      const testUnconfRoute = await request(app).post('/api/email/test').set('Cookie', admin.cookie);
      expect(testUnconfRoute.status).toBe(400);

      // Configure test credentials & verify mocked transporter path
      process.env.EMAIL_USER = 'sender@test.local';
      process.env.EMAIL_PASS = 'dummy-app-password-for-vitest';
      process.env.RECEIVER_EMAIL = 'receiver@test.local';
      process.env.EMAIL_RATE_LIMIT_PER_MINUTE = '50';
      emailRateLimiter.reset();
      expect(isEmailConfigured()).toBe(true);

      const verifyRes = await request(app).get('/api/email/verify').set('Cookie', admin.cookie);
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.verified).toBe(true);

      const testRoute = await request(app).post('/api/email/test').set('Cookie', admin.cookie);
      expect(testRoute.status).toBe(200);
      expect(sendMailSpy).toHaveBeenCalled();

      const singleEmailRes = await sendEmail({ to: 'receiver@test.local', subject: 'Hi', text: 'Body' });
      expect(singleEmailRes.accepted).toEqual(['receiver@test.local']);
      await sendTestEmail('custom@test.local');
      await sendEmailOptimized({ to: 'custom2@test.local', subject: 'Hi 2', text: 'Body 2' });

      // Scheduler: seed due one-time & recurring reminders for today/past
      const todayStr = new Date().toISOString().split('T')[0];
      const oneTime = await prisma.reminder.create({
        data: {
          title: 'Due Today',
          description: 'Send dispatch docs',
          reminderDate: todayStr,
          repeat: 'None',
          status: 'Pending',
          email_to_send: 'notify@test.local',
          createdById: admin.user.id,
        },
      });
      const dailyRec = await prisma.reminder.create({
        data: {
          title: 'Daily Check',
          description: 'Recurring check',
          reminderDate: todayStr,
          repeat: 'Daily',
          status: 'Pending',
          email_to_send: 'notify@test.local',
          createdById: admin.user.id,
        },
      });

      const schedResult = await processDailyReminders();
      expect(schedResult.processedCount).toBeGreaterThanOrEqual(2);
      expect(schedResult.successCount).toBeGreaterThanOrEqual(2);
      expect(getLastRunTimestamp()).toBeTruthy();
      expect(getSchedulerLogs().length).toBeGreaterThanOrEqual(1);

      expect((await request(app).post('/api/reminders/trigger-cron').set('Cookie', admin.cookie)).status).toBe(200);
      expect((await request(app).get('/api/reminders/scheduler-logs').set('Cookie', admin.cookie)).status).toBe(200);

      const updatedOneTime = await prisma.reminder.findUnique({ where: { id: oneTime.id } });
      expect(updatedOneTime?.status).toBe('Completed');
      const updatedDaily = await prisma.reminder.findUnique({ where: { id: dailyRec.id } });
      expect(updatedDaily?.reminderDate).not.toBe(todayStr);
    } finally {
      createTransportSpy.mockRestore();
      if (origUser === undefined) delete process.env.EMAIL_USER;
      else process.env.EMAIL_USER = origUser;
      if (origPass === undefined) delete process.env.EMAIL_PASS;
      else process.env.EMAIL_PASS = origPass;
      if (origReceiver === undefined) delete process.env.RECEIVER_EMAIL;
      else process.env.RECEIVER_EMAIL = origReceiver;
    }
  });
});
