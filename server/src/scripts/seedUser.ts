import dotenv from 'dotenv';
import path from 'path';
import { connectDB, prisma } from '../config/db';
import { hashPassword } from '../models/User';

// Load environment variables if running directly
dotenv.config({ path: path.join(__dirname, '../../.env'), override: true });

export const seedInitialUser = async (): Promise<void> => {
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@maharshi.com').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
  const adminName = process.env.ADMIN_NAME || 'Maharshi Admin';

  try {
    const existingUser = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existingUser) {
      const hashedPassword = await hashPassword(adminPassword);
      await prisma.user.create({
        data: {
          name: adminName,
          email: adminEmail,
          password: hashedPassword,
          isAdmin: true,
          hasPoAccess: true,
          hasImsAccess: true,
        },
      });
      console.log(`[Auth Seed] Default system user created: ${adminEmail}`);
    } else if (!existingUser.isAdmin) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: { isAdmin: true, hasPoAccess: true, hasImsAccess: true },
      });
      console.log(`[Auth Seed] Promoted ${adminEmail} to System Administrator`);
    } else {
      console.log(`[Auth Seed] System user already exists: ${adminEmail}`);
    }
  } catch (error: any) {
    console.warn(`[Auth Seed] Seeding check skipped/deferred: ${error.message || error}`);
  }
};

const runStandaloneSeed = async () => {
  try {
    await connectDB();
    await seedInitialUser();
    console.log('[Auth Seed] Seeding completed successfully.');
    process.exit(0);
  } catch (error) {
    console.error('[Auth Seed] Error seeding user:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  runStandaloneSeed();
}
