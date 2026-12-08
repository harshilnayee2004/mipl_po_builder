import { Router, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { AuthRequest } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/permissionsMiddleware';
import {
  processDailyReminders,
  getSchedulerLogs,
  getLastRunTimestamp,
} from '../services/reminderScheduler';

const router = Router();

const ALLOWED_REPEAT = new Set(['None', 'Daily', 'Weekly', 'Monthly']);
const ALLOWED_STATUS = new Set(['Pending', 'Completed', 'Overdue']);

function buildReminderCreateData(body: any, userId: string) {
  const {
    poId,
    poNumber,
    title,
    description,
    reminderDate,
    repeat,
    status,
    is_read,
    email_to_send,
    phone_no_to_send,
  } = body || {};

  return {
    poId: poId !== undefined && poId !== null ? String(poId) : null,
    poNumber: poNumber !== undefined && poNumber !== null ? String(poNumber) : null,
    title: String(title).trim(),
    description: description !== undefined && description !== null ? String(description) : '',
    reminderDate: String(reminderDate).trim(),
    repeat: typeof repeat === 'string' && ALLOWED_REPEAT.has(repeat) ? repeat : 'None',
    status: typeof status === 'string' && ALLOWED_STATUS.has(status) ? status : 'Pending',
    is_read: typeof is_read === 'boolean' ? is_read : false,
    email_to_send: email_to_send !== undefined && email_to_send !== null ? String(email_to_send) : null,
    phone_no_to_send: phone_no_to_send !== undefined && phone_no_to_send !== null ? String(phone_no_to_send) : null,
    createdById: userId,
  };
}

function buildReminderUpdateData(body: any) {
  const data: Record<string, unknown> = {};
  if (!body || typeof body !== 'object') return data;

  if (body.poId !== undefined) data.poId = body.poId !== null ? String(body.poId) : null;
  if (body.poNumber !== undefined) data.poNumber = body.poNumber !== null ? String(body.poNumber) : null;
  if (typeof body.title === 'string' && body.title.trim()) data.title = body.title.trim();
  if (body.description !== undefined) data.description = body.description !== null ? String(body.description) : '';
  if (typeof body.reminderDate === 'string' && body.reminderDate.trim()) data.reminderDate = body.reminderDate.trim();
  if (typeof body.repeat === 'string' && ALLOWED_REPEAT.has(body.repeat)) data.repeat = body.repeat;
  if (typeof body.status === 'string' && ALLOWED_STATUS.has(body.status)) data.status = body.status;
  if (typeof body.is_read === 'boolean') data.is_read = body.is_read;
  if (body.email_to_send !== undefined) {
    data.email_to_send = body.email_to_send !== null ? String(body.email_to_send) : null;
  }
  if (body.phone_no_to_send !== undefined) {
    data.phone_no_to_send = body.phone_no_to_send !== null ? String(body.phone_no_to_send) : null;
  }

  return data;
}

// GET /api/reminders/scheduler-logs - Admin only
router.get('/scheduler-logs', requireAdmin, (_req: AuthRequest, res: Response) => {
  res.json({
    success: true,
    data: {
      lastRunAt: getLastRunTimestamp(),
      totalRunsRecorded: getSchedulerLogs().length,
      logs: getSchedulerLogs(),
    },
  });
});

// POST /api/reminders/trigger-cron - Admin only
router.post('/trigger-cron', requireAdmin, async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const summary = await processDailyReminders();
    res.json({
      success: true,
      message: `Reminder scheduler ran at ${summary.runAt}. Processed ${summary.processedCount} reminder(s).`,
      data: summary,
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/reminders - List reminders (Admin sees all; non-admin sees own)
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, poId } = req.query;
    const where: any = {};

    if (!req.user!.isAdmin) {
      where.createdById = req.user!.id;
    }
    if (status && typeof status === 'string') {
      where.status = status;
    }
    if (poId && typeof poId === 'string') {
      where.poId = poId;
    }

    const reminders = await prisma.reminder.findMany({
      where,
      orderBy: { reminderDate: 'asc' },
    });
    res.json({ success: true, data: reminders });
  } catch (error) {
    next(error);
  }
});

// GET /api/reminders/:id - Get single reminder (owner or admin)
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const reminder = await prisma.reminder.findUnique({
      where: { id },
    });
    if (!reminder) {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }
    if (!req.user!.isAdmin && reminder.createdById !== req.user!.id) {
      res.status(403).json({ success: false, error: 'Access denied: You can only view your own reminders' });
      return;
    }
    res.json({ success: true, data: reminder });
  } catch (error) {
    next(error);
  }
});

// POST /api/reminders - Create reminder (whitelisted fields, forced createdById)
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { title, reminderDate } = req.body || {};

    if (!title || typeof title !== 'string' || !title.trim() || !reminderDate || typeof reminderDate !== 'string' || !reminderDate.trim()) {
      res.status(400).json({ success: false, error: 'Title and reminderDate are required' });
      return;
    }

    const data = buildReminderCreateData(req.body, req.user!.id);
    const reminder = await prisma.reminder.create({ data });

    res.status(201).json({ success: true, data: reminder });
  } catch (error) {
    next(error);
  }
});

// PUT /api/reminders/:id - Update reminder (owner or admin, whitelisted fields only)
router.put('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const existing = await prisma.reminder.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }

    if (!req.user!.isAdmin && existing.createdById !== req.user!.id) {
      res.status(403).json({ success: false, error: 'Access denied: You can only edit your own reminders' });
      return;
    }

    const updateData = buildReminderUpdateData(req.body);
    const reminder = await prisma.reminder.update({
      where: { id },
      data: updateData,
    });

    res.json({ success: true, data: reminder });
  } catch (error) {
    next(error);
  }
});

// DELETE /api/reminders/:id - Delete reminder (owner or admin)
router.delete('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const existing = await prisma.reminder.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }

    if (!req.user!.isAdmin && existing.createdById !== req.user!.id) {
      res.status(403).json({ success: false, error: 'Access denied: You can only delete your own reminders' });
      return;
    }

    await prisma.reminder.delete({
      where: { id },
    });

    res.json({ success: true, message: 'Reminder deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
