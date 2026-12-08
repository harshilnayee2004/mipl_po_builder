# MIPL PO Builder & Inventory Management System

Internal procurement and inventory suite for **Maharshi Industries Pvt. Ltd.**, consisting of:
- **MIPL PO Builder (`pob-client`, port `:5173`)** — Purchase Order creation, live printable A4 preview, PDF export, and automated delivery/payment email reminders.
- **Inventory Management (`ims-client`, port `:5174`)** — Project-based stock tracking, role/project permissions, user management, and PO-to-inventory synchronization.
- **Unified Backend (`server`, port `:5000`)** — Shared Express + TypeScript + Prisma + PostgreSQL API server with JWT cookie auth and `node-cron` reminder scheduling.

---

## Folder Map

```text
mipl_po_builder/
├── server/                       # Express API, auth, email/cron services
│   └── prisma/
│       └── schema.prisma         # PostgreSQL Prisma schema (User, Project, ProjectMember, Reminder, InventoryItem)
├── pob-client/                   # PO Builder React + Vite frontend (:5173)
├── ims-client/                   # Inventory Management React + Vite frontend (:5174)
├── docker-compose.yml            # Local PostgreSQL container setup
└── package.json                  # Workspace scripts (runs server + pob-client)
```

---

## How to Run Locally

1. **Install dependencies** (root, server, and both clients):
   ```bash
   npm install
   npm install --prefix server
   npm install --prefix pob-client
   npm install --prefix ims-client
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` in `server/`, `pob-client/`, and `ims-client/`, and fill in your local PostgreSQL, JWT, and SMTP values.

3. **Run database migrations**:
   ```bash
   cd server
   npx prisma migrate deploy
   npx prisma generate
   ```

4. **Start the apps**:
   - Server + PO Builder (`:5000` & `:5173`):
     ```bash
     npm run dev
     ```
   - Inventory Management client (`:5174`, in a separate terminal):
     ```bash
     npm run dev --prefix ims-client
     ```

---

## Known Issues / Where to Start

- **POs, vendors, and products stored only in browser `localStorage`**: `pob-client` persists purchase orders, vendors, products, and activity logs in `localStorage` instead of PostgreSQL.
- **Manual PO-to-inventory sync**: Syncing PO line items into `ims-client` currently requires manual entry on the PO Sync page rather than automatically triggering from persisted POs.
- **Multi-line PO collapse**: Multi-line item/address layout in the PO document/editor needs review for clean pagination and row sizing.
- **Project permission check ignores the project id**: Project-scoped permission checks in `server` do not consistently validate the target `projectId` across all endpoints (e.g., item ID lookups/updates).
- **Team leader can change any member's email/password**: User update permissions allow Team Leaders (`TL`) to modify user credentials/fields beyond their intended project scope.
- **Default admin recreated with a weak password**: `seedInitialUser` falls back to a hardcoded default password (`admin123`) when `ADMIN_PASSWORD` is unset.
