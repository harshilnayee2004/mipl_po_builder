import { PrismaClient } from '../../prisma/client';

export const prisma = new PrismaClient();

export let isDbConnected = false;

export const connectDB = async (): Promise<void> => {
  try {
    await prisma.$connect();
    isDbConnected = true;
    console.log(`[Database] PostgreSQL Database Connected via Prisma`);
  } catch (error) {
    isDbConnected = false;
    console.warn(`[Database] PostgreSQL Connection Warning: ${(error as Error).message}`);
    console.warn('[Database] Server will handle API requests gracefully without hanging when DB is offline.');
  }
};
