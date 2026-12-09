import { ensureAndSeedTestDatabase } from './seed';

export default async function globalSetup() {
  await ensureAndSeedTestDatabase();
}
