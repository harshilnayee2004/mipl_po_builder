import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { spawn } from 'child_process';
import path from 'path';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';
import { getJwtSecret } from '../src/config/jwt';
import { seedInitialUser } from '../src/scripts/seedUser';

async function resetTestDatabase() {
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
  password?: string;
  isAdmin?: boolean;
  hasPoAccess?: boolean;
  hasImsAccess?: boolean;
  mustChangePassword?: boolean;
}) {
  const password = opts.password || 'SecretPass123!';
  const hashedPassword = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      name: opts.name,
      email: opts.email.toLowerCase(),
      password: hashedPassword,
      isAdmin: opts.isAdmin ?? false,
      hasPoAccess: opts.hasPoAccess ?? true,
      hasImsAccess: opts.hasImsAccess ?? true,
      mustChangePassword: opts.mustChangePassword ?? false,
    },
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password });

  expect(loginRes.status).toBe(200);
  const cookie = loginRes.headers['set-cookie'];
  return { user, password, cookie };
}

describe('Phase 1 Security Regression Tests', () => {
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

  it('Hole 1: blocks non-members on /api/projects/:id, member routes, sync/po, and item project transfer', async () => {
    const admin = await createAndLoginUser({
      name: 'Admin',
      email: 'admin@test.local',
      isAdmin: true,
    });
    const outsider = await createAndLoginUser({
      name: 'Outsider',
      email: 'outsider@test.local',
      hasImsAccess: true,
    });
    const viewer = await createAndLoginUser({
      name: 'Viewer',
      email: 'viewer@test.local',
      hasImsAccess: true,
    });
    const editorA = await createAndLoginUser({
      name: 'EditorA',
      email: 'editora@test.local',
      hasImsAccess: true,
    });

    const projectA = await prisma.project.create({
      data: { name: 'Alpha', code: 'ALPHA', createdBy: admin.user.id },
    });
    const projectB = await prisma.project.create({
      data: { name: 'Beta', code: 'BETA', createdBy: admin.user.id },
    });

    await prisma.projectMember.createMany({
      data: [
        { projectId: projectB.id, userId: viewer.user.id, role: 'VIEWER' },
        { projectId: projectA.id, userId: editorA.user.id, role: 'EDITOR' },
      ],
    });

    // Non-member cannot GET/PUT/DELETE project or manage members
    expect((await request(app).get(`/api/projects/${projectB.id}`).set('Cookie', outsider.cookie)).status).toBe(403);
    expect((await request(app).put(`/api/projects/${projectB.id}`).set('Cookie', outsider.cookie).send({ name: 'Hacked' })).status).toBe(403);
    expect((await request(app).delete(`/api/projects/${projectB.id}`).set('Cookie', outsider.cookie)).status).toBe(403);
    expect((await request(app).post(`/api/projects/${projectB.id}/members`).set('Cookie', outsider.cookie).send({ userId: outsider.user.id, role: 'TL' })).status).toBe(403);
    expect((await request(app).delete(`/api/projects/${projectB.id}/members/${viewer.user.id}`).set('Cookie', outsider.cookie)).status).toBe(403);

    // Non-member and VIEWER cannot sync PO items into projectB (and no projectId does not fall through to IMS access)
    expect((await request(app).post('/api/inventory/sync/po').set('Cookie', outsider.cookie).send({ projectId: projectB.id, items: [{ description: 'Bolt', qty: 1, unit: 'pcs', poId: 'PO1' }] })).status).toBe(403);
    expect((await request(app).post('/api/inventory/sync/po').set('Cookie', viewer.cookie).send({ projectId: projectB.id, items: [{ description: 'Bolt', qty: 1, unit: 'pcs', poId: 'PO1' }] })).status).toBe(403);
    expect((await request(app).post('/api/inventory/sync/po').set('Cookie', outsider.cookie).send({ items: [{ description: 'Bolt', qty: 1, unit: 'pcs', poId: 'PO1' }] })).status).toBe(403);

    // Editor of Project A cannot move an item from Project A into Project B
    const itemA = await prisma.inventoryItem.create({
      data: { name: 'Valve', quantity: 5, unit: 'pcs', projectId: projectA.id, createdBy: 'Admin' },
    });
    const moveRes = await request(app)
      .put(`/api/inventory/items/${itemA.id}`)
      .set('Cookie', editorA.cookie)
      .send({ projectId: projectB.id });
    expect(moveRes.status).toBe(403);
  });

  it('Hole 2: prevents TL takeover, protects admin email/password from other admins, and enforces currentPassword on /me/password', async () => {
    const admin1 = await createAndLoginUser({
      name: 'Admin One',
      email: 'admin1@test.local',
      isAdmin: true,
    });
    const admin2 = await createAndLoginUser({
      name: 'Admin Two',
      email: 'admin2@test.local',
      isAdmin: true,
    });
    const tl = await createAndLoginUser({
      name: 'Team Lead',
      email: 'tl@test.local',
      hasImsAccess: true,
    });
    const member = await createAndLoginUser({
      name: 'Member',
      email: 'member@test.local',
      hasImsAccess: true,
    });

    const project = await prisma.project.create({
      data: { name: 'Shared', code: 'SHD', createdBy: admin1.user.id },
    });
    await prisma.projectMember.createMany({
      data: [
        { projectId: project.id, userId: tl.user.id, role: 'TL' },
        { projectId: project.id, userId: member.user.id, role: 'VIEWER' },
        { projectId: project.id, userId: admin1.user.id, role: 'EDITOR' },
      ],
    });

    // TL cannot edit another member's or admin's email/password/flags
    expect((await request(app).put(`/api/users/${member.user.id}`).set('Cookie', tl.cookie).send({ email: 'pwned@test.local' })).status).toBe(403);
    expect((await request(app).put(`/api/users/${admin1.user.id}`).set('Cookie', tl.cookie).send({ password: 'newpassword' })).status).toBe(403);

    // Another admin cannot change admin1's email or password
    expect((await request(app).put(`/api/users/${admin1.user.id}`).set('Cookie', admin2.cookie).send({ email: 'hijack@test.local' })).status).toBe(403);
    expect((await request(app).put(`/api/users/${admin1.user.id}`).set('Cookie', admin2.cookie).send({ password: 'hijack123' })).status).toBe(403);

    // POST /api/users/me/password requires valid currentPassword
    const wrongCurrent = await request(app)
      .post('/api/users/me/password')
      .set('Cookie', member.cookie)
      .send({ currentPassword: 'wrong-password', newPassword: 'NewStrongPassword1!' });
    expect(wrongCurrent.status).toBe(401);

    const validChange = await request(app)
      .post('/api/users/me/password')
      .set('Cookie', member.cookie)
      .send({ currentPassword: member.password, newPassword: 'NewStrongPassword1!' });
    expect(validChange.status).toBe(200);

    const loginNew = await request(app)
      .post('/api/auth/login')
      .send({ email: member.user.email, password: 'NewStrongPassword1!' });
    expect(loginNew.status).toBe(200);
  });

  it('Hole 3: isolates reminders by createdById, whitelists fields, and locks cron/logs to admin', async () => {
    const admin = await createAndLoginUser({
      name: 'Admin',
      email: 'admin@test.local',
      isAdmin: true,
    });
    const userA = await createAndLoginUser({
      name: 'User A',
      email: 'usera@test.local',
      hasPoAccess: true,
    });
    const userB = await createAndLoginUser({
      name: 'User B',
      email: 'userb@test.local',
      hasPoAccess: true,
    });

    // User A creates reminder while trying to spoof createdById to User B
    const createRes = await request(app)
      .post('/api/reminders')
      .set('Cookie', userA.cookie)
      .send({
        title: 'User A Reminder',
        reminderDate: '2026-12-20',
        createdById: userB.user.id,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.createdById).toBe(userA.user.id);

    const remId = createRes.body.data.id;

    // User B cannot list, view, edit, or delete User A's reminder
    const listB = await request(app).get('/api/reminders').set('Cookie', userB.cookie);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(0);

    expect((await request(app).get(`/api/reminders/${remId}`).set('Cookie', userB.cookie)).status).toBe(403);
    expect((await request(app).put(`/api/reminders/${remId}`).set('Cookie', userB.cookie).send({ title: 'Tampered' })).status).toBe(403);
    expect((await request(app).delete(`/api/reminders/${remId}`).set('Cookie', userB.cookie)).status).toBe(403);

    // User A updating cannot reassign createdById
    const updateA = await request(app)
      .put(`/api/reminders/${remId}`)
      .set('Cookie', userA.cookie)
      .send({ title: 'Updated Title', createdById: userB.user.id });
    expect(updateA.status).toBe(200);
    expect(updateA.body.data.createdById).toBe(userA.user.id);

    // Non-admin cannot access scheduler-logs or trigger-cron; admin can
    expect((await request(app).get('/api/reminders/scheduler-logs').set('Cookie', userA.cookie)).status).toBe(403);
    expect((await request(app).post('/api/reminders/trigger-cron').set('Cookie', userA.cookie)).status).toBe(403);
    expect((await request(app).get('/api/reminders/scheduler-logs').set('Cookie', admin.cookie)).status).toBe(200);
  });

  it('Hole 4: rejects PO routes when hasPoAccess is false and user is not admin', async () => {
    const imsOnlyUser = await createAndLoginUser({
      name: 'IMS Only',
      email: 'imsonly@test.local',
      isAdmin: false,
      hasPoAccess: false,
      hasImsAccess: true,
    });

    expect((await request(app).get('/api/reminders').set('Cookie', imsOnlyUser.cookie)).status).toBe(403);
    expect((await request(app).post('/api/reminders').set('Cookie', imsOnlyUser.cookie).send({ title: 'Blocked', reminderDate: '2026-12-20' })).status).toBe(403);
    expect((await request(app).get('/api/email/verify').set('Cookie', imsOnlyUser.cookie)).status).toBe(403);
  });

  it('Hole 5: locks POST /api/email/send and restricts /verify and /test to admin', async () => {
    const admin = await createAndLoginUser({
      name: 'Admin',
      email: 'admin@test.local',
      isAdmin: true,
    });
    const poUser = await createAndLoginUser({
      name: 'PO User',
      email: 'pouser@test.local',
      isAdmin: false,
      hasPoAccess: true,
    });

    // Arbitrary /api/email/send is locked for both regular PO users and admins
    expect((await request(app).post('/api/email/send').set('Cookie', poUser.cookie).send({ to: 'victim@example.com', subject: 'Phish', text: 'hi' })).status).toBe(403);
    expect((await request(app).post('/api/email/send').set('Cookie', admin.cookie).send({ to: 'victim@example.com', subject: 'Phish', text: 'hi' })).status).toBe(403);

    // /verify and /test are admin-only
    expect((await request(app).get('/api/email/verify').set('Cookie', poUser.cookie)).status).toBe(403);
    expect((await request(app).post('/api/email/test').set('Cookie', poUser.cookie).send({ to: 'victim@example.com' })).status).toBe(403);
  });

  it('Hole 6: refuses to start or issue tokens when JWT_SECRET is missing or < 32 chars', async () => {
    const original = process.env.JWT_SECRET;
    try {
      delete process.env.JWT_SECRET;
      expect(() => getJwtSecret()).toThrow(/at least 32 characters/i);

      process.env.JWT_SECRET = 'too-short-secret';
      expect(() => getJwtSecret()).toThrow(/at least 32 characters/i);
    } finally {
      process.env.JWT_SECRET = original;
    }

    // Also prove server process refuses to start with short JWT_SECRET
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

  it('Hole 7: seeds initial admin once with mustChangePassword=true and blocks protected routes until changed', async () => {
    const origEmail = process.env.ADMIN_EMAIL;
    const origPass = process.env.ADMIN_PASSWORD;

    try {
      // Without env vars, seeding empty DB creates nothing
      delete process.env.ADMIN_EMAIL;
      delete process.env.ADMIN_PASSWORD;
      await seedInitialUser();
      expect(await prisma.user.count()).toBe(0);

      // With env vars, seeds initial admin with mustChangePassword=true
      process.env.ADMIN_EMAIL = 'firstadmin@test.local';
      process.env.ADMIN_PASSWORD = 'InitialTempPassword1!';
      await seedInitialUser();
      expect(await prisma.user.count()).toBe(1);

      const seeded = await prisma.user.findUnique({ where: { email: 'firstadmin@test.local' } });
      expect(seeded?.mustChangePassword).toBe(true);

      // Subsequent runs do NOT recreate or promote non-admins
      await prisma.user.update({ where: { id: seeded!.id }, data: { isAdmin: false } });
      await seedInitialUser();
      const afterSecondRun = await prisma.user.findUnique({ where: { id: seeded!.id } });
      expect(afterSecondRun?.isAdmin).toBe(false);
      expect(await prisma.user.count()).toBe(1);

      // Restore admin flag and verify mustChangePassword enforcement
      await prisma.user.update({ where: { id: seeded!.id }, data: { isAdmin: true } });

      const loginRes = await request(app)
        .post('/api/auth/login')
        .send({ email: 'firstadmin@test.local', password: 'InitialTempPassword1!' });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.user.mustChangePassword).toBe(true);
      const cookie = loginRes.headers['set-cookie'];

      // Protected routes are blocked until password is changed
      const blockedProjects = await request(app).get('/api/projects').set('Cookie', cookie);
      expect(blockedProjects.status).toBe(403);
      expect(blockedProjects.body.code).toBe('PASSWORD_CHANGE_REQUIRED');

      // Change password via /api/users/me/password
      const changeRes = await request(app)
        .post('/api/users/me/password')
        .set('Cookie', cookie)
        .send({ currentPassword: 'InitialTempPassword1!', newPassword: 'RotatedStrongPassword1!' });
      expect(changeRes.status).toBe(200);

      // Now protected routes work
      const allowedProjects = await request(app).get('/api/projects').set('Cookie', cookie);
      expect(allowedProjects.status).toBe(200);
    } finally {
      process.env.ADMIN_EMAIL = origEmail;
      process.env.ADMIN_PASSWORD = origPass;
    }
  });
});
