import express, { Request, Response } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { connectDB } from './config/db';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/authRoutes';
import userRoutes from './routes/userRoutes';
import projectRoutes from './routes/projectRoutes';
import inventoryRoutes from './routes/inventoryRoutes';
import reminderRoutes from './routes/reminderRoutes';
import emailRoutes from './routes/emailRoutes';
import vendorRoutes from './routes/vendorRoutes';
import productRoutes from './routes/productRoutes';
import purchaseOrderRoutes from './routes/purchaseOrderRoutes';
import settingsRoutes from './routes/settingsRoutes';
import importRoutes from './routes/importRoutes';
import { isEmailConfigured } from './services/emailService';
import { initReminderScheduler } from './services/reminderScheduler';
import { seedInitialUser } from './scripts/seedUser';
import { protect } from './middleware/authMiddleware';
import { requireModuleAccess, requirePasswordChanged } from './middleware/permissionsMiddleware';
import { assertJwtSecretConfigured } from './config/jwt';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config();
}

// Phase 6A step 1: refuse to start without a valid JWT_SECRET (no fallback).
try {
  assertJwtSecretConfigured();
} catch (err: any) {
  console.error(err.message || err);
  if (process.env.NODE_ENV !== 'test') {
    process.exit(1);
  }
}

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

if (process.env.NODE_ENV !== 'test') {
  // Connect Database & Seed System User
  connectDB().then(() => {
    seedInitialUser();
  });

  // Initialize Daily Reminder Cron Scheduler
  initReminderScheduler();
}

// Middleware
app.use(
  cors({
    origin: [CLIENT_ORIGIN, 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://localhost:5174'],
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Health Check Endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'unified-pob-ims-server',
    emailServiceConfigured: isEmailConfigured(),
  });
});

// Shared Infrastructure API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', protect, requirePasswordChanged, projectRoutes);

// Inventory Management Domain API Routes
app.use('/api/inventory', protect, requirePasswordChanged, inventoryRoutes);

// PO Builder Domain API Routes (with module guard)
app.use('/api/reminders', protect, requirePasswordChanged, requireModuleAccess('po'), reminderRoutes);
app.use('/api/email', protect, requirePasswordChanged, requireModuleAccess('po'), emailRoutes);
app.use('/api/vendors', protect, requirePasswordChanged, requireModuleAccess('po'), vendorRoutes);
app.use('/api/products', protect, requirePasswordChanged, requireModuleAccess('po'), productRoutes);
app.use('/api/purchase-orders', protect, requirePasswordChanged, requireModuleAccess('po'), purchaseOrderRoutes);
app.use('/api/settings', protect, requirePasswordChanged, requireModuleAccess('po'), settingsRoutes);
app.use('/api/import', protect, requirePasswordChanged, requireModuleAccess('po'), importRoutes);

// 404 Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ success: false, error: 'API Endpoint Not Found' });
});

// Global Error Handler
app.use(errorHandler);

// Start Server
if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`[Server] Service running on http://localhost:${PORT}`);
  });
}

export default app;
