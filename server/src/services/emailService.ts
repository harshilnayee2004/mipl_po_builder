import nodemailer from 'nodemailer';
import { renderTestEmailText } from '../utils/emailTemplates';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: nodemailer.SendMailOptions['attachments'];
}

export interface MultiRecipientSendResult {
  total: number;
  successCount: number;
  failedCount: number;
  results: Array<{
    recipient: string;
    status: 'sent' | 'failed';
    messageId?: string;
    error?: string;
    waitedMs?: number;
  }>;
}

const PLACEHOLDER_EMAILS = new Set([
  'your_google_email@gmail.com',
  'recipient_email@gmail.com',
  'recipient1@gmail.com',
  'recipient2@gmail.com',
]);

/**
 * Parse and sanitize a comma-separated string or array of emails.
 * Falls back to RECEIVER_EMAIL or EMAIL_USER from .env if empty/unprovided.
 */
export const parseRecipientEmails = (input?: string | string[]): string[] => {
  let rawList: string[] = [];

  if (Array.isArray(input)) {
    rawList = input.flatMap((item) => (typeof item === 'string' ? item.split(',') : []));
  } else if (typeof input === 'string' && input.trim().length > 0) {
    rawList = input.split(',');
  }

  // If no input specified, fall back to RECEIVER_EMAIL or EMAIL_USER
  if (rawList.length === 0) {
    const envReceiver = process.env.RECEIVER_EMAIL || process.env.EMAIL_USER || '';
    rawList = envReceiver.split(',');
  }

  const cleaned = rawList
    .map((e) => e.trim().replace(/^["']|["']$/g, ''))
    .filter((e) => {
      if (!e || !e.includes('@')) return false;
      if (PLACEHOLDER_EMAILS.has(e.toLowerCase())) return false;
      return true;
    });

  // Return unique email addresses
  return Array.from(new Set(cleaned));
};

/**
 * Sliding window rate limiter for email dispatches.
 * Default max rate: 5 dispatches / 60 seconds (configurable via EMAIL_RATE_LIMIT_PER_MINUTE)
 */
export class RateLimiter {
  private timestamps: number[] = [];
  private windowMs = 60000; // 1 minute

  public getRateLimitPerMinute(): number {
    const parsed = parseInt(process.env.EMAIL_RATE_LIMIT_PER_MINUTE || '5', 10);
    return isNaN(parsed) || parsed <= 0 ? 5 : parsed;
  }

  public getActiveWindowCount(): number {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((ts) => now - ts < this.windowMs);
    return this.timestamps.length;
  }

  public async acquireSlot(): Promise<number> {
    const limit = this.getRateLimitPerMinute();
    let totalWaited = 0;

    while (true) {
      const now = Date.now();
      this.timestamps = this.timestamps.filter((ts) => now - ts < this.windowMs);

      if (this.timestamps.length < limit) {
        this.timestamps.push(now);
        return totalWaited;
      }

      // We have hit the rate limit. Calculate delay until oldest timestamp expires.
      const oldestTimestamp = this.timestamps[0];
      const waitMs = Math.max(100, oldestTimestamp + this.windowMs - now + 50);

      console.log(
        `[RateLimiter] Rate limit (${limit}/min) reached (${this.timestamps.length} sent in last 60s). Waiting ${Math.round(waitMs / 1000)}s before sending next email...`
      );

      await new Promise((resolve) => setTimeout(resolve, waitMs));
      totalWaited += waitMs;
    }
  }

  public reset() {
    this.timestamps = [];
  }
}

export const emailRateLimiter = new RateLimiter();

/**
  * Check if email service is configured with non-placeholder credentials
  */
export const isEmailConfigured = (): boolean => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  return Boolean(
    user &&
    pass &&
    user !== 'your_google_email@gmail.com' &&
    pass !== 'your_google_app_password'
  );
};

/**
  * Create Nodemailer Transporter using Google / SMTP settings
  */
export const createEmailTransporter = () => {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const secure = process.env.SMTP_SECURE === 'true'; // false for port 587 STARTTLS
  const user = (process.env.EMAIL_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || '').trim().replace(/\s+/g, '');

  return nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
  });
};

let cachedTransporter: nodemailer.Transporter | null = null;

const getTransporter = () => {
  if (!cachedTransporter) {
    cachedTransporter = createEmailTransporter();
  }
  return cachedTransporter;
};

