# Setup and Operations

This guide covers local development and a single-host Docker Compose deployment for PO Builder and Inventory.

## Prerequisites

- Node.js 20.19 or newer and npm.
- PostgreSQL 16 for local development, or Docker Desktop/Docker Engine with the Compose v2 plugin.
- Git to check out the repository.
- For end-to-end tests, Chromium installed by Playwright (`npx playwright install chromium`).

## Local development without Docker

1. Install PostgreSQL 16 and create an application database and database user.
2. Copy `server/.env.example` to `server/.env`. Set `DATABASE_URL` to the local PostgreSQL database and set `JWT_SECRET` to a random value of at least 32 characters. Keep `.env` files private; they are ignored by Git.
3. Optionally copy each client `.env.example` to that client's `.env` and set `VITE_API_URL` if the API is not at `http://localhost:5000/api`.
4. Install dependencies from the repository root:

   ```powershell
   npm install
   npm install --prefix server
   npm install --prefix pob-client
   npm install --prefix ims-client
   ```

5. Apply database migrations and generate the Prisma client:

   ```powershell
   cd server
   npx prisma migrate deploy
   npx prisma generate
   cd ..
   ```

6. Start all three development processes from the root:

   ```powershell
   npm run dev
   ```

   The API is at `http://localhost:5000`, PO Builder at `http://localhost:5173`, and Inventory at `http://localhost:5174`.

## Run with Docker Compose

1. Copy the root `.env.example` to `.env` and replace every placeholder. Use a URL-safe PostgreSQL password because Compose inserts it into `DATABASE_URL`. Set a random `JWT_SECRET` of at least 32 characters, and configure the real browser origins in `CORS_ORIGINS` before exposing the services.
2. Start the stack:

   ```powershell
   docker compose up --build -d
   ```

   Compose starts PostgreSQL 16 with a persistent named volume, waits for its health check, runs `prisma migrate deploy` in the server container, and starts the API. Client images compile `VITE_API_URL` during the build and serve the static apps through nginx with SPA route fallback. The published ports are 5000, 5173, and 5174.
3. View service logs or stop the stack:

   ```powershell
   docker compose logs -f server
   docker compose down
   ```

   `docker compose down` keeps named data volumes. Do not add `--volumes` unless intentionally deleting database and uploads data. For a different public API host, set `POB_VITE_API_URL` and `IMS_VITE_API_URL` in `.env` to the browser-reachable API URL and rebuild the client images.

## First administrator setup

Once the database is migrated and the API is reachable, open either client. If the database has no users, the initial setup screen lets you create the first administrator. Choose a unique email and a strong password, then sign in. Setup is only available while the database has zero users.

For a controlled initial bootstrap, the server can instead create the first user from `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. The initial seeded password must be changed at first login. Do not leave bootstrap credentials configured after initialization.

## Generate a JWT secret

Generate a fresh 48-byte random secret with Node.js, then store it in the ignored `.env` file or deployment secret store. Do not commit or share the generated value.

```powershell
node -e "process.stdout.write(require('crypto').randomBytes(48).toString('base64url') + '\n')"
```

`JWT_SECRET` must contain at least 32 characters. Rotate it when an administrator or deployment owner suspects exposure; rotating it invalidates existing login tokens.

## Run tests

Server and E2E database URLs must point to databases whose names end in `_test`. The seed/reset guard refuses any other database name. A test URL can be set with `TEST_DATABASE_URL` and/or `E2E_DATABASE_URL` in the environment; otherwise the tests derive `po_builder_test` from the local server database URL.

```powershell
npx tsc --noEmit --project server/tsconfig.json
npm test --prefix server
npm run lint --prefix pob-client
npm test --prefix pob-client
npm run build --prefix pob-client
npm run lint --prefix ims-client
npm test --prefix ims-client
npm run build --prefix ims-client
npx playwright install chromium
npm run test:e2e
```

The E2E smoke test starts isolated API/client instances on ports 5055, 4173, and 4174 and uses synthetic data. It does not use the normal application ports.

## Common errors

- **`Missing required environment variables: DATABASE_URL, JWT_SECRET`**: confirm `server/.env` exists for local development, or root `.env` exists for Compose, and that both required values are set. Never put real values in an `.env.example`.
- **`JWT_SECRET ... at least 32 characters`**: generate a sufficiently long random value and restart the server.
- **Seed guard says the database name must end with `_test`**: set `TEST_DATABASE_URL` or `E2E_DATABASE_URL` to an isolated test database ending in `_test`; do not point tests at development or production data.
- **Database connection refused**: check PostgreSQL is running, the URL host/port/user/database are correct, and the database exists. In Compose, inspect `docker compose ps` and wait for PostgreSQL to become healthy.
- **Compose reports missing variables**: copy the root `.env.example` to `.env`, then fill the required Compose values before running `docker compose`.
- **Port already in use**: stop the other process using 5000, 5173, or 5174, or stop its Compose stack before starting this one. Keep port 5175 reserved for its existing use.
- **Email does not send**: verify `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `EMAIL_USER`, `EMAIL_PASS`, and recipient addresses. For Gmail, use an app password rather than the account password.
- **Windows `prisma generate EPERM`**: stop the running server first, then from the `server` directory run `npx prisma generate`.
- **Docker cannot connect to the engine**: start Docker Desktop (Linux containers) or the Docker Engine service, then retry `docker compose up --build -d`.
