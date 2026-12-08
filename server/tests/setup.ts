import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'vitest_test_jwt_secret_at_least_32_characters_long';

if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  const envPath = path.resolve(__dirname, '../.env');
  const parsedEnv = fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {};
  const baseUrl = parsedEnv.DATABASE_URL || process.env.DATABASE_URL;
  if (!baseUrl) {
    throw new Error('TEST_DATABASE_URL or DATABASE_URL in server/.env is required for tests.');
  }
  const parsed = new URL(baseUrl);
  parsed.pathname = '/po_builder_test';
  process.env.DATABASE_URL = parsed.toString();
}
