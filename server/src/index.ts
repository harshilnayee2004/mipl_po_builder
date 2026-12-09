import express, { Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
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
import auditRoutes from './routes/auditRoutes';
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
  if (process.env.NODE_ENV !== 'test') {
    const missingRequired = ['DATABASE_URL', 'JWT_SECRET'].filter(
      (name) => !process.env[name]?.trim()
    );
    if (missingRequired.length > 0) {
      throw new Error(`[Config] Missing required environment variables: ${missingRequired.join(', ')}`);
    }
  }
  assertJwtSecretConfigured();
} catch (err: any) {
  console.error(err.message || err);
  if (process.env.NODE_ENV !== 'test') {
    process.exit(1);
  }
}

const app = express();
const PORT = process.env.PORT || 5000;

// Phase 6A step 2: CORS allowlist from CORS_ORIGINS (comma-separated),
// falling back to the legacy CLIENT_ORIGIN and then to the two local
// clients. Requests without an Origin header (non-browser) are allowed.
const DEFAULT_CORS_ORIGINS = ['http://localhost:5173', 'http://localhost:5174'];
const corsOrigins = (() => {
  const fromEnv = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const legacy = process.env.CLIENT_ORIGIN ? [process.env.CLIENT_ORIGIN] : [];
  const origins = [...new Set([...(fromEnv.length > 0 ? fromEnv : DEFAULT_CORS_ORIGINS), ...legacy])];
  return origins.length > 0 ? origins : DEFAULT_CORS_ORIGINS;
})();

if (process.env.NODE_ENV !== 'test') {
  // Connect Database & Seed System User
  connectDB().then(() => {
    seedInitialUser();
  });

  // Initialize Daily Reminder Cron Scheduler
  initReminderScheduler();
}

// Middleware
// Phase 6A step 2: security headers, CORS allowlist, bounded body sizes.
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      const err = new Error('Origin not allowed by CORS') as Error & { statusCode?: number };
      err.statusCode = 403;
      callback(err);
    },
    credentials: true,
  })
);
app.use(cookieParser());
const bodyLimit = process.env.JSON_BODY_LIMIT || '1mb';
app.use(express.json({ limit: bodyLimit }));
app.use(express.urlencoded({ extended: true, limit: bodyLimit }));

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
// Phase 6A step 4: audit log is mounted inside auditRoutes with requireAdmin
app.use('/api/audit-logs', protect, requirePasswordChanged, auditRoutes);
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
