# Security & Credential Rotation Guide

This document lists the environment variables that must be rotated and the steps to perform rotation safely. **Never commit `.env` files or secret values to version control.**

---

## Environment Variables to Rotate

| Variable Name | Purpose |
| :--- | :--- |
| `EMAIL_PASS` | Gmail / SMTP App Password used by Nodemailer (`EMAIL_USER` is the associated account address) |
| `JWT_SECRET` | Signing secret for session JWT tokens (must be at least 32 characters long) |
| `ADMIN_PASSWORD` | Initial administrator bootstrap password (used only when seeding an empty database) |

---

## Rotation Steps

### 1. Rotate Gmail App Password (`EMAIL_PASS`)
1. Sign in to the Google Account corresponding to `EMAIL_USER`.
2. Open **Google Account → Security → 2-Step Verification → App passwords**.
3. Revoke/delete the existing App Password used by this application.
4. Generate a new 16-character App Password.
5. Update `EMAIL_PASS` in your local `server/.env` (and deployment secret manager).
6. Restart the backend server and run `npm run test:email --prefix server` (or `GET /api/email/verify` as an admin) to confirm SMTP authentication succeeds.

### 2. Rotate JWT Signing Secret (`JWT_SECRET`)
1. Generate a new cryptographically random string of at least 32 characters (e.g., 64 hex or base64 characters via `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
2. Replace `JWT_SECRET` in `server/.env` (and deployment secret manager).
3. Restart the backend server.
4. Confirm startup succeeds without `JWT_SECRET` validation errors. All existing session cookies signed with the old secret are immediately invalidated, and users must sign in again.

### 3. Rotate Initial / Admin Passwords (`ADMIN_PASSWORD` / Account Passwords)
1. Sign in as an administrator and change your password via `POST /api/users/me/password` (or the first-login password change screen).
2. Update `ADMIN_PASSWORD` in `server/.env` if kept for fresh-database bootstrap (or remove `ADMIN_PASSWORD` once initial seeding is complete).
