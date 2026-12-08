import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { matchPassword, hashPassword } from '../models/User';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { getJwtSecret, getJwtExpiresIn, getJwtExpiryMs } from '../config/jwt';
import { loginRateLimiter, passwordRateLimiter } from '../middleware/rateLimitMiddleware';
import { recordAudit, getClientIp, userAuditSnapshot } from '../services/auditService';
import { z } from 'zod';

const router = Router();

// Phase 6A step 3: request-body validation schemas
const emailSchema = z
  .string()
  .trim()
  .max(254)
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email address');

const setupSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  email: emailSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').max(200),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(200),
});

const generateToken = (id: string): string => {
  const secret = getJwtSecret();
  return jwt.sign({ id }, secret, {
    // Phase 6A step 2: short-lived tokens (JWT_EXPIRES_IN, default 8h)
    expiresIn: getJwtExpiresIn() as jwt.SignOptions['expiresIn'],
  });
};

// @route   GET /api/auth/setup-status
// @desc    Check if initial bootstrap setup is required (zero users in database)
// @access  Public
router.get('/setup-status', async (_req: Request, res: Response): Promise<void> => {
  try {
    const userCount = await prisma.user.count();
    res.status(200).json({
      success: true,
      setupRequired: userCount === 0,
      userCount,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error checking setup status' });
  }
});

// @route   POST /api/auth/setup
// @desc    First-time administrator setup (only allowed when zero users exist)
// @access  Public
router.post('/setup', passwordRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      res.status(400).json({ success: false, error: 'Initial setup has already been completed' });
      return;
    }

    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Name, email, and password are required',
      });
      return;
    }
    const { name, email, password } = parsed.data;

    const hashedPassword = await hashPassword(password);
    const adminUser = await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
      },
    });

    await recordAudit(prisma, {
      userId: adminUser.id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: adminUser.id,
      summary: `Initial administrator set up for ${adminUser.email}`,
      after: userAuditSnapshot(adminUser),
      ip: getClientIp(req),
    });

    const token = generateToken(adminUser.id);

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: getJwtExpiryMs(),
    });

    res.status(201).json({
      success: true,
      message: 'System administrator account initialized successfully',
      user: {
        id: adminUser.id,
        name: adminUser.name,
        email: adminUser.email,
        isAdmin: adminUser.isAdmin,
        hasPoAccess: adminUser.hasPoAccess,
        hasImsAccess: adminUser.hasImsAccess,
        mustChangePassword: adminUser.mustChangePassword,
      },
      token,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error executing initial setup' });
  }
});

// @route   POST /api/auth/login
// @desc    Authenticate user & set token cookie
// @access  Public
router.post('/login', loginRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Please provide email and password',
      });
      return;
    }
    const { email, password } = parsed.data;

    let user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (!user) {
      await recordAudit(prisma, {
        userId: null,
        action: 'LOGIN_FAILURE',
        entityType: 'User',
        entityId: null,
        summary: `Failed login for ${email}`,
        after: { email },
        ip: getClientIp(req),
      });
      res.status(401).json({ success: false, error: 'Invalid credentials' });
      return;
    }

    const isMatch = await matchPassword(password, user.password);
    if (!isMatch) {
      await recordAudit(prisma, {
        userId: user.id,
        action: 'LOGIN_FAILURE',
        entityType: 'User',
        entityId: user.id,
        summary: `Failed login for ${user.email}`,
        after: { email: user.email },
        ip: getClientIp(req),
      });
      res.status(401).json({ success: false, error: 'Invalid credentials' });
      return;
    }

    await recordAudit(prisma, {
      userId: user.id,
      action: 'LOGIN_SUCCESS',
      entityType: 'User',
      entityId: user.id,
      summary: `User ${user.email} logged in`,
      after: userAuditSnapshot(user),
      ip: getClientIp(req),
    });

    const token = generateToken(user.id);


    const memberships = await prisma.projectMember.findMany({
      where: { userId: user.id },
      select: { projectId: true, role: true },
    });

    res.cookie('token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: getJwtExpiryMs(), // matches JWT expiry (default 8h)
    });

    res.status(200).json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        isAdmin: user.isAdmin,
        hasPoAccess: user.hasPoAccess,
        hasImsAccess: user.hasImsAccess,
        mustChangePassword: user.mustChangePassword,
        projectMemberships: memberships,
        memberships,
      },
      token,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Server error during login' });
  }
});

// @route   POST /api/auth/logout
// @desc    Clear auth cookie & logout user
// @access  Public
router.post('/logout', (_req: Request, res: Response): void => {
  res.cookie('token', '', {
    httpOnly: true,
    expires: new Date(0),
    sameSite: 'lax',
  });
  res.status(200).json({ success: true, message: 'Logged out successfully' });
});

// @route   GET /api/auth/me
// @desc    Get current logged in user details
// @access  Private
router.get('/me', protect, async (req: AuthRequest, res: Response): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Not authenticated' });
    return;
  }

  // Fetch project memberships for authorization context
  const memberships = await prisma.projectMember.findMany({
    where: { userId: req.user.id },
    select: { projectId: true, role: true },
  });

  res.status(200).json({
    success: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      isAdmin: req.user.isAdmin,
      hasPoAccess: req.user.hasPoAccess,
      hasImsAccess: req.user.hasImsAccess,
      mustChangePassword: req.user.mustChangePassword,
      projectMemberships: memberships,
      memberships,
    },
  });
});

export default router;


