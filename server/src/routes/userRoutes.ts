import { Router, Response } from 'express';
import { prisma } from '../config/db';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { requireAdminOrTL, requireAdmin, requirePasswordChanged } from '../middleware/permissionsMiddleware';
import { hashPassword, matchPassword } from '../models/User';
import { passwordRateLimiter } from '../middleware/rateLimitMiddleware';
import { z } from 'zod';
import { recordAudit, getClientIp, userAuditSnapshot } from '../services/auditService';

const router = Router();

// Phase 6A step 3: request-body validation schemas
const userEmailSchema = z
  .string()
  .trim()
  .max(254)
  .refine((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email address');

const projectAssignmentSchema = z.object({
  projectId: z.string().trim().min(1),
  role: z.enum(['TL', 'EDITOR', 'VIEWER']),
});

const userCreateSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(200),
  email: userEmailSchema,
  password: z.string().min(6, 'Password must be at least 6 characters').max(200),
  isAdmin: z.boolean().optional(),
  hasPoAccess: z.boolean().optional(),
  hasImsAccess: z.boolean().optional(),
  adminPassword: z.string().max(200).optional(),
  projectAssignments: z.array(projectAssignmentSchema).optional(),
});

const userUpdateSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  email: userEmailSchema.optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(200).optional(),
  isAdmin: z.boolean().optional(),
  hasPoAccess: z.boolean().optional(),
  hasImsAccess: z.boolean().optional(),
  adminPassword: z.string().max(200).optional(),
  currentPassword: z.string().max(200).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(200),
  newPassword: z.string().min(6, 'New password must be at least 6 characters').max(200),
});

// Apply authentication to all user management routes
router.use(protect);

// @route   GET /api/users
// @desc    List users (Accessible by Admin and TLs)
// @access  Private (Admin or Team Leader)
router.get('/', requirePasswordChanged, requireAdminOrTL, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const isAdmin = req.user!.isAdmin;

    let users;

    if (isAdmin) {
      // Admins see all users
      users = await prisma.user.findMany({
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
    } else {
      // TLs see all users to allow adding existing users to their teams,
      // but their frontend scope view will highlight their managed team(s)
      users = await prisma.user.findMany({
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
    }

    res.json({ success: true, data: users });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error listing users' });
  }
});

// @route   POST /api/users
// @desc    Create a new user
// @access  Private (Admin only)
router.post('/', requirePasswordChanged, requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const parsed = userCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: parsed.error.issues[0]?.message || 'Name, email, and password are required',
      });
      return;
    }
    const { name, email, password, isAdmin, hasPoAccess, hasImsAccess, projectAssignments } = parsed.data;

    const existingUser = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    if (existingUser) {
      res.status(400).json({ success: false, error: 'User with this email already exists' });
      return;
    }

    const isRequesterAdmin = req.user!.isAdmin;
    const isAdminFlag = isRequesterAdmin ? Boolean(isAdmin) : false; // Only Admin can set isAdmin

    // If making user a system administrator, require currently logged in admin's password confirmation
    if (isAdminFlag) {
      const adminPassword = parsed.data.adminPassword;
      if (!adminPassword) {
        res.status(400).json({ success: false, error: 'Admin password confirmation is required to create a system administrator' });
        return;
      }

      const adminUser = await prisma.user.findUnique({
        where: { id: req.user!.id },
      });

      if (!adminUser) {
        res.status(404).json({ success: false, error: 'Current admin account not found' });
        return;
      }

      const isMatch = await matchPassword(adminPassword, adminUser.password);
      if (!isMatch) {
        res.status(401).json({ success: false, error: 'Invalid admin confirmation password' });
        return;
      }
    }

    const hashedPassword = await hashPassword(password);

    // Handle multiple project assignments
    const assignments: Array<{ projectId: string; role: string }> = Array.isArray(projectAssignments) ? projectAssignments : [];

    // Resolve TL constraint: for each assignment with role TL, demote the existing TL
    for (const assignment of assignments) {
      const assignedRole = (['TL', 'EDITOR', 'VIEWER'].includes(String(assignment.role).toUpperCase()))
        ? String(assignment.role).toUpperCase()
        : 'VIEWER';
      assignment.role = assignedRole;

      if (assignedRole === 'TL') {
        const existingTL = await prisma.projectMember.findFirst({
          where: { projectId: assignment.projectId, role: 'TL' },
        });
        if (existingTL) {
          await prisma.projectMember.update({
            where: { id: existingTL.id },
            data: { role: 'EDITOR' },
          });
        }
      }
    }

    const newUser = await prisma.user.create({
      data: {
        name,
        email: email.toLowerCase().trim(),
        password: hashedPassword,
        isAdmin: isAdminFlag,
        hasPoAccess: isRequesterAdmin ? (isAdminFlag ? true : (hasPoAccess !== undefined ? Boolean(hasPoAccess) : false)) : false,
        hasImsAccess: isRequesterAdmin ? (isAdminFlag ? true : (hasImsAccess !== undefined ? Boolean(hasImsAccess) : true)) : true,
        memberships: assignments.length > 0
          ? {
              create: assignments.map((a) => ({
                projectId: a.projectId,
                role: a.role,
              })),
            }
          : undefined,
      },
      select: {
        id: true,
        name: true,
        email: true,
        isAdmin: true,
        hasPoAccess: true,
        hasImsAccess: true,
        createdAt: true,
        memberships: {
          select: {
            projectId: true,
            role: true,
            project: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: newUser.id,
      summary: `Created user ${newUser.email}`,
      after: { ...userAuditSnapshot(newUser), projectAssignments: assignments },
      ip: getClientIp(req),
    });

    res.status(201).json({ success: true, data: newUser });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error creating user' });
  }
});


