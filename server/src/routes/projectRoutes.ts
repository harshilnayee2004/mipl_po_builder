import { Router, Response } from 'express';
import { prisma } from '../config/db';
import { protect, AuthRequest } from '../middleware/authMiddleware';
import { requireModuleAccess, requireProjectPermission, requireProjectTLOrAdmin } from '../middleware/permissionsMiddleware';

const router = Router();


router.use(protect);
router.use(requireModuleAccess('ims'));

// @route   GET /api/projects
// @desc    List projects accessible by the authenticated user
// @access  Private (IMS users)
router.get('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const isAdmin = req.user!.isAdmin;

    let projects;
    if (isAdmin) {
      projects = await prisma.project.findMany({
        include: {
          members: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
          _count: {
            select: { items: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    } else {
      projects = await prisma.project.findMany({
        where: {
          members: {
            some: {
              userId: userId,
            },
          },
        },
        include: {
          members: {
            include: {
              user: {
                select: { id: true, name: true, email: true },
              },
            },
          },
          _count: {
            select: { items: true },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    }

    res.json({ success: true, data: projects });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error listing projects' });
  }
});

// @route   POST /api/projects
// @desc    Create a new project
// @access  Private (IMS Users)
router.post('/', async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, code, description } = req.body;

    if (!name || !code) {
      res.status(400).json({ success: false, error: 'Project name and project code are required' });
      return;
    }

    const cleanCode = code.toUpperCase().trim();
    const existing = await prisma.project.findUnique({
      where: { code: cleanCode },
    });

    if (existing) {
      res.status(400).json({ success: false, error: `Project code '${cleanCode}' already exists` });
      return;
    }

    const project = await prisma.project.create({
      data: {
        name: name.trim(),
        code: cleanCode,
        description: description || '',
        createdBy: req.user!.id,
        members: {
          create: {
            userId: req.user!.id,
            role: 'EDITOR',
          },
        },
      },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    res.status(201).json({ success: true, data: project });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error creating project' });
  }
});

// @route   GET /api/projects/:id
// @desc    Get project details with item count and member list
// @access  Private (Project Viewer/Editor or Admin)
router.get('/:id', requireProjectPermission('VIEWER'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const project = await prisma.project.findUnique({
      where: { id },
      include: {
        members: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
        },
        items: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    res.json({ success: true, data: project });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error fetching project' });
  }
});

// @route   PUT /api/projects/:id
// @desc    Update project info
// @access  Private (Project Editor or Admin)
router.put('/:id', requireProjectPermission('EDITOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, code, description } = req.body;

    const updateData: any = {};
    if (name) updateData.name = name.trim();
    if (code) updateData.code = code.toUpperCase().trim();
    if (description !== undefined) updateData.description = description;

    const project = await prisma.project.update({
      where: { id },
      data: updateData,
    });

    res.json({ success: true, data: project });
  } catch (error: any) {
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }
    res.status(500).json({ success: false, error: error.message || 'Error updating project' });
  }
});

// @route   DELETE /api/projects/:id
// @desc    Delete project
// @access  Private (Project Editor or Admin)
router.delete('/:id', requireProjectPermission('EDITOR'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.project.delete({ where: { id } });
    res.json({ success: true, message: 'Project deleted successfully' });
  } catch (error: any) {
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }
    res.status(500).json({ success: false, error: error.message || 'Error deleting project' });
  }
});

// @route   POST /api/projects/:id/members
// @desc    Add or update a project member role ('TL' | 'EDITOR' | 'VIEWER')
// @access  Private (Project TL or Admin)
router.post('/:id/members', requireProjectTLOrAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id: projectId } = req.params;
    const { userId, role } = req.body;

    if (!userId || !role) {
      res.status(400).json({ success: false, error: 'userId and role are required' });
      return;
    }

    const rawRole = String(role).toUpperCase().trim();
    let memberRole: 'TL' | 'EDITOR' | 'VIEWER' = 'VIEWER';
    if (rawRole === 'TL' || rawRole === 'TEAM_LEADER') {
      memberRole = 'TL';
    } else if (rawRole === 'EDITOR') {
      memberRole = 'EDITOR';
    } else {
      memberRole = 'VIEWER';
    }

    // Constraint: There can be ONLY ONE TL per project.
    // If setting role to TL, check if another member is already TL for this project and demote them to EDITOR.
    if (memberRole === 'TL') {
      const existingTL = await prisma.projectMember.findFirst({
        where: {
          projectId,
          role: 'TL',
          userId: { not: userId },
        },
      });

      if (existingTL) {
        // Demote existing TL to EDITOR
        await prisma.projectMember.update({
          where: { id: existingTL.id },
          data: { role: 'EDITOR' },
        });
      }
    }

    const member = await prisma.projectMember.upsert({
      where: {
        projectId_userId: { projectId, userId },
      },
      update: { role: memberRole },
      create: {
        projectId,
        userId,
        role: memberRole,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    res.status(200).json({ success: true, data: member });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message || 'Error updating project member' });
  }
});

// @route   DELETE /api/projects/:id/members/:userId
// @desc    Remove user from project
// @access  Private (Project TL or Admin)
router.delete('/:id/members/:userId', requireProjectTLOrAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id: projectId, userId } = req.params;

    await prisma.projectMember.delete({
      where: {
        projectId_userId: { projectId, userId },
      },
    });

    res.json({ success: true, message: 'Member removed from project successfully' });
  } catch (error: any) {
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Project membership not found' });
      return;
    }
    res.status(500).json({ success: false, error: error.message || 'Error removing project member' });
  }
});

export default router;

