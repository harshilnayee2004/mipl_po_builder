import { Response, NextFunction } from 'express';
import { AuthRequest } from './authMiddleware';
import { prisma } from '../config/db';

/**
 * Block access to application resources until the user changes their initial/temporary password.
 */
export const requirePasswordChanged = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  if (req.user.mustChangePassword) {
    res.status(403).json({
      success: false,
      code: 'PASSWORD_CHANGE_REQUIRED',
      error: 'Password change required before accessing resources',
    });
    return;
  }

  next();
};

/**
 * Require system administrator role
 */
export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  if (!req.user.isAdmin) {
    res.status(403).json({ success: false, error: 'Access denied: System Administrator privileges required' });
    return;
  }

  next();
};

/**
 * Require access to a specific application module ('po' | 'ims')
 */
export const requireModuleAccess = (moduleName: 'po' | 'ims') => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    // System Admins have implicit access to all modules
    if (req.user.isAdmin) {
      next();
      return;
    }

    if (moduleName === 'po' && !req.user.hasPoAccess) {
      res.status(403).json({ success: false, error: 'Access denied: No access to PO Builder module' });
      return;
    }

    if (moduleName === 'ims' && !req.user.hasImsAccess) {
      res.status(403).json({ success: false, error: 'Access denied: No access to Inventory Management module' });
      return;
    }

    next();
  };
};

/**
 * Check if the user has required project-level permission ('VIEWER' | 'EDITOR')
 * Expects projectId in req.params.projectId, req.params.id, req.body.projectId, or req.query.projectId.
 * Never falls through to general IMS access when no project membership exists.
 */
export const requireProjectPermission = (requiredRole: 'VIEWER' | 'EDITOR' = 'VIEWER') => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required' });
      return;
    }

    // System Admin bypass
    if (req.user.isAdmin) {
      next();
      return;
    }

    const projectId = req.params.projectId || req.params.id || req.body?.projectId || req.query?.projectId;

    if (!projectId) {
      res.status(403).json({ success: false, error: 'Access denied: Project membership required' });
      return;
    }

    try {
      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId: String(projectId),
            userId: req.user.id,
          },
        },
      });

      if (!membership) {
        res.status(403).json({ success: false, error: 'Access denied: You are not assigned to this project' });
        return;
      }

      // 'TL' and 'EDITOR' roles both satisfy 'EDITOR' requirement. 'VIEWER' does not.
      if (requiredRole === 'EDITOR' && membership.role !== 'EDITOR' && membership.role !== 'TL') {
        res.status(403).json({ success: false, error: 'Access denied: Editor or Team Leader permission required for this project' });
        return;
      }

      next();
    } catch (error) {
      res.status(500).json({ success: false, error: 'Error checking project authorization' });
    }
  };
};

/**
 * Require system admin role OR Team Leader role in at least one project
 */
export const requireAdminOrTL = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  if (req.user.isAdmin) {
    next();
    return;
  }

  try {
    const tlMembership = await prisma.projectMember.findFirst({
      where: {
        userId: req.user.id,
        role: 'TL',
      },
    });

    if (!tlMembership) {
      res.status(403).json({ success: false, error: 'Access denied: Administrator or Team Leader role required' });
      return;
    }

    next();
  } catch (error) {
    res.status(500).json({ success: false, error: 'Error checking authorization' });
  }
};

/**
 * Require system admin role OR Team Leader role for a specific project
 */
export const requireProjectTLOrAdmin = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  if (!req.user) {
    res.status(401).json({ success: false, error: 'Authentication required' });
    return;
  }

  if (req.user.isAdmin) {
    next();
    return;
  }

  const projectId = req.params.projectId || req.params.id || req.body.projectId || req.query.projectId;
  if (!projectId) {
    res.status(400).json({ success: false, error: 'Project ID is required' });
    return;
  }

  try {
    const membership = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: String(projectId),
          userId: req.user.id,
        },
      },
    });

    if (!membership || membership.role !== 'TL') {
      res.status(403).json({ success: false, error: 'Access denied: Team Leader permission required for this project' });
      return;
    }

    next();
  } catch (error) {
    res.status(500).json({ success: false, error: 'Error checking project Team Leader authorization' });
  }
};

