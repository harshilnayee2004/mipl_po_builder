import { Router, Response } from 'express';
import { prisma } from '../config/db';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/permissionsMiddleware';
import { hashPassword } from '../models/User';

const router = Router();

// Apply authentication to all user management routes
router.use(protect);

// @route   GET /api/users
// @desc    List all users (with their module access flags & project count)
// @access  Private (Admin only or authenticated users listing team)
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        email: true,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
        createdAt: true,
        updatedAt: true,
        memberships: {
          select: {
            projectId: true,
            role: true,
            project: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ success: true, data: users });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error listing users' });
  }
});

// @route   POST /api/users
// @desc    Create a new user with module access rights
// @access  Private (Admin only)
router.post('/', requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, password, isAdmin, hasPoAccess, hasImsAccess } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({ success: false, error: 'Name, email, and password are required' });
      return;
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (existingUser) {
      res.status(400).json({ success: false, error: 'User with this email already exists' });
      return;
    }

    const isAdminFlag = Boolean(isAdmin);
    const hashedPassword = await hashPassword(password);
    const newUser = await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        isAdmin: isAdminFlag,
        hasPoAccess: isAdminFlag ? true : (hasPoAccess !== undefined ? Boolean(hasPoAccess) : true),
        hasImsAccess: isAdminFlag ? true : (hasImsAccess !== undefined ? Boolean(hasImsAccess) : true),
      },
      select: {
        id: true,
        name: true,
        email: true,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
        createdAt: true,
      },
    });

    res.status(201).json({ success: true, data: newUser });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error creating user' });
  }
});

// @route   PUT /api/users/:id
// @desc    Update user permissions and profile
// @access  Private (Admin only or user editing self)
router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const isSelf = req.user?.id === id;
    const isAdmin = req.user?.isAdmin;

    if (!isSelf && !isAdmin) {
      res.status(403).json({ success: false, error: 'Access denied: Admin privileges required to update other users' });
      return;
    }

    const { name, email, password, hasPoAccess, hasImsAccess, isAdmin: setAdmin } = req.body;
    const updateData: any = {};

    if (name) updateData.name = name;
    if (email) updateData.email = email.toLowerCase().trim();
    if (password) updateData.password = await hashPassword(password);

    // Only Admins can modify permissions / module flags
    if (isAdmin) {
      if (setAdmin !== undefined) updateData.isAdmin = Boolean(setAdmin);
      if (updateData.isAdmin === true) {
        updateData.hasPoAccess = true;
        updateData.hasImsAccess = true;
      } else {
        if (hasPoAccess !== undefined) updateData.hasPoAccess = Boolean(hasPoAccess);
        if (hasImsAccess !== undefined) updateData.hasImsAccess = Boolean(hasImsAccess);
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        name: true,
        email: true,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
        updatedAt: true,
      },
    });

    res.json({ success: true, data: updatedUser });
  } catch (error: any) {
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }
    res.status(500).json({ success: false, error: error.message || 'Error updating user' });
  }
});

export default router;
