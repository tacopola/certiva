> **Historical reference.** This is the pilot app's README from `dashboard-company@ad5a0a5`. Its feature, API and architecture sections still describe the code in `apps/api` and `apps/web` (with `backend/` now `apps/api` and `frontend/` now `apps/web`). Its setup, Docker, deployment and backup sections are **obsolete**: see the root `README.md` and `docs/migration-plan.md` (Phase D).

# OTCBC Certification Tracker

Tracks certification compliance for Ong Teng Chong Building Contractor: employee
certificates (office staff and workers), company certificates, and the catalog of
certification types. Sends email reminders 30/14/7 days before and on expiry.

The repo holds two independent projects, each with its own `package.json`, lockfile and Dockerfile:

- **`backend/`:** Node.js, Express 5, TypeScript, Drizzle ORM, PostgreSQL, Zod. A REST API under `/api`.
- **`frontend/`:** React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind. A single-page app.
- **Deploy:** `docker compose` runs three containers. `postgres` holds the data. `backend` serves the API. `frontend` is nginx: it serves the built app and proxies `/api` to the backend.

## Getting started

```bash
# Backend (terminal 1)
cd backend
cp .env.example .env               # set JWT_SECRET; DATABASE_URL points at local Postgres
docker compose up -d postgres      # (from the repo root) or use any Postgres
npm install
npm run db:migrate
npm run db:seed                    # optional sample certification types
npm run create-it -- "Full Name" it@company.com 'StrongPassword123!'   # first IT account
npm run dev                        # API on http://localhost:3000

# Frontend (terminal 2)
cd frontend
npm install
npm run dev                        # app on http://localhost:5173 (proxies /api → :3000)
```

**Backend** (`cd backend`):

| Script | |
|---|---|
| `npm run dev` / `npm start` | API in watch mode / production |
| `npm run typecheck` / `lint` / `test` | Checks. API tests need `TEST_DATABASE_URL` (see below) |
| `npm run db:generate` | Generate a migration after editing `src/db/schema/*` |
| `npm run db:migrate` | Apply pending migrations (also runs on container start) |
| `npm run create-it` / `create-admin` | Bootstrap an IT (or admin) account from the CLI; IT provisions everyone else |
| `npm run reset-2fa -- email` | Lock-out recovery: clear an IT account's 2FA so it re-enrols at next sign-in |
| `npm run db:seed` | Sample certification types |
| `npm run check-expiry` | Run the daily status refresh + reminder scan once, now |

**Frontend** (`cd frontend`): `npm run dev`, `build` (writes `dist/`), `typecheck`, `lint`.

**Production:**
- **CI** (`.github/workflows/ci-cd.yml`) runs every check on each pull request.
- **Images:** after a merge to `main`, CI builds the images and pushes them to GHCR
  (`ghcr.io/tacopola/dashboard-otcbc-{backend,frontend}`, tagged with the commit SHA and `latest`).
