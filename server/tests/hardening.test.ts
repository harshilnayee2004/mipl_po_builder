import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import path from 'path';
import { spawn } from 'child_process';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';
import { getJwtSecret, assertJwtSecretConfigured } from '../src/config/jwt';
import { errorHandler } from '../src/middleware/errorHandler';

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
  return { user, password, cookie: loginRes.headers['set-cookie'] };
}

describe('Phase 6A Hardening and Audit Log Tests', () => {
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

  it('missing or short JWT_SECRET blocks startup (no fallback)', async () => {
    const original = process.env.JWT_SECRET;
    try {
      delete process.env.JWT_SECRET;
      expect(() => assertJwtSecretConfigured()).toThrow(/JWT_SECRET/);
      expect(() => getJwtSecret()).toThrow(/32 characters/);

      process.env.JWT_SECRET = 'too-short';
      expect(() => assertJwtSecretConfigured()).toThrow(/JWT_SECRET/);
    } finally {
      process.env.JWT_SECRET = original;
    }
    expect(() => assertJwtSecretConfigured()).not.toThrow();

    // Server process refuses to start with a short secret
    const tsxCli = path.resolve(__dirname, '../node_modules/tsx/dist/cli.mjs');
    const result = await new Promise<{ code: number | null; output: string }>((resolve, reject) => {
      const child = spawn(process.execPath, [tsxCli, 'src/index.ts'], {
        cwd: path.resolve(__dirname, '..'),
        env: { ...process.env, NODE_ENV: 'production', JWT_SECRET: 'short' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => {
        stdout += String(chunk);
      });
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk);
      });
      child.on('error', reject);
      child.on('close', (code) => resolve({ code, output: stderr || stdout }));
    });
    expect(result.code).toBe(1);
    expect(result.output).toMatch(/JWT_SECRET/i);
  }, 30000);

  it('rejects disallowed CORS origins and allows configured origins', async () => {
    const disallowed = await request(app)
      .get('/health')
      .set('Origin', 'http://evil.example.com');
    expect(disallowed.status).toBe(403);
    expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();

    const allowed = await request(app)
      .get('/health')
      .set('Origin', 'http://localhost:5173');
    expect(allowed.status).toBe(200);
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:5173');

    // Helmet security headers are present
    expect(allowed.headers['x-content-type-options']).toBeTruthy();
  });

  it('login rate limit triggers after 10 attempts per 15 minutes', async () => {
    const user = await createAndLoginUser({
      name: 'Rate Limit User',
      email: 'rate-limit@test.local',
    });
    expect(user).toBeTruthy();

    process.env.RATE_LIMIT_IN_TESTS = 'true';
    try {
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) {
        const res = await request(app)
          .post('/api/auth/login')
          .send({ email: 'rate-limit@test.local', password: 'WrongPassword1!' });
        statuses.push(res.status);
      }
      expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
      expect(statuses[10]).toBe(429);
    } finally {
      delete process.env.RATE_LIMIT_IN_TESTS;
    }

    // Failed logins were audited
    const failures = await prisma.auditLog.findMany({
      where: { action: 'LOGIN_FAILURE', userId: user.user.id },
    });
    expect(failures.length).toBeGreaterThanOrEqual(10);
  });

  it('an expired token gives 401', async () => {
    const user = await createAndLoginUser({
      name: 'Expiry User',
      email: 'expiry@test.local',
    });

    const expired = jwt.sign({ id: user.user.id }, getJwtSecret(), { expiresIn: -10 });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);

    // A fresh valid token still works
    const fresh = jwt.sign({ id: user.user.id }, getJwtSecret(), { expiresIn: '8h' });
    const okRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${fresh}`);
    expect(okRes.status).toBe(200);
  });

  it('invalid request bodies give 400 with clear messages', async () => {
    const admin = await createAndLoginUser({
      name: 'Validation Admin',
      email: 'validation-admin@test.local',
      isAdmin: true,
    });

    // Auth: missing fields / malformed email
    expect((await request(app).post('/api/auth/login').send({})).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: 'x' })).status).toBe(400);

    // Users: invalid email on create
    const badUser = await request(app)
      .post('/api/users')
      .set('Cookie', admin.cookie)
      .send({ name: 'Bad', email: 'nope', password: 'SecretPass123!' });
    expect(badUser.status).toBe(400);
    expect(badUser.body.error).toMatch(/email/i);

    // Projects: missing name/code (admin has IMS access implicitly)
    const badProject = await request(app)
      .post('/api/projects')
      .set('Cookie', admin.cookie)
      .send({ name: 'Only Name' });
    expect(badProject.status).toBe(400);

    // Vendors: missing name
    expect((await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ code: 'V1' })).status).toBe(400);

    // POs: missing required fields
    expect((await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({ vendorName: '' })).status).toBe(400);

    // Inventory: missing item name
    expect((await request(app)
      .post('/api/inventory/items')
      .set('Cookie', admin.cookie)
      .send({ quantity: 5 })).status).toBe(400);
  });

  it('production error responses never leak stack traces', () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const err = new Error('database exploded at secret internal location') as any;
      err.stack = 'Error: database exploded\n    at internal (secret.ts:1:1)';
      let status = 0;
      let body: any = null;
      const res: any = {
        status(code: number) {
          status = code;
          return this;
        },
        json(payload: any) {
          body = payload;
          return this;
        },
      };
      errorHandler(err, {} as any, res, (() => undefined) as any);
      expect(status).toBe(500);
      expect(body.error).toBe('Internal Server Error');
      expect(body.stack).toBeUndefined();
      expect(JSON.stringify(body)).not.toContain('secret.ts');
    } finally {
      process.env.NODE_ENV = originalEnv;
    }
  });

  it('writes audit rows for finalise, GRN, adjust and role change; non-admin gets 403 on the audit log', async () => {
    const admin = await createAndLoginUser({
      name: 'Audit Admin',
      email: 'audit-admin@test.local',
      isAdmin: true,
    });
    const editor = await createAndLoginUser({
      name: 'Audit Editor',
      email: 'audit-editor@test.local',
      hasPoAccess: true,
      hasImsAccess: true,
    });

    const project = await prisma.project.create({
      data: { name: 'Audit Project', code: 'AUDP', createdBy: admin.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: editor.user.id, role: 'EDITOR' },
    });

    const vendor = await prisma.vendor.create({
      data: { name: 'Audit Vendor', code: 'AUDV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    // Draft PO then finalise via PUT
    const draftRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', editor.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        projectId: project.id,
        vendorId: vendor.id,
        vendorName: 'Audit Vendor',
        vendorState: 'Gujarat',
        status: 'Draft',
        items: [{ description: 'Audit Item', qty: 10, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(draftRes.status).toBe(201);
    const po = draftRes.body.data;

    const finaliseRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', editor.cookie)
      .send({ status: 'Approved' });
    expect(finaliseRes.status).toBe(200);

    const finaliseAudit = await prisma.auditLog.findFirst({
      where: { action: 'PO_FINALISED', entityType: 'PurchaseOrder', entityId: po.id },
    });
    expect(finaliseAudit).toBeTruthy();
    expect(finaliseAudit?.userId).toBe(editor.user.id);

    // Goods receipt
    const grnRes = await request(app)
      .post(`/api/purchase-orders/${po.id}/receipts`)
      .set('Cookie', editor.cookie)
      .send({ lines: [{ poItemId: po.items[0].id, qtyReceived: 4 }] });
    expect(grnRes.status).toBe(201);
    const grnAudit = await prisma.auditLog.findFirst({
      where: { action: 'GOODS_RECEIVED', entityType: 'GoodsReceipt' },
    });
    expect(grnAudit).toBeTruthy();
    expect(grnAudit?.entityId).toBe(grnRes.body.data.grn.id);

    // Stock ADJUST with a reason
    const invItemId = grnRes.body.data.grn.lines[0].inventoryItemId;
    const adjustRes = await request(app)
      .post(`/api/inventory/items/${invItemId}/adjust`)
      .set('Cookie', editor.cookie)
      .send({ qty: -1, reason: 'Audit adjust test' });
    expect(adjustRes.status).toBe(201);
    const adjustAudit = await prisma.auditLog.findFirst({
      where: { action: 'STOCK_ADJUSTED', entityType: 'InventoryItem', entityId: invItemId },
    });
    expect(adjustAudit).toBeTruthy();
    expect((adjustAudit?.after as any)?.quantity).toBe(3);

    // Password change (also audited, last editor action before role flip)
    const pwRes = await request(app)
      .post('/api/users/me/password')
      .set('Cookie', editor.cookie)
      .send({ currentPassword: editor.password, newPassword: 'NewSecret123!' });
    expect(pwRes.status).toBe(200);
    expect(await prisma.auditLog.findFirst({ where: { action: 'PASSWORD_CHANGED', userId: editor.user.id } })).toBeTruthy();

    // Role/permission change by admin
    const roleRes = await request(app)
      .put(`/api/users/${editor.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ hasPoAccess: false });
    expect(roleRes.status).toBe(200);
    const roleAudit = await prisma.auditLog.findFirst({
      where: { action: 'USER_PERMISSIONS_CHANGED', entityType: 'User', entityId: editor.user.id },
    });
    expect(roleAudit).toBeTruthy();
    expect((roleAudit?.before as any)?.hasPoAccess).toBe(true);
    expect((roleAudit?.after as any)?.hasPoAccess).toBe(false);

    // Login success was audited for both users
    expect(await prisma.auditLog.findFirst({ where: { action: 'LOGIN_SUCCESS', userId: admin.user.id } })).toBeTruthy();

    // Non-admin gets 403 on the audit log API
    const denied = await request(app)
      .get('/api/audit-logs')
      .set('Cookie', editor.cookie);
    expect(denied.status).toBe(403);

    // Admin can list with filters + pagination
    const listRes = await request(app)
      .get('/api/audit-logs?action=PO_FINALISED&page=1&limit=10')
      .set('Cookie', admin.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(listRes.body.data.every((r: any) => r.action === 'PO_FINALISED')).toBe(true);
    expect(listRes.body.pagination.total).toBeGreaterThanOrEqual(1);

    // No password hash (or plaintext) anywhere in audit payloads
    const editorAfter = await prisma.user.findUnique({ where: { id: editor.user.id } });
    const allRows = await prisma.auditLog.findMany();
    const serialized = JSON.stringify(allRows);
    expect(serialized).not.toContain(editorAfter!.password);
    expect(serialized).not.toContain('SecretPass123!');
    expect(serialized).not.toContain('NewSecret123!');
    expect(serialized).not.toContain('$2');
  });
});
