import nodemailer from 'nodemailer';
import { renderTestEmailText } from '../utils/emailTemplates';

export interface SendEmailOptions {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
  attachments?: nodemailer.SendMailOptions['attachments'];
}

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
  * Send email using configured transporter
  */
export const sendEmail = async (options: SendEmailOptions) => {
  if (!isEmailConfigured()) {
    throw new Error(
      'Email credentials missing or placeholder in .env. Please set valid EMAIL_USER and EMAIL_PASS.'
    );
  }

  const fromEmail = process.env.EMAIL_USER;
  const mailOptions: nodemailer.SendMailOptions = {
    from: `"PO Builder Service" <${fromEmail}>`,
    to: options.to,
    subject: options.subject,
    text: options.text,
    ...(options.html ? { html: options.html } : {}),
    attachments: options.attachments,
  };

  const info = await getTransporter().sendMail(mailOptions);
  return info;
};

/**
  * Send a test email to verify setup end-to-end
  */
export const sendTestEmail = async (toEmail: string) => {
  const text = renderTestEmailText({
    recipientEmail: toEmail,
    smtpConfigName: 'Google SMTP (Nodemailer)',
  });

  return sendEmail({
    to: toEmail,
    subject: '[PO Reminder] Dispatch Follow-up & Quality Inspection Certificate (MIPL/PO/2026-27/MINIROV/009)',
    text,
  });
};


export default getTransporter;

