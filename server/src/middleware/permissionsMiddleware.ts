import { Response, NextFunction } from 'express';
import { AuthRequest } from './authMiddleware';
import { prisma } from '../config/db';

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

    const projectId = req.params.projectId || req.body.projectId || req.query.projectId;

    // General Items (no project associated) require basic IMS access
    if (!projectId) {
      if (!req.user.hasImsAccess) {
        res.status(403).json({ success: false, error: 'Access denied: Inventory Management access required' });
        return;
      }
      next();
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

      if (requiredRole === 'EDITOR' && membership.role !== 'EDITOR') {
        res.status(403).json({ success: false, error: 'Access denied: Editor permission required for this project' });
        return;
      }

      next();
    } catch (error) {
      res.status(500).json({ success: false, error: 'Error checking project authorization' });
    }
  };
};
