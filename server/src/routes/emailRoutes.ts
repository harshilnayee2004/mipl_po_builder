import { Router, Request, Response, NextFunction } from 'express';
import {
  verifyEmailConnection,
  sendEmailOptimized,
  sendTestEmail,
  isEmailConfigured,
  parseRecipientEmails,
} from '../services/emailService';

const router = Router();

// GET /api/email/verify - Verify SMTP configuration & connection
router.get('/verify', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await verifyEmailConnection();
    res.json({
      success: result.verified,
      data: result,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/email/send - Send a custom email (supports comma-separated recipients & rate limiting)
router.post('/send', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { to, subject, text, html } = req.body;

    if (!to || !subject || (!text && !html)) {
      res.status(400).json({
        success: false,
        error: 'Missing required fields: to, subject, and text/html are required.',
      });
      return;
    }

    if (!isEmailConfigured()) {
      res.status(400).json({
        success: false,
        error:
          'Email service is not configured. Please set EMAIL_USER and EMAIL_PASS in your server .env file.',
      });
      return;
    }

    const multiResult = await sendEmailOptimized({ to, subject, text, html });
    res.json({
      success: multiResult.successCount > 0,
      message: `Email process completed. Sent: ${multiResult.successCount}, Failed: ${multiResult.failedCount}`,
      data: multiResult,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/email/test - Send test email (supports comma-separated recipients & rate limiting)
router.post('/test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { to } = req.body;
    const recipients = parseRecipientEmails(to);

    if (recipients.length === 0) {
      res.status(400).json({
        success: false,
        error: 'Please provide valid recipient email address(es) in request body {"to": "user1@example.com, user2@example.com"} or configure RECEIVER_EMAIL in .env',
      });
      return;
    }

    if (!isEmailConfigured()) {
      res.status(400).json({
        success: false,
        error:
          'Email service is not configured. Please set EMAIL_USER and EMAIL_PASS in your server .env file.',
      });
      return;
    }

    const multiResult = await sendTestEmail(to);
    res.json({
      success: true,
      message: `Test email process completed for ${recipients.length} recipient(s). Sent: ${multiResult.successCount}, Failed: ${multiResult.failedCount}`,
      data: multiResult,
    });
  } catch (error) {
    next(error);
  }
});

export default router;