/**
  * Verify connection configuration with SMTP server
  */
export const verifyEmailConnection = async (): Promise<{
  configured: boolean;
  verified: boolean;
  message: string;
}> => {
  if (!isEmailConfigured()) {
    return {
      configured: false,
      verified: false,
      message: 'Email service is not fully configured in .env (EMAIL_USER / EMAIL_PASS missing or placeholder)',
    };
  }

  try {
    const transporter = getTransporter();
    await transporter.verify();
    return {
      configured: true,
      verified: true,
      message: 'Nodemailer Google SMTP connection successfully verified',
    };
  } catch (error: any) {
    return {
      configured: true,
      verified: false,
      message: `SMTP Connection error: ${error.message || error}`,
    };
  }
};

/**
 * Send email in an optimized, rate-limited manner to all parsed recipients.
 * Limits sending rate to 5 people at max in a minute.
 */
export const sendEmailOptimized = async (
  options: SendEmailOptions
): Promise<MultiRecipientSendResult> => {
  if (!isEmailConfigured()) {
    throw new Error(
      'Email credentials missing or placeholder in .env. Please set valid EMAIL_USER and EMAIL_PASS.'
    );
  }

  const recipients = parseRecipientEmails(options.to);
  if (recipients.length === 0) {
    throw new Error(
      'No valid recipient email address found. Please specify valid email(s) or configure RECEIVER_EMAIL in .env.'
    );
  }

  const fromEmail = process.env.EMAIL_USER;
  const results: MultiRecipientSendResult['results'] = [];
  let successCount = 0;
  let failedCount = 0;

  for (const recipient of recipients) {
    const waitedMs = await emailRateLimiter.acquireSlot();

    const mailOptions: nodemailer.SendMailOptions = {
      from: `"PO Builder Service" <${fromEmail}>`,
      to: recipient,
      subject: options.subject,
      text: options.text,
      ...(options.html ? { html: options.html } : {}),
      attachments: options.attachments,
    };

    try {
      const info = await getTransporter().sendMail(mailOptions);
      successCount++;
      results.push({
        recipient,
        status: 'sent',
        messageId: info.messageId,
        waitedMs,
      });
      console.log(
        `[EmailService] Sent email to ${recipient} (messageId: ${info.messageId}${waitedMs > 0 ? `, waited ${Math.round(waitedMs / 1000)}s due to rate limit` : ''})`
      );
    } catch (err: any) {
      failedCount++;
      results.push({
        recipient,
        status: 'failed',
        error: err.message || String(err),
        waitedMs,
      });
      console.error(`[EmailService] Failed to send email to ${recipient}:`, err.message || err);
    }
  }

  return {
    total: recipients.length,
    successCount,
    failedCount,
    results,
  };
};

/**
  * Send email using configured transporter with rate limiting & multi-recipient support.
  */
export const sendEmail = async (options: SendEmailOptions) => {
  const multiResult = await sendEmailOptimized(options);
  if (multiResult.failedCount > 0 && multiResult.successCount === 0) {
    const firstError = multiResult.results.find((r) => r.status === 'failed')?.error;
    throw new Error(`Failed to send email to recipient(s): ${firstError || 'Unknown error'}`);
  }

  const firstSuccess = multiResult.results.find((r) => r.status === 'sent');
  return {
    messageId: firstSuccess?.messageId || `multi-${Date.now()}`,
    accepted: multiResult.results.filter((r) => r.status === 'sent').map((r) => r.recipient),
    rejected: multiResult.results.filter((r) => r.status === 'failed').map((r) => r.recipient),
    multiResult,
  };
};

/**
  * Send a test email to verify setup end-to-end (supports comma-separated emails)
  */
export const sendTestEmail = async (toEmail: string = '') => {
  const recipients = parseRecipientEmails(toEmail);
  const primaryRecipient = recipients[0] || toEmail || '';

  const text = renderTestEmailText({
    recipientEmail: primaryRecipient,
    smtpConfigName: 'Google SMTP (Nodemailer)',
  });

  return sendEmailOptimized({
    to: recipients,
    subject: '[PO Reminder] Dispatch Follow-up & Quality Inspection Certificate (MIPL/PO/2026-27/MINIROV/009)',
    text,
  });
};

export default getTransporter;