// @route   POST /api/users/me/password
// @desc    Change own password (requires current password)
// @access  Private (Authenticated user)
router.post('/me/password', passwordRateLimiter, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error:
          parsed.error.issues[0]?.message ||
          'Current password and a new password (minimum 6 characters) are required',
      });
      return;
    }
    const { currentPassword, newPassword } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
    });

    if (!user) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const isMatch = await matchPassword(currentPassword, user.password);
    if (!isMatch) {
      res.status(401).json({ success: false, error: 'Current password is incorrect' });
      return;
    }

    const hashedPassword = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { password: hashedPassword, mustChangePassword: false },
    });

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
      summary: `Password changed for ${user.email}`,
      ip: getClientIp(req),
    });

    res.status(200).json({ success: true, message: 'Password updated successfully' });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error changing password' });
  }
});

// @route   PUT /api/users/:id
// @desc    Update user profile & permissions
// @access  Private (Admin, or User editing own name)
router.put('/:id', requirePasswordChanged, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const isSelf = req.user?.id === id;
    const isAdmin = Boolean(req.user?.isAdmin);

    if (!isSelf && !isAdmin) {
      res.status(403).json({ success: false, error: 'Access denied: Only administrators may update other users' });
      return;
    }

    const targetUser = await prisma.user.findUnique({ where: { id } });
    if (!targetUser) {
      res.status(404).json({ success: false, error: 'User not found' });
      return;
    }

    const parsedUpdate = userUpdateSchema.safeParse(req.body);
    if (!parsedUpdate.success) {
      res.status(400).json({
        success: false,
        error: parsedUpdate.error.issues[0]?.message || 'Invalid user update payload',
      });
      return;
    }
    const { name, email, password, hasPoAccess, hasImsAccess, isAdmin: setAdmin } = parsedUpdate.data;

    // Non-admins cannot modify module or admin flags (even for themselves)
    if (!isAdmin && (hasPoAccess !== undefined || hasImsAccess !== undefined || setAdmin !== undefined)) {
      res.status(403).json({ success: false, error: 'Access denied: Only administrators may modify permission flags' });
      return;
    }

    // Non-admins cannot change email via PUT or bypass currentPassword check for password
    if (!isAdmin && (email !== undefined || password !== undefined)) {
      res.status(403).json({
        success: false,
        error: 'Access denied: Use POST /api/users/me/password to change your password, or contact an administrator to update email',
      });
      return;
    }

    // Nobody except the admin themself may change an admin's email or password
    if (targetUser.isAdmin && !isSelf && (email !== undefined || password !== undefined)) {
      res.status(403).json({
        success: false,
        error: 'Access denied: Only the administrator themself may change their own email or password',
      });
      return;
    }

    // If an admin changes their own password via PUT, require currentPassword or direct to /me/password
    if (isSelf && password !== undefined) {
      const currentPassword = parsedUpdate.data.currentPassword;
      if (!currentPassword) {
        res.status(400).json({
          success: false,
          error: 'Current password is required to change your password (or use POST /api/users/me/password)',
        });
        return;
      }
      const isMatch = await matchPassword(currentPassword, targetUser.password);
      if (!isMatch) {
        res.status(401).json({ success: false, error: 'Current password is incorrect' });
        return;
      }
    }

    const updateData: any = {};

    if (name) updateData.name = name;
    if (isAdmin && email) updateData.email = email.toLowerCase().trim();
    if (isAdmin && password) {
      updateData.password = await hashPassword(password);
      if (isSelf) updateData.mustChangePassword = false;
    }

    // Only Admins can modify permissions / module flags
    if (isAdmin) {
      if (setAdmin !== undefined) {
        const wantsAdmin = Boolean(setAdmin);
        
        // If promoting user to system admin, verify currently logged in admin's password
        if (wantsAdmin && !targetUser.isAdmin) {
          const adminPassword = parsedUpdate.data.adminPassword;
          if (!adminPassword) {
            res.status(400).json({ success: false, error: 'Admin password confirmation is required to grant admin access' });
            return;
          }

          const adminUser = await prisma.user.findUnique({ where: { id: req.user!.id } });
          if (!adminUser) {
            res.status(404).json({ success: false, error: 'Current admin account not found' });
            return;
          }

          const isMatch = await matchPassword(adminPassword, adminUser.password);
          if (!isMatch) {
            res.status(401).json({ success: false, error: 'Invalid admin confirmation password' });
            return;
          }
        }
        
        updateData.isAdmin = wantsAdmin;
      }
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
        memberships: {
          select: {
            projectId: true,
            role: true,
            project: { select: { id: true, name: true, code: true } },
          },
        },
      },
    });

    const beforeSnap = userAuditSnapshot(targetUser);
    const afterSnap = userAuditSnapshot(updatedUser);
    const permissionChanged =
      beforeSnap.isAdmin !== afterSnap.isAdmin ||
      beforeSnap.hasPoAccess !== afterSnap.hasPoAccess ||
      beforeSnap.hasImsAccess !== afterSnap.hasImsAccess;

    await recordAudit(prisma, {
      userId: req.user!.id,
      action: permissionChanged ? 'USER_PERMISSIONS_CHANGED' : 'USER_UPDATED',
      entityType: 'User',
      entityId: updatedUser.id,
      summary: permissionChanged
        ? `Permissions changed for ${updatedUser.email}`
        : `Updated user ${updatedUser.email}`,
      before: beforeSnap,
      after: afterSnap,
      ip: getClientIp(req),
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

