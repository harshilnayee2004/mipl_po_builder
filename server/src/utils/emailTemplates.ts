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
 * Simple Human-Style Text Template for Reminders (No HTML, CSS, or JS)
 */
export const renderReminderEmailText = (params: ReminderEmailParams): string => {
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

  let text = `Hi,\n\n`;
  text += `This is a reminder regarding: ${title}${poNumber ? ` (PO #${poNumber})` : ''}.\n\n`;
  text += `Details:\n`;
  if (poNumber) {
    text += `• PO Number: ${poNumber}\n`;
  }
  if (vendorName) {
    text += `• Vendor: ${vendorName}\n`;
  }
  text += `• Schedule: ${reminderDate} at ${reminderTime}\n`;
  text += `• Frequency: ${repeat === 'None' ? 'One-time' : repeat}\n`;
  text += `• Status: ${status}\n`;

  if (description) {
    text += `\nNotes:\n${description}\n`;
  }

  text += `\nYou can view and manage your reminders in the PO Builder dashboard:\n`;
  text += `${clientOrigin}/reminders\n\n`;
  text += `Best regards,\n`;
  text += `Maharshi Industries Pvt. Ltd.`;

  return text;
};

/**
 * Simple Human-Style Text Template for Test Emails
 * Renders identically to a production PO reminder email using realistic production sample data.
 */
export const renderTestEmailText = (params: TestEmailParams): string => {
  const {
    clientOrigin = process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  } = params;

  const today = new Date();
  const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  return renderReminderEmailText({
    title: 'Dispatch Follow-up & Quality Inspection Certificate',
    poNumber: 'MIPL/PO/2026-27/MINIROV/009',
    vendorName: 'INGENIUM DRIVES',
    reminderDate: dateStr,
    reminderTime: '10:00 AM',
    status: 'Pending',
    repeat: 'Weekly',
    description: 'Please verify vendor testing video and ensure material quality inspection certificate is attached prior to dispatch.',
    clientOrigin,
  });
};

// Aliases for backward compatibility
export const renderReminderEmailHtml = renderReminderEmailText;
export const renderTestEmailHtml = renderTestEmailText;


