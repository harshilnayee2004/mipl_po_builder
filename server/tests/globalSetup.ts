import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { execFileSync } from 'child_process';
import { PrismaClient } from '../prisma/client';
import { assertTestDatabaseUrl } from '../src/utils/testDatabaseGuard';

export default async function globalSetup() {
  let testDbUrl = process.env.TEST_DATABASE_URL;

  if (!testDbUrl) {
    const envPath = path.resolve(__dirname, '../.env');
    const parsedEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
    const baseUrl = parsedEnv.DATABASE_URL || process.env.DATABASE_URL;
    if (!baseUrl) {
      throw new Error('TEST_DATABASE_URL or DATABASE_URL in server/.env is required for tests.');
    }
    const parsed = new URL(baseUrl);
    parsed.pathname = '/po_builder_test';
    testDbUrl = parsed.toString();
  }

  assertTestDatabaseUrl(testDbUrl, 'server test database setup');

  // Ensure the separate test database exists
  const adminUrl = new URL(testDbUrl);
  const testDbName = adminUrl.pathname.replace(/^\//, '');
  adminUrl.pathname = '/postgres';

  const adminPrisma = new PrismaClient({
    datasources: { db: { url: adminUrl.toString() } },
  });

  try {
    await adminPrisma.$connect();
    const rows = await adminPrisma.$queryRawUnsafe<Array<{ exists: number }>>(
      `SELECT 1 AS exists FROM pg_database WHERE datname = $1`,
      testDbName
    );
    if (rows.length === 0) {
      await adminPrisma.$executeRawUnsafe(`CREATE DATABASE "${testDbName.replace(/"/g, '')}"`);
    }
  } finally {
    await adminPrisma.$disconnect();
  }

  // Apply all Prisma migrations to the separate test database
  const serverDir = path.resolve(__dirname, '..');
  const prismaBin = path.resolve(
    serverDir,
    `node_modules/.bin/prisma${process.platform === 'win32' ? '.cmd' : ''}`
  );
  execFileSync(prismaBin, ['migrate', 'deploy'], {
    cwd: serverDir,
    env: { ...process.env, DATABASE_URL: testDbUrl },
    stdio: 'pipe',
    shell: true,
  });
}
