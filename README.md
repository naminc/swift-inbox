# Swift Inbox

**A self-hosted temporary email service with real inbound delivery and an admin console.**

[![Node.js](https://img.shields.io/badge/Node.js-22.12%2B-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5%20%2F%206-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![MySQL](https://img.shields.io/badge/MySQL-8%2B-4479A1?logo=mysql&logoColor=white)](https://www.mysql.com/)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Email%20Routing-F38020?logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/email-routing/)
[![License: MIT](https://img.shields.io/badge/License-MIT-007EC6)](LICENSE)

[Live site](https://swiftboxies.com/) | [Deployment guide](docs/deploy.md) | [Email Worker setup](docs/cloudflare-email-worker.md) | [Mailbox lifecycle](docs/mailbox-lifecycle.md)

Visitors create an address, receive mail through Cloudflare Email Routing, and read messages in a responsive inbox. Operators manage domains, reports, settings, and retention from the admin dashboard. A mailbox access token protects public inbox actions; the admin console uses a separate session.

## Features

- Configurable inbox viewing sessions, one-click renew, and browser restore
- Capability-token access for public inbox, message, and mailbox actions
- HTML/Text viewer with sanitized HTML in a sandboxed iframe and opt-in remote images
- Server-Sent Events for new mail, with polling fallback
- Custom domains and Cloudflare Email Routing inbound delivery
- Admin console for domains, mailboxes, reports, settings, and cleanup
- Separate message retention and inactive-mailbox cleanup policies
- Maintenance mode, contact/abuse reports, and configurable site metadata

## Tech Stack

- **Frontend:** React 19, Vite 8, TypeScript, React Router, TanStack Query, Tailwind CSS
- **Backend:** Node.js, Express 5, TypeScript, Prisma 6, Zod, Pino
- **Database:** MySQL
- **Inbound email:** Cloudflare Email Routing + Email Worker

## Project Structure

```text
swift-inbox/
├─ backend/          # Express + Prisma API, workers, inbound webhook
│  ├─ prisma/        # schema.prisma, migrations, seed.ts
│  └─ src/           # app.ts, routes, controllers, services, configs
├─ frontend/         # React + Vite single-page app
│  └─ src/           # pages, components, hooks, lib
└─ docs/             # cloudflare-email-worker.md and other docs
```

There is no root `package.json`. Each app is managed independently, so commands are run either from inside `backend/` and `frontend/`, or from the repo root using `npm --prefix backend ...` and `npm --prefix frontend ...`.

## Quick Start

1. Create a MySQL database and configure `backend/.env` from `backend/.env.example`.
2. Configure `frontend/.env` from `frontend/.env.example` with `VITE_API_URL=http://localhost:9000`.
3. Install dependencies, apply migrations, and seed initial settings:

   ```powershell
   npm --prefix backend ci
   npm --prefix frontend ci
   npm --prefix backend run db:migrate
   npm --prefix backend run db:seed
   ```

4. Start the API and frontend in separate terminals:

   ```powershell
   npm --prefix backend run dev
   npm --prefix frontend run dev
   ```

Open `http://localhost:5173`, sign in at `/admin/login`, and replace the seeded `example.com` domain before testing inbound mail. Do not point a local cleanup worker at a production database.

## Requirements

- **Node.js 22.12+** recommended (Vite 8 also supports Node.js 20.19+)
- **npm**
- **MySQL** server (a database must exist before running migrations)
- **Cloudflare account + domain** with Email Routing (only required for real inbound email)
- Optional: **PM2** or **aaPanel** for running the backend in production
- Optional: **Cloudflare Tunnel** (`cloudflared`) for testing inbound email locally

## Environment Variables

### Backend

The backend loads environment variables from the backend project root:

```text
backend/.env
```

Important notes:

- Copy `backend/.env.example` to `backend/.env` and fill in the values.
- Do **not** copy `.env` into `dist/`. The backend resolves its project root by walking up from the compiled files until it finds a `package.json`, then loads `.env` from there.
- When running under PM2 or aaPanel, set the process **working directory to `backend/`** so `.env` is found.
- Keep `backend/.env` out of version control.

Example (based on `backend/.env.example`):

```env
# Application environment: development | production | test
NODE_ENV=development

# HTTP port the server listens on
PORT=9000

# Log level for the pino logger: trace | debug | info | warn | error | fatal
LOG_LEVEL=info

# Allowed CORS origin (single origin). Set to your frontend URL.
CORS_ORIGIN=http://localhost:5173

# MySQL connection string: mysql://USER:PASSWORD@HOST:PORT/DATABASE
DATABASE_URL=mysql://root:password@localhost:3306/swift_inbox

# Single admin account email
ADMIN_EMAIL=admin@example.com

# Admin password (minimum 8 characters; use a strong value in production)
ADMIN_PASSWORD=change_me_to_a_strong_admin_password

# Secret used to sign HMAC auth tokens (minimum 32 characters)
AUTH_SECRET=change_me_to_a_long_random_secret_at_least_32_chars

# Name of the httpOnly admin session cookie
AUTH_COOKIE_NAME=swift_inbox_admin

# Admin auth token lifetime in seconds (default 86400 = 24h)
AUTH_TOKEN_TTL_SECONDS=86400

# Interval in seconds between cleanup worker runs (default 600 = 10 min)
CLEANUP_INTERVAL_SECONDS=600

# Shared secret between the Cloudflare email worker and this backend (minimum 32 characters)
INBOUND_WEBHOOK_SECRET=change_me_to_a_long_random_secret_at_least_32_chars
```

Variable reference:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Runtime mode: `development`, `production`, or `test`. |
| `PORT` | Port the API listens on (default `9000`). |
| `LOG_LEVEL` | Logging verbosity for the pino logger. |
| `CORS_ORIGIN` | Allowed frontend origin for CORS (single origin only). |
| `DATABASE_URL` | MySQL connection string used by Prisma. |
| `ADMIN_EMAIL` | Email for the single admin account. |
| `ADMIN_PASSWORD` | Admin password (min 8 chars). |
| `AUTH_SECRET` | Secret to sign admin session tokens (min 32 chars). |
| `AUTH_COOKIE_NAME` | Name of the httpOnly admin session cookie. |
| `AUTH_TOKEN_TTL_SECONDS` | Admin session token lifetime in seconds. |
| `CLEANUP_INTERVAL_SECONDS` | How often the cleanup worker runs. |
| `INBOUND_WEBHOOK_SECRET` | Shared secret to authenticate the Cloudflare inbound webhook (min 32 chars). |

To generate a strong secret:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

### Frontend

Create the frontend env file:

```text
frontend/.env
```

Contents (based on `frontend/.env.example`):

```env
VITE_API_URL=http://localhost:9000
```

`VITE_API_URL` points the frontend at the backend API. **A production build requires `VITE_API_URL` to be set.**

## Database Setup

The MySQL database referenced by `DATABASE_URL` must exist before running migrations. Then, from the backend folder:

```powershell
cd backend
npm install
npx prisma generate
npx prisma migrate deploy
npm run db:seed
```

For local development you can use interactive migrations instead of `migrate deploy`:

```powershell
npx prisma migrate dev
```

Notes:

- `npx prisma generate` regenerates the Prisma client.
- `npx prisma migrate deploy` applies existing migrations (use in production/CI).
- `npm run db:seed` upserts default application settings and, if no domains exist yet, creates a single default `example.com` domain. It does not create real secrets. Replace the example domain with your own from the admin dashboard.

## Backend Development

```powershell
cd backend
npm install
npm run dev
```

Default backend URL:

```text
http://localhost:9000
```

Health endpoint (also checks the database connection):

```text
GET /api/health
```

## Frontend Development

```powershell
cd frontend
npm install
npm run dev
```

Default frontend URL:

```text
http://localhost:5173
```

## Admin Setup

- Admin credentials come from the backend `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD`).
- The admin session is a signed httpOnly cookie, so the backend must be reachable from the frontend and CORS must allow credentials from `CORS_ORIGIN`.

Login route:

```text
/admin/login
```

Admin dashboard routes:

```text
/admin/domains
/admin/mailboxes
/admin/abuse
/admin/settings
/admin/operations
```

## Cloudflare Email Routing Setup

Full details and the Worker source are in `docs/cloudflare-email-worker.md`. High-level steps:

1. Enable **Email Routing** for your domain in the Cloudflare dashboard.
2. Create and deploy an **Email Worker** using the code from `docs/cloudflare-email-worker.md`.
3. Configure the Worker variables/secrets:
   - `BACKEND_INBOUND_URL`
   - `INBOUND_WEBHOOK_SECRET` (must match the backend `INBOUND_WEBHOOK_SECRET`)
4. Create a routing rule (for example a catch-all) that sends incoming email to the Worker.
5. Make sure the backend endpoint `/api/inbound/cloudflare` is publicly reachable over HTTPS.
6. Test by sending an email to an address that was created in Swift Inbox.

The Worker forwards mail to the backend inbound endpoint. Set:

```text
BACKEND_INBOUND_URL=https://your-backend-domain.com/api/inbound/cloudflare
```

For local testing, expose the backend with a public tunnel (for example Cloudflare Tunnel):

```powershell
cloudflared tunnel --url http://localhost:9000
```

Then set `BACKEND_INBOUND_URL` to the tunnel URL, for example:

```text
https://your-tunnel.trycloudflare.com/api/inbound/cloudflare
```

The Worker sends raw MIME to the backend, which parses it into a clean `subject`, `textBody`, and `htmlBody` before saving. Raw HTML is never rendered directly in the UI.

An expired viewing session does not stop inbound delivery. Mail received while the session is expired remains available to admins, but opening a new public session does not reveal those older messages. See [Mailbox lifecycle](docs/mailbox-lifecycle.md) for the access and retention rules.

## Common Commands

Run from the repository root using `npm --prefix`:

```powershell
# Backend
npm --prefix backend run dev
npm --prefix backend run build
npm --prefix backend run start
npm --prefix backend run typecheck
npm --prefix backend test
npm --prefix backend run lint:check
npm --prefix backend run db:migrate
npm --prefix backend run db:seed

# Frontend
npm --prefix frontend run dev
npm --prefix frontend run build
npm --prefix frontend run preview
npm --prefix frontend run lint
```

## Production Deployment Notes

### Backend

```powershell
cd backend
npm install
npm run build
npm run db:migrate
npm run start
```

Notes:

- Run all commands from the backend project root.
- Do **not** copy `.env` into `dist/`. Keep `backend/.env` at the backend root.
- Under PM2 or aaPanel, set the working directory to `backend/` so `.env` and the Prisma schema resolve correctly.
- The start command runs the compiled server:

```text
node dist/server.js
```

- `npm run start` sets `NODE_ENV=production` and runs the compiled server for you.
- Keep `backend/.env` outside git.

### Frontend

```powershell
cd frontend
npm install
$env:VITE_API_URL="https://your-backend-domain.com"
npm run build
```

Notes:

- The build output is written to `frontend/dist`.
- Any static host (for example Vercel) can serve `frontend/dist`.
- `frontend/vercel.json` provides an SPA fallback rewrite so client-side routes resolve to `index.html`.
- Make sure the backend `CORS_ORIGIN` matches the deployed frontend URL.

## Troubleshooting

### `VITE_API_URL must be set for production builds`

Set the frontend API URL before building:

```powershell
cd frontend
$env:VITE_API_URL="https://your-backend-domain.com"
npm run build
```

Or add `VITE_API_URL` to `frontend/.env`.

### Backend cannot find `.env`

Place the file at `backend/.env` and run the backend from the backend project root (or set the PM2/aaPanel working directory to `backend/`). Do not copy `.env` into `dist/`.

### Prisma cannot find the schema

Run Prisma commands from the `backend/` folder. The schema lives at `backend/prisma/schema.prisma`.

### CORS errors

Set the backend origin to your frontend URL:

```text
CORS_ORIGIN=http://localhost:5173
```

In production, set it to the deployed frontend URL. Only a single origin is supported.

### No emails received

Check:

- Cloudflare Email Routing rule is active and points to the Worker
- Worker variables `BACKEND_INBOUND_URL` and `INBOUND_WEBHOOK_SECRET` are set
- The backend `/api/inbound/cloudflare` endpoint is publicly reachable
- `INBOUND_WEBHOOK_SECRET` matches between the Worker and the backend
- The target mailbox was created in Swift Inbox and has not been deleted by the owner or cleanup
- Maintenance mode is off

### Admin login fails

Check:

- `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `backend/.env`
- `AUTH_SECRET` is set (min 32 characters)
- CORS allows credentials from `CORS_ORIGIN` and the frontend uses the correct `VITE_API_URL`
- The session cookie is being set/sent (same-site/HTTPS considerations in production)

## Security Notes

- Never commit `.env` files.
- Rotate `AUTH_SECRET` and `INBOUND_WEBHOOK_SECRET` periodically and if leaked.
- Do not expose admin credentials.
- Raw HTML emails are not rendered directly.
- Public mailbox actions require a capability token. The browser stores it in localStorage; the backend stores only its hash. Treat a browser profile with an active inbox as sensitive.
- Expired viewing sessions do not expose old messages to public users after renewal. Admins retain messages for up to the configured retention period, subject to the per-mailbox message cap.
- Legacy mailboxes created before capability tokens cannot be reclaimed by address alone. Read the [migration notes](docs/mailbox-lifecycle.md) before upgrading a live deployment.
- Use HTTPS in production.

## Verification Checklist

- [ ] Backend starts
- [ ] Frontend starts
- [ ] MySQL migrations applied
- [ ] Admin login works
- [ ] Domain added in admin
- [ ] Public mailbox can be created
- [ ] Cloudflare inbound email is received
- [ ] Cleanup operation works

## License

This project is licensed under the [MIT License](LICENSE). Copyright (c) 2026 Ngo Dinh Nam.
