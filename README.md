# MIPL Purchase Order Builder & Reminder System

For current prerequisites, local development, Docker Compose, administrator setup, testing, and troubleshooting, see [Setup and Operations](docs/SETUP.md).

Enterprise Purchase Order Generator with Automated 1-Hour Reminder Scheduler, Google Email Service, and Desktop PWA App support for **Maharshi Industries Pvt. Ltd.**

---

## 📋 Prerequisites

Before setting up the application, ensure you have installed:
1. **Node.js** (v18.0.0 or higher): [https://nodejs.org](https://nodejs.org)
2. **PostgreSQL Database**: [https://www.postgresql.org/download/](https://www.postgresql.org/download/)  
   *(or run via `docker-compose up -d`)*

---

## ⚙️ Initial Setup (First Time Only)

### 1. Install Dependencies
Run the setup command from the root project directory:

```bash
# Install root workspace dependencies
npm install

# Install server dependencies
cd server && npm install

# Install pob-client dependencies
cd ../pob-client && npm install
```

---

### 2. Configure Environment Variables

Check the `server/.env` file and update your configuration if needed:

```env
PORT=5000
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/po_builder?schema=public"
CLIENT_ORIGIN=http://localhost:5173

# Email Service Configuration (Google Nodemailer)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
EMAIL_USER=your_google_email@gmail.com
EMAIL_PASS=your_16_digit_app_password

# Reminder Cron Schedule (Every 1 Hour)
REMINDER_CRON_SCHEDULE="0 * * * *"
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

- **1-Hour Interval**: The cron scheduler automatically runs every 1 hour (`0 * * * *`).
- **Initial Startup Execution**: Triggers an initial reminder check within 1 minute of starting up.
- **Read State (`is_read`)**: Notifications automatically update `is_read = true` when email alerts are sent.

---

## 🧪 Running tests

> All server and E2E tests run against a separate `po_builder_test` PostgreSQL database and synthetic test data (never your dev database or real data).

### Server tests & coverage
```bash
cd server
npx tsc --noEmit
npm test
npm run test:coverage
```

### Client tests & lint
```bash
# PO Builder client
cd pob-client
npm run lint
npm test
npm run build

# Inventory client
cd ims-client
npm run lint
npm test
npm run build
```

### End-to-end smoke test (Playwright)
First time only: install Chromium (`npx playwright install chromium`), then from the repo root:
```bash
npm run test:e2e
```
This seeds synthetic test data in `po_builder_test`, starts isolated test instances of the API (`:5055`), PO Builder (`:4173`), and Inventory (`:4174`), and runs the end-to-end PO -> GRN -> Inventory smoke flow.
