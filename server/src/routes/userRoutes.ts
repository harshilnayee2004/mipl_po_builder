import { Router, Response } from 'express';
import { prisma } from '../config/db';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { requireAdminOrTL, requireAdmin } from '../middleware/permissionsMiddleware';
import { hashPassword, matchPassword } from '../models/User';

const router = Router();

// Apply authentication to all user management routes
router.use(protect);

// @route   GET /api/users
// @desc    List users (Accessible by Admin and TLs)
// @access  Private (Admin or Team Leader)
router.get('/', requireAdminOrTL, async (req: AuthRequest, res: Response): Promise<void> => {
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
router.post('/', requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, email, password, isAdmin, hasPoAccess, hasImsAccess, projectAssignments } = req.body;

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

    const isRequesterAdmin = req.user!.isAdmin;
    const isAdminFlag = isRequesterAdmin ? Boolean(isAdmin) : false; // Only Admin can set isAdmin

    // If making user a system administrator, require currently logged in admin's password confirmation
    if (isAdminFlag) {
      const { adminPassword } = req.body;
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

    res.status(201).json({ success: true, data: newUser });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error creating user' });
  }
});


// @route   PUT /api/users/:id
// @desc    Update user profile & permissions
// @access  Private (Admin, TL, or User editing self)
router.put('/:id', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const isSelf = req.user?.id === id;
    const isAdmin = req.user?.isAdmin;

    // Check if requester is a TL for any project containing the user
    let isTLForUser = false;
    if (!isAdmin && !isSelf) {
      const userProjects = await prisma.projectMember.findMany({
        where: { userId: id },
        select: { projectId: true },
      });
      const projectIds = userProjects.map((p) => p.projectId);

      if (projectIds.length > 0) {
        const tlMembership = await prisma.projectMember.findFirst({
          where: {
            userId: req.user!.id,
            projectId: { in: projectIds },
            role: 'TL',
          },
        });
        if (tlMembership) {
          isTLForUser = true;
        }
      }
    }

    if (!isSelf && !isAdmin && !isTLForUser) {
      res.status(403).json({ success: false, error: 'Access denied: Admin or Team Leader privileges required to update this user' });
      return;
    }

    const { name, email, password, hasPoAccess, hasImsAccess, isAdmin: setAdmin } = req.body;
    const updateData: any = {};

    if (name) updateData.name = name;
    if (email) updateData.email = email.toLowerCase().trim();
    if (password) updateData.password = await hashPassword(password);

    // Only Admins can modify permissions / module flags
    if (isAdmin) {
      if (setAdmin !== undefined) {
        const wantsAdmin = Boolean(setAdmin);
        
        // If promoting user to system admin, verify currently logged in admin's password
        if (wantsAdmin) {
          const targetUser = await prisma.user.findUnique({ where: { id } });
          if (targetUser && !targetUser.isAdmin) {
            const { adminPassword } = req.body;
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

