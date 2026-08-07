# MIPL Purchase Order Builder & Reminder System

Enterprise Purchase Order Generator with Automated 30-Minute Reminder Scheduler, Google Email Service, and Desktop PWA App support for **Maharshi Industries Pvt. Ltd.**

---

## 📋 Prerequisites

Before setting up the application, ensure you have installed:
1. **Node.js** (v18.0.0 or higher): [https://nodejs.org](https://nodejs.org)
2. **MongoDB Community Server**: [https://www.mongodb.com/try/download/community](https://www.mongodb.com/try/download/community)  
   *(or a MongoDB Atlas connection URI)*

---

## ⚙️ Initial Setup (First Time Only)

### 1. Install Dependencies
Run the setup command from the root project directory:

```bash
# Install root workspace dependencies
npm install

# Install server dependencies
cd server && npm install

# Install client dependencies
cd ../client && npm install
```

---

### 2. Configure Environment Variables

Check the `server/.env` file and update your configuration if needed:

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/po-builder
CLIENT_ORIGIN=http://localhost:5173

# Email Service Configuration (Google Nodemailer)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
EMAIL_USER=your_google_email@gmail.com
EMAIL_PASS=your_16_digit_app_password

# Reminder Cron Schedule (Every 30 Minutes)
REMINDER_CRON_SCHEDULE="*/30 * * * *"
```

> 💡 **Google Email Note**: Generate a 16-character App Password at [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).

---

## 🚀 How to Run the App

### Option A: Desktop App Shortcut (Recommended)
1. Double-click `create-desktop-shortcut.vbs` in the root folder.
2. A **MIPL PO Builder** shortcut with your company logo icon will appear on your Windows Desktop.
3. Double-click the desktop shortcut anytime to launch the application silently in a native window mode!

### Option B: Terminal Command (One Command)
Run from the root directory:
```bash
npm start
```
This command starts both the **Express Backend Server** (Port 5000 + 30-min Cron Scheduler) and **Vite Client** (Port 5173) simultaneously.

### Option C: Production Build
```bash
# Build production bundle for server and client
npm run build

# Run production server
npm run start:prod
```

---

## ⏰ Smart Reminder & Cron System Features

- **30-Minute Interval**: The cron scheduler automatically runs every 30 minutes (`*/30 * * * *`).
- **Initial Startup Execution**: Triggers an initial reminder check within 1 minute of starting up.
- **Read State (`is_read`)**: Notifications automatically update `is_read = true` when email alerts are sent.