- **Deploy:** on the server, `./deploy.sh [sha]` updates the checkout, pulls the images CI built
  for that commit (so a commit whose checks failed can't be deployed), backs up, and restarts.
  Run it with an older SHA to roll back. With repository variable `AUTO_DEPLOY=true`, a
  self-hosted runner (label `dashboard`) runs it after you approve the `production` environment.
- **Backups:** `./backup.sh [label]` saves the database and the uploaded files to
  `backups/<label>/` (or `BACKUP_DIR/<label>/`): `manual` by default, `daily` from cron,
  `pre-deploy` from `deploy.sh`. The newest 30 in each folder are kept. Restore steps are in the script's header.
  Schedule it daily with cron and copy `backups/` off the server.
- **Local build:** `docker compose up -d --build` still builds everything from source.
- **HTTPS:** point the domain's DNS at the server, get a Let's Encrypt certificate with
  certbot (standalone, with hooks that stop/start the `frontend` container so renewals work),
  then set `DOMAIN=<domain>` and `CERTS_DIR=/etc/letsencrypt` in the root `.env`, and
  `COOKIE_SECURE=true` + `APP_URL=https://<domain>` in `backend/.env`. nginx then serves
  HTTPS, redirects HTTP to it, and sends HSTS. Without `DOMAIN` it serves plain HTTP.
- **Several apps on one server:** run a reverse proxy (e.g. Caddy) on ports 80/443 that routes
  each subdomain to its app and handles HTTPS. Here: no `DOMAIN`, `HTTP_PORT=127.0.0.1:8081`
  (and `HTTPS_PORT=127.0.0.1:8444` so 443 stays free), and `REAL_IP_FROM=172.16.0.0/12` so
  nginx trusts the visitor IP the proxy forwards (the sign-in rate limit is per visitor IP).

**Tests:** unit tests always run. The API integration tests in `backend/tests/` run only
when `TEST_DATABASE_URL` points at a **disposable, migrated** database. They create and
remove their own rows, and the reminder test marks due reminders as sent for every
record in that database. Never point it at production.

## Architecture

A modular monolith: one backend, organized by business domain, with the same layers
in every module.

```
HTTP → middleware (auth, upload) → routes → controller → service → repository → Drizzle → PostgreSQL
```

```
backend/
├── src/
│   ├── modules/
│   │   ├── auth/                    staff + IT sign-in, logout, current user
│   │   ├── users/                   account provisioning (IT only)
│   │   ├── audit/                   audit log of sign-ins and changes (IT only)
│   │   ├── employees/               people tracked, incl. work pass + passport (HR)
│   │   ├── employee-certificates/   certificate records per employee (HR)
│   │   ├── certification-types/     the catalog, table: certifications (Administrative)
│   │   ├── company-certificates/    certificates held by the company (Administrative)
│   │   ├── projects/                projects / sites + site stats (Administrative)
│   │   ├── equipment/               equipment / machines and their inspections (Administrative)
│   │   ├── procurement/             purchases by trade: architectural/structural/mechanical/electrical
│   │   ├── compliance/              read-only Overview / Renewals / All certificates
│   │   └── notifications/           daily cron, reminder emails, reminder log
│   ├── middleware/   auth (authenticate, requireRole), upload, error
│   ├── config/env.ts all environment variables, validated at startup
│   ├── db/           Drizzle client, schema/ (one file per table), migrations/
│   ├── lib/          errors, session (JWT), uploads, cert-expiry rules, validation helpers
│   ├── app.ts        Express app: middleware + route registration (API only)
│   └── server.ts     listen + start the cron
├── scripts/          migrate, seed, create-user (create-it / create-admin), check-expiry
└── tests/            API integration tests
frontend/src/
├── features/<domain>/  api.ts (fetch + query hooks), <Page>.tsx, components/
├── components/ui       shadcn primitives
├── components/shared   PageHeader, StatusBadge, ComplianceBar, skeletons
├── layouts/            AppLayout (session guard) + AppShell (sidebar)
├── lib/                api client, cn()
├── routes.tsx
└── main.tsx
```

Each module has `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts` and `*.schema.ts`:

- **Controllers** handle HTTP only: they parse params, query, and body with the module's Zod schema, call the service, and send the response.
- **Services** hold the business rules, such as computing expiry from validity months, rejecting duplicate emails, and returning 404 for missing records. They throw `AppError` subclasses (`lib/errors`) and never touch `req`/`res`.
- **Repositories** hold every Drizzle query and no business rules.
- **Cross-module calls:** a service may call another module's service, for example `certificationTypeService.resolveValidityMonths`. It may also read through another module's repository for simple lookups, such as checking that an employee exists.
- **Errors:** the error middleware turns any error into `{ "error": message }`.
  - Zod errors become 400 and also include `details`.
  - Unique-constraint violations become 409.
  - Anything unexpected becomes 500, and the message is hidden in production.

### Auth, roles and departments

The session is a JWT in an httpOnly `token` cookie (SameSite=Lax, 7 days). `authenticate`
guards every route except `/api/auth/*`, and on each request it loads the account from the
database. Deactivating an account or changing its role therefore takes effect immediately.
Each module declares its role rules in its routes file with `requireRole(...)`.

There are three roles and two sign-in pages:

- **`/login`, the main app:** for `admin` and `hr`. The sidebar has Overview, Calendar,
  the department tabs, and the Reminder log.
  - **HR** contains Employees, Office staff work passes, Worker work passes, Passports,
    Office staff certificates, Worker certificates, and Renewals (employee certificates,
    work passes, passports).
  - **Administrative** contains All certificates, Company certificates, Certification types,
    Projects & sites, Equipment / Machine, and Renewals (company certificates, equipment
    inspections). An employee can be assigned to several projects at once.
  - **Procurement** contains Architectural, Structural, Mechanical, and Electrical. Each is a
    purchase register (request → approved → ordered → delivered). Totals are in S$; an item
    is flagged late when it's still open after its required-by date.
- **`/it/login`, the IT portal:** for `it` only. It has an IT overview, User accounts
  (create, edit, deactivate/reactivate, reset password, delete), and the Audit log. IT
  accounts can't use the main app, and admin/HR accounts can't use the IT portal.

**Department access** is defined in one map, `DEPARTMENT_ROLES`, in
`backend/src/lib/departments.ts` (which enforces it) and `frontend/src/lib/departments.ts`
(which shows/hides tabs). Overview, Calendar, and the Reminder log only show departments
the role can access.

> **Temporary: combined staff view.** For the client demo, `admin` and `hr` both get
> every department. To restrict HR to the HR department, set `administrative: ["admin"]`
> (and `procurement` as agreed) in **both** files. The API tests read the same map, so
> they pass either way.

| | admin | hr | it |
|---|---|---|---|
| Overview, Calendar, Reminder log, HR, Administrative, Procurement | ✓ | ✓ (temporary, see above) | |
| User accounts, audit log | | | ✓ |

IT can't deactivate, delete, or change the role of its own account. Nobody can remove the
last active IT account.

Reminder emails go to every active admin and HR account. They cover employee and company
certificates, equipment inspections, work passes, and passports, and are sent at 30, 14, and
7 days before expiry and on expiry. Equipment, work passes and passports are renewed by
updating their date;
the reminder log is keyed by expiry date, so a renewal starts a fresh round of reminders.

### Security

- **IT two-factor sign-in.** `/it/login` asks for the password, then a 6-digit code from
  an authenticator app (Google or Microsoft Authenticator). The first sign-in shows a QR
  code to scan. Secrets are stored encrypted with a key derived from `JWT_SECRET`;
  rotating `JWT_SECRET` means IT re-enrols. Another IT account can **Reset 2FA** from User
  accounts. If every IT account is locked out, run `npm run reset-2fa -- email`.
- **Sign-in rate limit** (nginx): 10 attempts a minute per IP, with bursts of 5 allowed,
  on the password and 2FA-code endpoints. Past that, the endpoints return 429.
- **Security headers** (nginx, `frontend/nginx-security-headers.conf`): `nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, plus a
  Content-Security-Policy on the app's pages. The CSP is left off `/api` file downloads
  so the browser's PDF viewer still works.

### Employee profile, passports and calendar

- **Profile** (`/hr/employees/:id`, opened by clicking a name): details, sites, work pass
  (NRIC/FIN, work permit), passport, and every certificate. **Print / Save as PDF** uses the browser's print, which
  hides the sidebar and buttons.
- **Passports** (HR → Passports): number, nationality, issue and expiry dates. Expiry goes
  through the same rules (Renewals, Overview, reminder emails) as work passes.
- **Calendar** (`/calendar`): a month view of every expiry, inspection, and open
  procurement required-by date, filterable by type. Click a day to list its items.

### Excel import

**Import** on HR → Employees, the certificate tabs, and Administrative → Equipment /
Machine:
1. **Download template** gives the correct columns, an example row, and a "How to fill"
   sheet.
2. Upload the filled `.xlsx` and preview it.
3. Import. If any row has a problem, **nothing** is imported and the errors list the
   spreadsheet row numbers.

How rows are matched:
- Dates can be `YYYY-MM-DD`, `DD/MM/YYYY`, or real Excel dates.
- Choice columns (type, pass type, category) accept the labels shown in the app.
- Certificates are matched to employees and certification types **by name**. That's why
  employee names must be unique on import.
- Equipment is matched to sites **by project code**.

### Reports

Every table has row checkboxes and a **Download** button. It produces an Excel (`.xlsx`)
file of the ticked rows, or of everything currently shown (after filters) when nothing is
ticked. Workbooks are built in the browser (`frontend/src/lib/report.ts`, using
`write-excel-file`, loaded only when someone downloads). On **Projects & sites**, the
download is a project report with one sheet each for the projects, their workers,
the workers' certificates, equipment / machines, and procurement.

## API

All responses are JSON. Errors are always `{ "error": string, "details"?: [...] }`.

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/api/auth/login` | admin, hr | `{ email, password }` → user, sets cookie |
| POST | `/api/auth/it-login` | it | password → `{ step: "verify" }` or `{ step: "setup", qr, secret }` |
| POST | `/api/auth/it-login/verify` | it | `{ code }` (6 digits) → user, sets cookie |
| POST | `/api/auth/logout` | anyone | 204 |
| GET | `/api/auth/me` | signed in | current user, 401 if signed out/deactivated |
| GET/POST | `/api/users` | it | |
| PATCH/DELETE | `/api/users/:id` | it | PATCH: name, email, role |
| POST | `/api/users/:id/activate`, `/deactivate`, `/reset-password`, `/reset-2fa` | it | reset-password: `{ password }` |
| GET | `/api/audit-logs` | it | `?q=&action=<prefix>&limit=&offset=` → `{ entries, total }` |
| GET/POST | `/api/procurement` | procurement dept | `?category=architectural\|structural\|mechanical\|electrical`; items include `total`, `late` |
| PATCH/DELETE | `/api/procurement/:id` | procurement dept | status → `delivered` records today's date if none given |
| GET | `/api/procurement/summary` | procurement dept | `{ open, late, openValue }` for the Overview |
| GET | `/api/employees/:id` | HR dept | one employee (profile page) |
| POST | `/api/employees/import`, `/api/employee-certificates/import`, `/api/equipment/import` | as the module | `{ rows: [...] }`, max 2000; all-or-nothing |
| GET/POST | `/api/employees` | HR dept | `?type=office_staff\|worker`; includes `projects`, work pass, passport |
| PATCH/DELETE | `/api/employees/:id` | HR dept | delete cascades to certificate records |
| GET/POST | `/api/employee-certificates` | HR dept | `?employeeType=`; POST is multipart (`file` optional) |
| DELETE | `/api/employee-certificates/:id` | HR dept | |
| GET | `/api/employee-certificates/:id/file` | HR dept | download the uploaded file |
| GET | `/api/certification-types` | admin, hr | |
| POST/PATCH/DELETE | `/api/certification-types[/:id]` | Administrative dept | delete cascades to certificate records |
| GET/POST, DELETE | `/api/company-certificates[/:id]` | Administrative dept | POST is multipart |
| GET | `/api/company-certificates/:id/file` | Administrative dept | |
| GET | `/api/projects` | admin, hr | with headcount, non-compliant workers, equipment counts |
| POST/PATCH/DELETE | `/api/projects[/:id]` | Administrative dept | delete unassigns employees/equipment |
| POST, DELETE | `/api/projects/:id/employees[/:employeeId]` | Administrative dept | assign / remove a worker; POST body `{ employeeId }` |
| GET/POST, PATCH/DELETE | `/api/equipment[/:id]` | Administrative dept | POST/PATCH multipart (inspection certificate `file`) |
| GET | `/api/equipment/:id/file` | Administrative dept | |
| GET | `/api/compliance/summary` | admin, hr | Overview data, scoped by role |
| GET | `/api/compliance/items` | admin, hr | `?within=<days>&kinds=a,b`; scoped by role |
| GET | `/api/notifications/log` | admin, hr | reminders sent, scoped by role |
| GET | `/api/health` | anyone | liveness check |

Create returns 201, delete returns 204, and an unknown id returns 404. A certificate's
`expiryDate` and `status` are computed on the server and never accepted from the client.

## Database

Every schema change goes through Drizzle migrations in `backend/src/db/migrations`.
Edit `backend/src/db/schema/*`, run `npm run db:generate`, review the SQL, and commit it.
Containers apply pending migrations on start. Never change the production schema by hand.
