# Snabbb Platform — Local Development Setup

> Complete guide to spinning up the full Snabbb + MR.BUR stack locally.
> Estimated time: 30–45 minutes on first run.

---

## Stack Overview

| Service | Local URL | Purpose |
|---|---|---|
| React App (Snabbb) | http://localhost:3000 | Frontend |
| Cloudflare Worker | http://localhost:8787 | API gateway |
| Odoo 18 | http://localhost:8069 | Auth + Backend |
| Supabase API | http://127.0.0.1:54321 | Mini app data |
| Supabase Studio | http://127.0.0.1:54323 | DB management |
| Mailpit (email) | http://127.0.0.1:54324 | Catch all emails |

---

## Prerequisites

Install these on every developer machine before starting:

### 1. Docker Desktop
- Download from https://www.docker.com/products/docker-desktop
- Windows Home users: Enable WSL2 backend (Settings → General → Use WSL2 based engine)
- Enable WSL Integration: Settings → Resources → WSL Integration → enable Ubuntu
- Minimum: 8GB RAM allocated to Docker

### 2. WSL2 (Windows only)
```powershell
# Run as Administrator
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
# Restart PC, then:
wsl --set-default-version 2
wsl --update
```

### 3. Node.js + pnpm
```bash
# Install Node 18+
node -v   # must be 18+

# Enable pnpm
corepack enable
pnpm -v   # must be 9+
```

### 4. Wrangler (Cloudflare Worker CLI)
```bash
# Already included as dev dependency in apps/worker
# No global install needed
```

---

## Step 1 — Clone the Repo

```bash
git clone <your-repo-url> localDev
cd localDev
pnpm install
```

---

## Step 2 — Environment Files

### 2a. Web app `.env.local`
```bash
cp apps/web/.env.example apps/web/.env.local
```

Edit `apps/web/.env.local`:
```bash
VITE_ODOO_DB=odoo-db
VITE_ODOO_DEFAULT_COMPANY_ID=1
```

### 2b. Worker `.dev.vars`
```bash
cp apps/worker/.dev.vars.example apps/worker/.dev.vars
```

Edit `apps/worker/.dev.vars` — fill in ALL values:
```bash
# Odoo (local Docker container)
ODOO_URL=http://localhost:8069
ODOO_DATABASE=odoo-db
ODOO_SERVICE_USERNAME=local-service-user
ODOO_SERVICE_PASSWORD=local-only-password
ODOO_SSO_API_KEY=my-sso-secret-123
ODOO_DEFAULT_COMPANY_ID=1

# Supabase — get these from: pnpm supabase status (after Step 4)
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_ANON_KEY=           # fill after Step 4
SUPABASE_SERVICE_ROLE_KEY=   # fill after Step 4
SUPABASE_JWT_SECRET=super-secret-jwt-token-with-at-least-32-characters-long

# Worker config
SESSION_SECRET=local-dev-session-secret-min-32-chars
WEB_ORIGIN=http://localhost:3000
APP_JWT_SECRET=local-app-jwt-secret-min-32-chars-long
SNABBB_REWARD_API_KEY=local-dummy
SNABBB_API_KEY=local-dummy
```

> ⚠️ SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY must be filled after starting Supabase in Step 4.

---

## Step 3 — Start Odoo + PostgreSQL

```bash
# From project root
pnpm dev:odoo
# or directly:
docker compose -f infra/docker-compose.local.yml up -d
```

Wait ~60 seconds for first startup, then:

### 3a. Create the Odoo database
1. Go to http://localhost:8069/web/database/manager
2. Click **Create Database**
3. Fill in:
   - Database Name: `odoo-db`
   - Email: `admin@local.com`
   - Password: `admin`
   - Language: English
   - Country: Malaysia
4. Click **Create** and wait ~2 minutes

### 3b. Configure Odoo mail server (for local email testing)
After the DB is created, connect Odoo to the Supabase Inbucket SMTP container.

First connect Odoo to Supabase's Docker network:
```bash
docker network connect supabase_network_localDev infra-odoo-1
```

Then update the mail server:
```bash
docker exec infra-odoo-db-1 psql -U odoo -d odoo-db -c "
UPDATE ir_mail_server 
SET smtp_host='supabase_inbucket_localDev', smtp_port=1025, smtp_encryption='none', smtp_user=NULL, smtp_pass=NULL
WHERE active=true;

-- If no mail server exists, insert one:
INSERT INTO ir_mail_server (name, smtp_host, smtp_port, smtp_encryption, active)
SELECT 'Local Mailpit', 'supabase_inbucket_localDev', 1025, 'none', true
WHERE NOT EXISTS (SELECT 1 FROM ir_mail_server WHERE active=true);"
```

