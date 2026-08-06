import dotenv from 'dotenv';
import path from 'path';
import nodemailer from 'nodemailer';
import { renderTestEmailHtml } from '../src/utils/emailTemplates';

// Load environment variables from server/.env
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const testEmailSending = async () => {
  console.log('---------------------------------------------------------');
  console.log('🚀 Starting Nodemailer Email Test Script');
  console.log('---------------------------------------------------------');

  const smtpHost = process.env.SMTP_HOST || 'smtp.gmail.com';
  const emailUser = process.env.EMAIL_USER ? process.env.EMAIL_USER.trim() : '';
  const rawPass = process.env.EMAIL_PASS ? process.env.EMAIL_PASS.trim() : '';
  // Remove any spaces that might have been pasted into EMAIL_PASS
  const cleanPass = rawPass.replace(/\s+/g, '');
  const recipient = (process.argv[2] || emailUser).trim();

  console.log(`📌 Sender Email (User)   : "${emailUser || 'NOT SET'}"`);
  console.log(`📌 Password Length       : ${cleanPass.length} characters (Cleaned of spaces: ${rawPass !== cleanPass ? 'YES' : 'NO'})`);
  console.log(`📌 Recipient Email       : "${recipient || 'NOT SET'}"`);
  console.log('---------------------------------------------------------\n');

  if (!emailUser || !cleanPass || emailUser === 'your_google_email@gmail.com') {
    console.error('❌ ERROR: Missing or placeholder email credentials in .env file!');
    console.error('Please set EMAIL_USER and EMAIL_PASS in server/.env file.');
    process.exit(1);
  }

  // Configuration options to test
  const configsToTest = [
    { name: 'Port 587 (STARTTLS / Standard Gmail)', port: 587, secure: false },
    { name: 'Port 465 (SSL/TLS Direct)', port: 465, secure: true },
  ];

  let activeTransporter: nodemailer.Transporter | null = null;
  let workingConfigName = '';

  for (const config of configsToTest) {
    console.log(`⏳ Testing Connection Option: ${config.name} (${smtpHost}:${config.port})...`);
    
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: config.port,
      secure: config.secure,
      auth: {
        user: emailUser,
        pass: cleanPass,
      },
      tls: {
        rejectUnauthorized: false // Helps avoid local self-signed certificate errors
      }
    });

    try {
      await transporter.verify();
      console.log(`✅ SUCCESS! Connected and authenticated on ${config.name}.\n`);
      activeTransporter = transporter;
      workingConfigName = config.name;
      break;
    } catch (error: any) {
      console.warn(`⚠️ Connection failed on ${config.name}: ${error.message || error}`);
    }
  }

  if (!activeTransporter) {
    console.error('\n❌ ALL SMTP Connection Options Failed!');
    console.error('---------------------------------------------------------');
    console.error('🔑 Why Google returned 535 Bad Credentials:');
    console.error(' 1. You are using your normal Gmail password instead of a Google App Password.');
    console.error('    --> Google DISABLED normal password login for apps in 2022.');
    console.error(' 2. 2-Step Verification (2FA) MUST be turned ON in your Google Account settings.');
    console.error(' 3. You must generate a 16-character App Password at:');
    console.error('    https://myaccount.google.com/apppasswords');
    console.error(' 4. Make sure your email is typed correctly without typos.');
    console.error('---------------------------------------------------------\n');
    process.exit(1);
  }

  // Dummy Data for Test Email
  const dummyPO = {
    poNumber: 'MIPL/PO/2026-27/DEMO/001',
    vendorName: 'INGENIUM DRIVES',
    contactPerson: 'Mr. Rajesh Kumar',
    totalAmount: '₹1,47,500.00',
    itemDescription: 'High Speed Stepper Motor NEMA 34 (Qty: 10)',
    deliveryDate: '2026-08-25',
  };

  const dummyReminder = {
    title: 'Vendor Dispatch & Quality Inspection Follow-up',
    reminderDate: '2026-08-06',
    reminderTime: '10:00 AM',
    notes: 'Verify vendor testing video and ensure material quality inspection certificate is attached prior to dispatch.',
    status: 'Pending',
    repeat: 'Weekly',
  };

  const htmlTemplate = renderTestEmailHtml({
    recipientEmail: recipient,
    smtpConfigName: workingConfigName,
  });

  try {
    console.log(`📧 Sending test email to "${recipient}"...`);
    const info = await activeTransporter.sendMail({
      from: `"PO Builder System" <${emailUser}>`,
      to: recipient,
      subject: `[Test Email] PO Reminder Notification (${dummyPO.poNumber})`,
      text: `Test Reminder Notification for PO ${dummyPO.poNumber}\nTitle: ${dummyReminder.title}\nNotes: ${dummyReminder.notes}`,
      html: htmlTemplate,
    });

    console.log('\n🎉 SUCCESS! Test email sent successfully.');
    console.log(`📌 Connection Config : ${workingConfigName}`);
    console.log(`📌 Message ID         : ${info.messageId}`);
    console.log(`📌 Accepted           : ${info.accepted.join(', ')}`);
    console.log('---------------------------------------------------------\n');
  } catch (error: any) {
    console.error('❌ Failed to send email!');
    console.error(`Error: ${error.message || error}`);
    process.exit(1);
  }
};

testEmailSending();
