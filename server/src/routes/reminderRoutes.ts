import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Reminder from '../models/Reminder';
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
    const filter: Record<string, unknown> = {};

    if (status) {
      filter.status = status;
    }
    if (poId) {
      filter.poId = poId;
    }

    const reminders = await Reminder.find(filter).sort({ reminderDate: 1, reminderTime: 1 });
    res.json({ success: true, data: reminders });
  } catch (_error) {
    res.json({ success: true, data: [], dbConnected: false });
  }
});

// GET /api/reminders/:id - Get single reminder
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(404).json({ success: false, error: 'Invalid Reminder ID' });
      return;
    }

    const reminder = await Reminder.findById(id);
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
    const bodyData = { ...req.body };
    if (bodyData.id && !mongoose.Types.ObjectId.isValid(bodyData.id)) {
      delete bodyData.id;
    }

    const reminder = new Reminder(bodyData);
    await reminder.save();
    res.status(201).json({ success: true, data: reminder });
  } catch (error) {
    next(error);
  }
});

// PUT /api/reminders/:id - Update reminder
router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(404).json({ success: false, error: 'Invalid Reminder ID' });
      return;
    }

    const reminder = await Reminder.findByIdAndUpdate(id, req.body, {
      new: true,
      runValidators: true,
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

// DELETE /api/reminders/:id - Delete reminder
router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(404).json({ success: false, error: 'Invalid Reminder ID' });
      return;
    }

    const reminder = await Reminder.findByIdAndDelete(id);
    if (!reminder) {
      res.status(404).json({ success: false, error: 'Reminder not found' });
      return;
    }
    res.json({ success: true, message: 'Reminder deleted successfully' });
  } catch (error) {
    next(error);
  }
});

export default router;