### 3c. Set Odoo config parameters
```bash
docker exec infra-odoo-db-1 psql -U odoo -d odoo-db -c "
-- Set frontend URL (used in verification emails)
UPDATE ir_config_parameter SET value='http://localhost:3000' WHERE key='web.base.url';

-- Set Snabbb app URL (used in email verification button)
INSERT INTO ir_config_parameter (key, value)
VALUES ('snabbb.app_url', 'http://localhost:3000')
ON CONFLICT (key) DO UPDATE SET value='http://localhost:3000';

-- Set SSO API key (must match ODOO_SSO_API_KEY in .dev.vars)
INSERT INTO ir_config_parameter (key, value)
VALUES ('sso.api_key', 'my-sso-secret-123')
ON CONFLICT (key) DO UPDATE SET value='my-sso-secret-123';"
```

### 3d. Install required Odoo addons
Go to http://localhost:8069/web → Apps → remove the "Apps" filter → install these in order:

1. `mrbur_local_fields` — stub fields for local dev (no heavy dependencies)
2. `auth_signup_email_verification` — email verification flow
3. `mrbur_sso_idp` — SSO + user creation API

> To install: search the module name → click Install → wait for completion before installing the next one.

### 3e. Reset admin password
```bash
docker exec infra-odoo-1 odoo shell -d odoo-db --no-http << 'EOF'
env['res.users'].search([('login','=','odoo')]).write({'password':'admin123'})
env.cr.commit()
exit()
EOF
```

Or via the DB directly:
```bash
docker exec infra-odoo-1 odoo -d odoo-db --stop-after-init -u base
```

Admin login: `odoo` / `admin123` at http://localhost:8069/web

---

## Step 4 — Start Supabase

```bash
# Initialize (first time only)
pnpm supabase init

# Start all Supabase services
pnpm supabase start
```

First run pulls Docker images — takes 3–5 minutes.

### 4a. Get Supabase keys
```bash
pnpm supabase status
```

Copy the **Publishable** and **Secret** keys into `apps/worker/.dev.vars`:
```bash
SUPABASE_ANON_KEY=sb_publishable_...
SUPABASE_SERVICE_ROLE_KEY=sb_secret_...
```

> ⚠️ These are NEW format keys (Supabase CLI v2). Generate HS256 JWT keys instead for admin API compatibility:

```bash
node -e "
const crypto = require('crypto');
const secret = 'super-secret-jwt-token-with-at-least-32-characters-long';
function base64url(obj) { return Buffer.from(JSON.stringify(obj)).toString('base64url'); }
async function sign(payload) {
  const header = base64url({ alg: 'HS256', typ: 'JWT' });
  const body = base64url(payload);
  const sig = crypto.createHmac('sha256', secret).update(header + '.' + body).digest('base64url');
  return header + '.' + body + '.' + sig;
}
const now = Math.floor(Date.now() / 1000);
sign({ role: 'anon', iss: 'supabase', iat: now, exp: now + 10*365*24*3600 }).then(t => console.log('ANON KEY:', t));
sign({ role: 'service_role', iss: 'supabase', iat: now, exp: now + 10*365*24*3600 }).then(t => console.log('SERVICE ROLE KEY:', t));
"
```

Use the generated keys in `.dev.vars`.

### 4b. Run database migrations
```bash
pnpm supabase db reset
```

This applies all migrations in `supabase/migrations/` and seeds from `supabase/seed.sql`.

---

## Step 5 — Start the Apps

```bash
# Start everything (React + Worker)
pnpm dev

# Or separately:
pnpm dev:web      # React on :3000
pnpm dev:worker   # Worker on :8787
```

Expected output:
```
[WEB]    VITE v6.x  ready in 300ms
[WEB]    → Local:   http://localhost:3000/
[WORKER] ⛅️ wrangler 4.x
[WORKER] Ready on http://127.0.0.1:8787
```

---

## Step 6 — Verify Everything Works

### Test Odoo login
```bash
# PowerShell
Invoke-RestMethod -Uri "http://localhost:8069/web/session/authenticate" `
  -Method POST `
  -Headers @{ "Content-Type" = "application/json" } `
  -Body '{"jsonrpc":"2.0","method":"call","params":{"db":"odoo-db","login":"odoo","password":"admin123"},"id":1}'
```
Expected: `uid` in response.

### Test Worker
```bash
Invoke-RestMethod -Uri "http://127.0.0.1:8787/api/auth/create-user" `
  -Method POST `
  -Headers @{ "Content-Type" = "application/json" } `
  -Body '{"email":"test@test.com","password":"test123","name":"Test","phone":"0123456789","position":"Periodontist"}'
```
Expected: `ok: true` with Supabase user data.

### Test signup via UI
1. Open http://localhost:3000/signup
2. Fill in the form and submit
3. Check Mailpit at http://127.0.0.1:54324 for verification email
4. Click "Verify Email Address" — should redirect to localhost:3000

