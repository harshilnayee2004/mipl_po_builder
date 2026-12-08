import { Router, Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/authMiddleware';
import { requireAdmin } from '../middleware/permissionsMiddleware';
import { emailRateLimiter } from '../middleware/rateLimitMiddleware';
import {
  verifyEmailConnection,
  sendTestEmail,
  isEmailConfigured,
  parseRecipientEmails,
} from '../services/emailService';

const router = Router();

// Phase 6A step 2: rate-limit all email endpoints per IP
router.use(emailRateLimiter);

// GET /api/email/verify - Admin only: Verify SMTP configuration & connection
router.get('/verify', requireAdmin, async (_req: AuthRequest, res: Response, next: NextFunction) => {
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

// POST /api/email/send - Locked: arbitrary email relay is disabled
router.post('/send', (_req: AuthRequest, res: Response) => {
  res.status(403).json({
    success: false,
    error: 'Custom arbitrary email sending is disabled. Server sends only templated emails to server-configured recipients.',
  });
});

// POST /api/email/test - Admin only: Send templated test email to server-configured recipients
router.post('/test', requireAdmin, async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const recipients = parseRecipientEmails();

    if (recipients.length === 0) {
      res.status(400).json({
        success: false,
        error: 'No server recipient configured. Please configure RECEIVER_EMAIL or EMAIL_USER in server .env.',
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

    const multiResult = await sendTestEmail();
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
