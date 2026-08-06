import { Router, Request, Response, NextFunction } from 'express';
import {
  verifyEmailConnection,
  sendEmail,
  sendTestEmail,
  isEmailConfigured,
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

// POST /api/email/send - Send a custom email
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

    const info = await sendEmail({ to, subject, text, html });
    res.json({
      success: true,
      message: 'Email sent successfully',
      data: {
        messageId: info.messageId,
        accepted: info.accepted,
        rejected: info.rejected,
      },
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/email/test - Send test email
router.post('/test', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { to } = req.body;
    const recipient = to || process.env.EMAIL_USER;

    if (!recipient || recipient === 'your_google_email@gmail.com') {
      res.status(400).json({
        success: false,
        error: 'Please provide a valid recipient email address in request body {"to": "user@example.com"}',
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

    const info = await sendTestEmail(recipient);
    res.json({
      success: true,
      message: `Test email sent successfully to ${recipient}`,
      data: {
        messageId: info.messageId,
        accepted: info.accepted,
      },
    });
  } catch (error) {
    next(error);
  }
});

export default router;