---

## Daily Workflow

```bash
# Start infrastructure (Odoo + Supabase)
pnpm dev:infra

# Start apps (React + Worker)
pnpm dev

# Stop everything
pnpm stop
```

---

## Troubleshooting

### Docker engine not starting (Windows)
```powershell
# Enable WSL2
dism.exe /online /enable-feature /featurename:Microsoft-Windows-Subsystem-Linux /all /norestart
dism.exe /online /enable-feature /featurename:VirtualMachinePlatform /all /norestart
# Restart PC, then:
wsl --set-default-version 2
wsl --update
```

### pnpm workspace packages not found
```bash
# Verify workspace packages are registered
pnpm ls -r --depth 0
# Should show: snabbb-platform, web, worker

# If missing, check package.json names:
# apps/web/package.json → "name": "web"
# apps/worker/package.json → "name": "worker"
pnpm install
```

### Odoo "Database not found" error
```bash
# Check what databases exist
docker exec infra-odoo-db-1 psql -U odoo -d postgres -c "\l"
# Use the name shown in ODOO_DATABASE in .dev.vars
```

### Supabase "bad_jwt" error
The `sb_publishable_` and `sb_secret_` keys from `pnpm supabase status` are EC-signed.
Generate HS256 keys instead using the Node.js script in Step 4a.

### Worker not picking up .dev.vars changes
```bash
# Kill and restart wrangler
cd apps/worker
npx wrangler dev
```

### Odoo login page 500 error
A module upgrade likely failed. Check logs and restart:
```bash
docker logs infra-odoo-1 --tail 30
docker restart infra-odoo-1
# If column missing, run module upgrade:
docker exec infra-odoo-1 odoo -d odoo-db --stop-after-init -u mrbur_local_fields
docker restart infra-odoo-1
```

### Email verification link goes to app.snabbb.com
Set the config parameters in Step 3c, then restart Odoo:
```bash
docker restart infra-odoo-1
```

### Odoo container can't send emails
Connect Odoo to Supabase's network:
```bash
docker network connect supabase_network_localDev infra-odoo-1
```

---

## Things That Are Different in Local Dev

| Feature | Production | Local Dev |
|---|---|---|
| Auth emails | Real email delivery | Mailpit at :54324 |
| Email links | app.snabbb.com | localhost:3000 |
| Odoo company | MR.BUR (M) SDN. BHD. (id=2) | My Company (id=1) |
| Supabase | supabase.co cloud | Local Docker |
| Worker | Cloudflare edge | Wrangler local |
| SSO cookies | .snabbb.com domain | localhost only |

---

## What Does NOT Sync Automatically

These require manual setup on each new machine or fresh DB:

1. **Odoo database** — must be created fresh (Step 3a)
2. **Odoo config parameters** — must be set manually (Step 3c)
3. **Odoo mail server** — must be configured (Step 3b)
4. **Odoo addons** — must be installed manually (Step 3d)
5. **Supabase JWT keys** — must be generated per machine (Step 4a)
6. **Docker network connection** — must be run after every `docker compose up` (Step 3b)

---

## File Structure

```
localDev/
├── apps/
│   ├── web/                    ← React + Vite (Snabbb frontend)
│   │   ├── .env.example        ← commit this
│   │   └── .env.local          ← never commit (gitignored)
│   └── worker/                 ← Cloudflare Worker
│       ├── .dev.vars.example   ← commit this
│       ├── .dev.vars           ← never commit (gitignored)
│       └── wrangler.jsonc
├── infra/
│   └── docker-compose.local.yml
├── services/
│   └── odoo/
│       ├── addons/             ← custom Odoo modules
│       ├── config/
│       │   └── odoo.conf
│       └── Dockerfile
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   └── seed.sql
└── package.json
```

---

## Onboarding Checklist

- [ ] Docker Desktop installed and running
- [ ] WSL2 enabled (Windows only)
- [ ] Node 18+ and pnpm installed
- [ ] Repo cloned and `pnpm install` run
- [ ] `apps/web/.env.local` created and filled
- [ ] `apps/worker/.dev.vars` created and filled
- [ ] Odoo started (`pnpm dev:odoo`)
- [ ] Odoo database `odoo-db` created
- [ ] Odoo mail server configured
- [ ] Odoo config parameters set
- [ ] Odoo addons installed
- [ ] Supabase started (`pnpm supabase start`)
- [ ] Supabase JWT keys generated and added to `.dev.vars`
- [ ] Supabase migrations run (`pnpm supabase db reset`)
- [ ] Docker network connected (Odoo ↔ Supabase)
- [ ] `pnpm dev` runs without errors
- [ ] Signup flow tested end-to-end
- [ ] Verification email received in Mailpit
