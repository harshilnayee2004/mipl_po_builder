import dotenv from 'dotenv';
import path from 'path';
import { connectDB, prisma } from '../config/db';
import { hashPassword } from '../models/User';
import { assertTestDatabaseUrl } from '../utils/testDatabaseGuard';

// Load environment variables if running directly (skip in test mode so test DB URL is preserved)
if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: path.join(__dirname, '../../.env') });
}

export const seedInitialUser = async (): Promise<void> => {
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return;
    }

    const rawEmail = process.env.ADMIN_EMAIL;
    const rawPassword = process.env.ADMIN_PASSWORD;
    const adminName = (process.env.ADMIN_NAME || 'System Admin').trim();

    if (!rawEmail || !rawEmail.trim() || !rawPassword || !rawPassword.trim()) {
      console.warn(
        '[Auth Seed] Skipped initial admin seed: ADMIN_EMAIL and ADMIN_PASSWORD must be set in environment when zero users exist.'
      );
      return;
    }

    const adminEmail = rawEmail.toLowerCase().trim();
    const hashedPassword = await hashPassword(rawPassword);

    await prisma.user.create({
      data: {
        name: adminName,
        email: adminEmail,
        password: hashedPassword,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
        mustChangePassword: true,
      },
    });
    console.log(`[Auth Seed] Initial system administrator seeded: ${adminEmail} (password change required on first login)`);
  } catch (error: any) {
    console.warn(`[Auth Seed] Seeding check skipped/deferred: ${error.message || error}`);
  }
};

const runStandaloneSeed = async () => {
  try {
    assertTestDatabaseUrl(process.env.DATABASE_URL, 'standalone user seed');
    await connectDB();
    await seedInitialUser();
    console.log('[Auth Seed] Seeding completed.');
    process.exit(0);
  } catch (error) {
    console.error('[Auth Seed] Error seeding user:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  runStandaloneSeed();
}
