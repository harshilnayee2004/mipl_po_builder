import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import {
  processDailyReminders,
  getSchedulerLogs,
  getLastRunTimestamp,
} from '../services/reminderScheduler';

const router = Router();

// GET /api/reminders/scheduler-logs - Get history of when scheduler ran
router.get('/scheduler-logs', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      lastRunAt: getLastRunTimestamp(),
      totalRunsRecorded: getSchedulerLogs().length,
      logs: getSchedulerLogs(),
    },
  });
});

// POST /api/reminders/trigger-cron - Manually trigger daily reminder processing
router.post('/trigger-cron', async (_req: Request, res: Response, next: NextFunction) => {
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

// GET /api/reminders - List reminders
router.get('/', async (req: Request, res: Response, _next: NextFunction) => {
  try {
    const { status, poId } = req.query;
    const where: any = {};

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
  } catch (_error) {
    res.json({ success: true, data: [], dbConnected: false });
  }
});

// GET /api/reminders/:id - Get single reminder
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    const reminder = await prisma.reminder.findUnique({
      where: { id },
    });
    if (!reminder) {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }
    res.json({ success: true, data: reminder });
  } catch (error) {
    next(error);
  }
});

// POST /api/reminders - Create reminder
router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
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
    } = req.body;

    if (!title || !reminderDate) {
      res.status(400).json({ success: false, error: 'Title and reminderDate are required' });
      return;
    }

    const reminder = await prisma.reminder.create({
      data: {
        poId,
        poNumber,
        title,
        description: description || '',
        reminderDate,
        repeat: repeat || 'None',
        status: status || 'Pending',
        is_read: is_read || false,
        email_to_send,
        phone_no_to_send,
      },
    });

    res.status(201).json({ success: true, data: reminder });
  } catch (error) {
    next(error);
  }
});

// PUT /api/reminders/:id - Update reminder
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    delete updateData.id;

    const reminder = await prisma.reminder.update({
      where: { id },
      data: updateData,
    });

    res.json({ success: true, data: reminder });
  } catch (error: any) {
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }
    next(error);
  }
});

// DELETE /api/reminders/:id - Delete reminder
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    await prisma.reminder.delete({
      where: { id },
    });

    res.json({ success: true, message: 'Reminder deleted successfully' });
  } catch (error: any) {
    if (error.code === 'P2025') {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }
    next(error);
  }
});

export default router;
