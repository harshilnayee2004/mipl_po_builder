export interface ReminderEmailParams {
  title: string;
  description?: string;
  reminderDate: string;
  reminderTime: string;
  poNumber?: string;
  vendorName?: string;
  status?: string;
  repeat?: string;
  clientOrigin?: string;
}

export interface TestEmailParams {
  recipientEmail: string;
  smtpConfigName?: string;
  clientOrigin?: string;
}

/**
 * Base Ultra-Minimal Email Wrapper
 */
export const buildBaseEmailLayout = ({
  contentHtml,
  brandText = 'MAHARSHI INDUSTRIES',
}: {
  contentHtml: string;
  brandText?: string;
}): string => {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${brandText}</title>
  <style>
    body {
      margin: 0;
      padding: 0;
      width: 100% !important;
      -webkit-text-size-adjust: 100%;
      -ms-text-size-adjust: 100%;
      background-color: #f4f4f5;
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'SF Pro Text', 'Segoe UI', Roboto, sans-serif;
      color: #09090b;
    }
    img { outline: none; text-decoration: none; -ms-interpolation-mode: bicubic; }
    table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    td { font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'SF Pro Text', 'Segoe UI', Roboto, sans-serif; }
    a { color: #09090b; text-decoration: underline; }
  </style>
</head>
<body style="margin: 0; padding: 40px 16px; background-color: #f4f4f5; color: #09090b;">
  <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 540px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; border: 1px solid #e4e4e7; overflow: hidden; box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.04);">
    
    <!-- Ultra-Minimal Brand Header -->
    <tr>
      <td style="padding: 28px 32px 20px 32px; border-bottom: 1px solid #f4f4f5;">
        <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            <td>
              <span style="font-size: 11px; font-weight: 700; color: #71717a; text-transform: uppercase; letter-spacing: 0.12em;">
                ${brandText}
              </span>
            </td>
            <td style="text-align: right;">
              <span style="font-size: 11px; color: #a1a1aa; font-weight: 500;">
                PO Builder
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>

    <!-- Main Content Body -->
    <tr>
      <td style="padding: 32px;">
        ${contentHtml}
      </td>
    </tr>

    <!-- Clean Footer -->
    <tr>
      <td style="padding: 20px 32px; background-color: #fafafa; border-top: 1px solid #f4f4f5; text-align: center;">
        <p style="margin: 0; font-size: 11px; color: #a1a1aa; font-weight: 400; line-height: 1.5;">
          Maharshi Industries Pvt. Ltd. &bull; Automated System Notification<br/>
          ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
      </td>
    </tr>

  </table>
</body>
</html>`;
};

/**
 * Ultra-Minimal HTML Template for Reminders
 */
export const renderReminderEmailHtml = (params: ReminderEmailParams): string => {
  const {
    title,
    description,
    reminderDate,
    reminderTime,
    poNumber,
    vendorName,
    status = 'Pending',
    repeat = 'None',
    clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  } = params;

  // Minimal Status indicator dot & color
  let dotColor = '#3b82f6'; // blue
  if (status === 'Overdue') dotColor = '#f43f5e'; // rose
  if (status === 'Completed') dotColor = '#10b981'; // emerald

  const contentHtml = `
    <!-- Top Status Indicator -->
    <div style="margin-bottom: 16px; font-size: 12px; font-weight: 600; color: #71717a;">
      <span style="color: ${dotColor}; font-size: 14px; line-height: 1; vertical-align: middle;">&bull;</span> 
      <span style="text-transform: capitalize; color: #3f3f46;">${status} Reminder</span>
    </div>

    <!-- Title -->
    <h1 style="margin: 0 0 16px 0; font-size: 20px; font-weight: 600; color: #09090b; letter-spacing: -0.02em; line-height: 1.35;">
      ${title}
    </h1>

    <!-- Minimal Spec List -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
      ${
        poNumber
          ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; color: #71717a; width: 120px;">
          PO Number
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; font-weight: 600; color: #09090b; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">
          ${poNumber}
        </td>
      </tr>`
          : ''
      }
      ${
        vendorName
          ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; color: #71717a;">
          Vendor
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; font-weight: 500; color: #09090b;">
          ${vendorName}
        </td>
      </tr>`
          : ''
      }
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; color: #71717a;">
          Schedule
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; font-weight: 500; color: #09090b;">
          ${reminderDate} at ${reminderTime}
        </td>
      </tr>
      <tr>
        <td style="padding: 8px 0; font-size: 13px; color: #71717a;">
          Frequency
        </td>
        <td style="padding: 8px 0; font-size: 13px; font-weight: 500; color: #09090b;">
          ${repeat === 'None' ? 'One-time' : repeat}
        </td>
      </tr>
    </table>

    <!-- Notes Block (Ultra-Minimal) -->
    ${
      description
        ? `
    <div style="background-color: #fafafa; border-left: 3px solid #18181b; padding: 14px 16px; border-radius: 0 6px 6px 0; margin-bottom: 28px;">
      <div style="font-size: 11px; font-weight: 600; color: #71717a; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 4px;">
        Notes
      </div>
      <div style="font-size: 13px; color: #27272a; line-height: 1.55;">
        ${description.replace(/\n/g, '<br/>')}
      </div>
    </div>`
        : ''
    }

    <!-- Minimal Solid Black CTA Button -->
    <div style="margin-top: 24px;">
      <a href="${clientOrigin}/reminders" style="display: inline-block; background-color: #09090b; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 500; padding: 10px 20px; border-radius: 6px;">
        View in Dashboard &rarr;
      </a>
    </div>
  `;

  return buildBaseEmailLayout({
    contentHtml,
    brandText: 'MAHARSHI INDUSTRIES',
  });
};

/**
 * Ultra-Minimal HTML Template for Test Emails
 */
export const renderTestEmailHtml = (params: TestEmailParams): string => {
  const {
    recipientEmail,
    smtpConfigName = 'Google SMTP',
    clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  } = params;

  const dummyPO = {
    poNumber: 'MIPL/PO/2026-27/MINIROV/009',
    vendorName: 'INGENIUM DRIVES',
    contactPerson: 'Mr. Rajesh Kumar',
    totalAmount: '₹28,40,000.00',
    itemDescription: 'High Speed Stepper Motor NEMA 34 & AC Servo Drives (Qty: 24)',
  };

  const contentHtml = `
    <!-- Top Dot Indicator -->
    <div style="margin-bottom: 16px; font-size: 12px; font-weight: 600; color: #71717a;">
      <span style="color: #10b981; font-size: 14px; line-height: 1; vertical-align: middle;">&bull;</span> 
      <span style="color: #27272a;">SMTP Verified</span>
    </div>

    <!-- Title -->
    <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 600; color: #09090b; letter-spacing: -0.02em;">
      Email Client Active
    </h1>

    <p style="margin: 0 0 24px 0; font-size: 14px; color: #52525b; line-height: 1.6;">
      Your Nodemailer Google SMTP integration is active and delivering emails.
    </p>

    <!-- Minimal Spec List -->
    <table role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; color: #71717a; width: 120px;">
          Recipient
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; font-weight: 500; color: #09090b;">
          ${recipientEmail}
        </td>
      </tr>
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; color: #71717a;">
          Connection
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; font-weight: 500; color: #09090b;">
          ${smtpConfigName}
        </td>
      </tr>
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; color: #71717a;">
          Sample PO
        </td>
        <td style="padding: 8px 0; border-bottom: 1px solid #f4f4f5; font-size: 13px; font-weight: 600; color: #09090b; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;">
          ${dummyPO.poNumber}
        </td>
      </tr>
      <tr>
        <td style="padding: 8px 0; font-size: 13px; color: #71717a;">
          Vendor
        </td>
        <td style="padding: 8px 0; font-size: 13px; font-weight: 500; color: #09090b;">
          ${dummyPO.vendorName}
        </td>
      </tr>
    </table>

    <!-- Minimal Solid Black Button -->
    <div style="margin-top: 24px;">
      <a href="${clientOrigin}" style="display: inline-block; background-color: #09090b; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 500; padding: 10px 20px; border-radius: 6px;">
        Open Dashboard &rarr;
      </a>
    </div>
  `;

  return buildBaseEmailLayout({
    contentHtml,
    brandText: 'MAHARSHI INDUSTRIES',
  });
};
