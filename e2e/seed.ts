import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { assertTestDatabaseUrl } from '../server/src/utils/testDatabaseGuard';

const serverRequire = createRequire(path.resolve(__dirname, '../server/package.json'));
const dotenv = serverRequire('dotenv') as typeof import('dotenv');
const bcrypt = serverRequire('bcryptjs') as typeof import('bcryptjs');
const { PrismaClient } = serverRequire('./prisma/client');

export const E2E_ADMIN_EMAIL = 'e2e-admin@test.local';
export const E2E_ADMIN_PASSWORD = 'E2ePass123!';
export const E2E_JWT_SECRET =
  process.env.E2E_JWT_SECRET || 'e2e_test_jwt_secret_at_least_32_characters_long_001';

export function resolveTestDatabaseUrl(): string {
  const explicit = process.env.E2E_DATABASE_URL || process.env.TEST_DATABASE_URL;
  if (explicit) {
    assertTestDatabaseUrl(explicit, 'E2E seed');
    return explicit;
  }

  const envPath = path.resolve(__dirname, '../server/.env');
  const parsedEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
  const baseUrl = parsedEnv.DATABASE_URL || process.env.DATABASE_URL;
  if (!baseUrl) {
    throw new Error('TEST_DATABASE_URL / E2E_DATABASE_URL or server/.env DATABASE_URL is required for E2E tests.');
  }
  const url = new URL(baseUrl);
  url.pathname = '/po_builder_test';
  const testUrl = url.toString();
  assertTestDatabaseUrl(testUrl, 'E2E seed');
  return testUrl;
}

export async function ensureAndSeedTestDatabase(): Promise<string> {
  const testDbUrl = resolveTestDatabaseUrl();

  const adminUrl = new URL(testDbUrl);
  const testDbName = adminUrl.pathname.replace(/^\//, '');
  adminUrl.pathname = '/postgres';

  const adminPrisma = new PrismaClient({
    datasources: { db: { url: adminUrl.toString() } },
  });

  try {
    await adminPrisma.$connect();
    const rows = await adminPrisma.$queryRawUnsafe(
      `SELECT 1 AS exists FROM pg_database WHERE datname = $1`,
      testDbName
    );
    if (Array.isArray(rows) && rows.length === 0) {
      await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${testDbName.replace(/"/g, '')}"`);
    }
  } finally {
    await adminPrisma.$disconnect();
  }

  const serverDir = path.resolve(__dirname, '../server');
  const prismaBin = path.resolve(
    serverDir,
    `node_modules/.bin/prisma${process.platform === 'win32' ? '.cmd' : ''}`
  );

  execFileSync(prismaBin, ['migrate', 'deploy'], {
    cwd: serverDir,
    env: { ...process.env, DATABASE_URL: testDbUrl },
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });

  const prisma = new PrismaClient({
    datasources: { db: { url: testDbUrl } },
  });

  try {
    await prisma.$connect();

    // Clean all tables in dependency order (synthetic test DB only)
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

    const hashedPassword = await bcrypt.hash(E2E_ADMIN_PASSWORD, 10);
    await prisma.user.create({
      data: {
        name: 'E2E Test Admin',
        email: E2E_ADMIN_EMAIL,
        password: hashedPassword,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
        mustChangePassword: false,
      },
    });

    await prisma.companySettings.create({
      data: {
        id: 'default',
        companyName: 'Test Engineering Pvt. Ltd.',
        tagline: 'Automated E2E Test Company',
        addressLine1: '100 Test Park',
        city: 'Ahmedabad',
        state: 'Gujarat',
        stateCode: '24',
        pincode: '380009',
        phone: '079-00000000',
        email: 'e2e-company@test.local',
        gstin: '24AAJCM0488L1Z4',
        panNo: 'AAJCM0488L',
        jurisdictionCity: 'Ahmedabad',
        defaultPaymentTerms: '100% against delivery.',
        defaultDeliveryTerms: 'Deliver within 15 days.',
      },
    });
  } finally {
    await prisma.$disconnect();
  }

  return testDbUrl;
}
