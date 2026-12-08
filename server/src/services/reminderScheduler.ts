import cron from 'node-cron';
import { prisma, isDbConnected } from '../config/db';
import { sendEmailOptimized, isEmailConfigured, parseRecipientEmails } from './emailService';
import { renderReminderEmailText } from '../utils/emailTemplates';
import { sendDailyLowStockDigest } from './lowStockService';

export interface SchedulerExecutionLog {
  id: string;
  timestamp: string;
  isoTimestamp: string;
  processedCount: number;
  successCount: number;
  failedCount: number;
  details: Array<{ reminderId: string; title: string; status: 'sent' | 'failed' | 'skipped'; error?: string }>;
}

let lastRunTimestamp: string | null = null;
// Phase 4 fix E: the last low-stock digest IST date is no longer kept in
// memory here; sendDailyLowStockDigest persists/checks it in the database
// (low_stock_email_states) so restarts do not resend the digest.
const executionLogs: SchedulerExecutionLog[] = [];

/**
  * Calculate next date string (YYYY-MM-DD) based on repeat frequency
  */
const calculateNextReminderDate = (currentDateStr: string, repeat: string): string => {
  const date = new Date(currentDateStr);
  if (isNaN(date.getTime())) return currentDateStr;

  if (repeat === 'Daily') {
    date.setDate(date.getDate() + 1);
  } else if (repeat === 'Weekly') {
    date.setDate(date.getDate() + 7);
  } else if (repeat === 'Monthly') {
    date.setMonth(date.getMonth() + 1);
  }

  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

/**
  * Helper to get local date string YYYY-MM-DD
  */
const getLocalYYYYMMDD = (d: Date = new Date()): string => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
  * Get timestamp of when the scheduler last ran
  */
export const getLastRunTimestamp = (): string | null => lastRunTimestamp;

/**
  * Get recent execution logs of the scheduler
  */
export const getSchedulerLogs = (): SchedulerExecutionLog[] => executionLogs;

/**
  * Process and send pending reminders for today/due dates
  */
export const processDailyReminders = async (): Promise<{
  runAt: string;
  isoTimestamp: string;
  processedCount: number;
  successCount: number;
  failedCount: number;
  details: Array<{ reminderId: string; title: string; status: 'sent' | 'failed' | 'skipped'; error?: string }>;
}> => {
  const runDate = new Date();
  const isoTimestamp = runDate.toISOString();
  const formattedRunTime = runDate.toLocaleString();
  const todayStr = getLocalYYYYMMDD(runDate);

  lastRunTimestamp = formattedRunTime;

  console.log(`\n===============================================================`);
  console.log(`[Scheduler] ⏰ Scheduler was ran at ${formattedRunTime} (${isoTimestamp})`);
  console.log(`[Scheduler] Checking pending reminders for date: ${todayStr}`);
  console.log(`===============================================================\n`);

  const details: Array<{ reminderId: string; title: string; status: 'sent' | 'failed' | 'skipped'; error?: string }> = [];

  if (!isDbConnected) {
    console.warn(`[Scheduler] ⚠️ Skipping reminder processing: Database is offline or not connected.`);
    return {
      runAt: formattedRunTime,
      isoTimestamp,
      processedCount: 0,
      successCount: 0,
      failedCount: 0,
      details: [],
    };
  }

  try {
    const pendingReminders = await prisma.reminder.findMany({
      where: {
        status: 'Pending',
        reminderDate: { lte: todayStr },
      },
    });

    let successCount = 0;
    let failedCount = 0;

    if (pendingReminders.length === 0) {
      console.log(`[Scheduler] [${formattedRunTime}] No pending reminders due today (${todayStr}).`);
    } else {
      console.log(`[Scheduler] [${formattedRunTime}] Found ${pendingReminders.length} pending reminder(s) due.`);

      for (const reminder of pendingReminders) {
        const recipients = parseRecipientEmails(reminder.email_to_send || undefined);

        if (recipients.length === 0) {
          console.warn(`[Scheduler] Skipping reminder "${reminder.title}" (${reminder.id}): No valid email recipient configured.`);
          details.push({
            reminderId: reminder.id,
            title: reminder.title,
            status: 'skipped',
            error: 'No valid recipient email address found or email service not configured',
          });
          continue;
        }

        const emailBody = renderReminderEmailText({
          title: reminder.title,
          description: reminder.description,
          reminderDate: reminder.reminderDate,
          poNumber: reminder.poNumber || undefined,
          status: reminder.status,
          repeat: reminder.repeat,
        });

        try {
          if (isEmailConfigured()) {
            const sendResult = await sendEmailOptimized({
              to: recipients,
              subject: `[PO Reminder] ${reminder.title} ${reminder.poNumber ? `(${reminder.poNumber})` : ''}`,
              text: emailBody,
            });
            console.log(`[Scheduler] Email sent successfully for reminder "${reminder.title}" to ${recipients.length} recipient(s): ${recipients.join(', ')}`);
            if (sendResult.failedCount > 0) {
              console.warn(`[Scheduler] Partial warning: ${sendResult.failedCount} recipient(s) failed out of ${sendResult.total}`);
            }
          } else {
            console.log(`[Scheduler] Email service not configured in .env. Logging reminder alert for "${reminder.title}".`);
          }

          // Update reminder state in Prisma
          if (reminder.repeat && reminder.repeat !== 'None') {
            const nextDate = calculateNextReminderDate(reminder.reminderDate, reminder.repeat);
            await prisma.reminder.update({
              where: { id: reminder.id },
              data: {
                is_read: true,
                reminderDate: nextDate,
              },
            });
            console.log(`[Scheduler] Recurring reminder (${reminder.repeat}) updated to next date: ${nextDate}`);
          } else {
            await prisma.reminder.update({
              where: { id: reminder.id },
              data: {
                is_read: true,
                status: 'Completed',
              },
            });
            console.log(`[Scheduler] Reminder marked as Completed.`);
          }

          successCount++;
          details.push({
            reminderId: reminder.id,
            title: reminder.title,
            status: 'sent',
          });
        } catch (err: any) {
          failedCount++;
          console.error(`[Scheduler] Failed to send email for reminder "${reminder.title}":`, err.message || err);
          details.push({
            reminderId: reminder.id,
            title: reminder.title,
            status: 'failed',
            error: err.message || String(err),
          });
        }
      }
    }

    const logEntry: SchedulerExecutionLog = {
      id: `log-${Date.now()}`,
      timestamp: formattedRunTime,
      isoTimestamp,
      processedCount: pendingReminders.length,
      successCount,
      failedCount,
      details,
    };

    executionLogs.unshift(logEntry);
    if (executionLogs.length > 50) {
      executionLogs.pop();
    }

    console.log(`[Scheduler] ✅ Finished scheduler run executed at ${formattedRunTime}. Processed: ${pendingReminders.length}, Sent: ${successCount}, Failed: ${failedCount}.\n`);

    return {
      runAt: formattedRunTime,
      isoTimestamp,
      processedCount: pendingReminders.length,
      successCount,
      failedCount,
      details,
    };
  } catch (error: any) {
    console.error(`[Scheduler] ❌ Error during scheduler run executed at ${formattedRunTime}:`, error);
    throw error;
  }
};

/**
  * Process daily low-stock email digest to Admins and TLs (at most once per IST day unless forced;
 * the last-sent IST date is persisted in the DB by sendDailyLowStockDigest — Phase 4 fix E)
  */
export const processDailyLowStockAlerts = async (force = false) => {
  // Phase 4 fix E: once-per-IST-day dedup is persisted in the database by
  // sendDailyLowStockDigest; no in-memory date is kept here any more.
  const summary = await sendDailyLowStockDigest({ force });
  console.log(
    `[Scheduler] Low-stock digest (${summary.date}): items=${summary.lowStockItemCount}, recipients=${summary.recipientCount}, sent=${summary.sentCount}${summary.skippedReason ? ` (${summary.skippedReason})` : ''}`
  );
  return summary;
};

/**
  * Initialize Node-Cron task
  */
export const initReminderScheduler = () => {
  const cronExpressionRaw = process.env.REMINDER_CRON_SCHEDULE || '0 * * * *';
  const cronExpression = cronExpressionRaw.replace(/^"|"$/g, ''); // Strip quotes if any

  if (!cron.validate(cronExpression)) {
    console.error(`[Scheduler] Invalid cron expression: "${cronExpression}"`);
    return;
  }

  cron.schedule(cronExpression, async () => {
    const triggerTime = new Date();
    console.log(`\n⏰ [Cron Trigger] Reminder scheduler triggered by cron pattern ("${cronExpression}") at ${triggerTime.toLocaleString()} (${triggerTime.toISOString()})`);
    try {
      await processDailyReminders();
    } catch (err) {
      console.error(`[Scheduler] Cron execution failed at ${triggerTime.toLocaleString()}:`, err);
    }
    try {
      await processDailyLowStockAlerts(false);
    } catch (err) {
      console.error(`[Scheduler] Low-stock digest execution failed at ${triggerTime.toLocaleString()}:`, err);
    }
  });

  console.log(`[Scheduler] Daily Reminder & Low-Stock Scheduler initialized with cron pattern: "${cronExpression}".`);

  // Always run cron job for the first time within 1 minute of startup
  setTimeout(async () => {
    console.log(`\n🚀 [Initial Startup Run] Triggering reminder & low-stock checks on startup (within 1 min)...`);
    try {
      await processDailyReminders();
    } catch (err) {
      console.error(`[Scheduler] Initial startup cron execution failed:`, err);
    }
    try {
      await processDailyLowStockAlerts(false);
    } catch (err) {
      console.error(`[Scheduler] Initial startup low-stock check failed:`, err);
    }
  }, 5000);
};
