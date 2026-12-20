# Flash Trainer: Backend

REST API for the Flash Trainer Flutter app. **NestJS 12** · **PostgreSQL 16** · **Prisma 7** ·
Node 26.

Feature **001 Authentication** is complete: registration, sign-in, sessions/devices, email
verification, password reset/change, push-token storage and account deletion.

## Prerequisites

- Node.js **26** (`.nvmrc`) and pnpm **12** (`npm i -g pnpm`)
- Docker (local Postgres)
- Optional: TruffleHog (`brew install trufflehog`) for the local pre-commit secret scan

## Getting started

```bash
pnpm install
cp .env.example .env              # then edit it (see "Configuration"); sets ALLOW_DEV_SEED=true
docker compose up -d              # Postgres: dev DB + e2e test DB
pnpm prisma:migrate               # apply migrations to the dev DB
pnpm db:seed                      # dev accounts + sample data (migrate never seeds)
pnpm start:dev                    # http://localhost:3000 (watch mode)
```

- Health: <http://localhost:3000/api/v1/health>
- Swagger: <http://localhost:3000/docs> (`SWAGGER_ENABLED=true`; never in production)
- Dev accounts (shared password, one per app state) and what the seed creates:
  [`prisma/seed/README.md`](prisma/seed/README.md). They're also listed in Swagger.

## Scripts

| Command                                        | What it does                                                                                |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm start:dev`                               | API in watch mode                                                                           |
| `pnpm build` / `pnpm start:prod`               | Compile to `dist/` / run the build                                                          |
| `pnpm lint` · `pnpm format` · `pnpm typecheck` | ESLint · Prettier · TypeScript                                                              |
| `pnpm test` / `pnpm test:cov`                  | Unit tests (gate: 90% lines, 85% branches)                                                  |
| `pnpm test:e2e`                                | End-to-end tests against the test DB (`TEST_DATABASE_URL`)                                  |
| `pnpm run ci`                                  | Lint, format, typecheck, build, unit tests with coverage, kill-switch tests                 |
| `pnpm test:ops`                                | Billing kill switch tests (`ops/billing-kill-switch`, `node --test`)                        |
| `pnpm openapi:generate`                        | Build and write `openapi.json`                                                              |
| `pnpm prisma:migrate` · `pnpm prisma studio`   | Migrations · browse the DB                                                                  |
| `pnpm db:seed` / `pnpm db:reset`               | Seed (safe to rerun) / wipe, migrate and seed. See [the seed README](prisma/seed/README.md) |

## Configuration

All variables are documented in `.env.example` and validated at startup (the app refuses to
boot on bad config). The important ones:

| Variable                                | Notes                                                               |
| --------------------------------------- | ------------------------------------------------------------------- |
| `DATABASE_URL` / `TEST_DATABASE_URL`    | Dev and e2e databases (match `docker-compose.yml`)                  |
| `JWT_ACCESS_SECRET`, `JWT_EMAIL_SECRET` | ≥32 chars, **different** from each other: `openssl rand -base64 48` |
| `APP_LINK_BASE_URL`                     | Base of links in emails (see below)                                 |
| `APP_DEEP_LINK_SCHEME`                  | App URL scheme, default `flashtrainer`                              |
| `MAIL_DRIVER`                           | `console` (log/capture) or `smtp` (real email)                      |
| `EMAIL_DNS_CHECK`                       | Reject emails whose domain can't receive mail (off in tests)        |
| `SWAGGER_ENABLED`                       | Must be `false` in production                                       |
| `ALLOW_DEV_SEED`                        | `true` lets `pnpm db:seed` run. Never set in production             |
| `TRUST_PROXY_HOPS`                      | Proxies in front of the app; `0` locally (see "Dev server")         |

### Sending real email with Gmail

1. Turn on **2-Step Verification** on the Google account.
2. Create an **App Password** (Google Account → Security → App passwords).
3. In `.env`:
   ```
   MAIL_DRIVER=smtp
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=you@gmail.com
   SMTP_PASS=<the 16-character App Password>
   MAIL_FROM="Flash Trainer <you@gmail.com>"
   ```
   Fine for development (~500 emails/day; may land in spam). Use a transactional provider
   before launch; only `.env` changes.

### Email links on an emulator or phone

Links in emails point to the backend's landing page, which opens the app via
`flashtrainer://verify-email?token=…` or `flashtrainer://reset-password?token=…`.

| Where the app runs      | `APP_LINK_BASE_URL`                                 |
| ----------------------- | --------------------------------------------------- |
| Android emulator        | `http://10.0.2.2:3000/api/v1/links`                 |
| Phone on the same Wi-Fi | `http://<your-computer's-LAN-IP>:3000/api/v1/links` |

Test a deep link without email:

```bash
adb shell am start -a android.intent.action.VIEW -d "flashtrainer://verify-email?token=<token>"
```

With `MAIL_DRIVER=console` in development, the full email (including the link) is printed in
the `pnpm start:dev` terminal.

## Dev server

A **non-official** server for the Flutter app to talk to while developing: fake data, the
public dev passwords from `prisma/seed/README.md`, Swagger on. Never put real data on it.

- **URL:** https://flash-trainer-dev-api-94318044261.europe-west1.run.app · API under
  `/api/v1` · Swagger at
  [`/docs`](https://flash-trainer-dev-api-94318044261.europe-west1.run.app/docs) (dev accounts
  at the end of the description and as examples on `POST /auth/login`).
- **Sleeps when idle** (0 instances). The first request after a quiet spell wakes it in a few
  seconds; the Neon database also sleeps and wakes in about a second. Data survives both.
  While both wake, the very first call can get a **503** (the health check's database test
  timed out once in testing); retry it.
- **Hosting:** Google Cloud Run (project `flash-trainer-dev`, region `europe-west1`, Belgium)
  and a free Neon Postgres project in Frankfurt (`aws-eu-central-1`). Neon has no Google Cloud
  region, so the two can't share one; the database round trip is about 13 ms.
- **Email is really sent**, from `cohort.hub.egypt@gmail.com` (a Gmail account used only for
  this) through Gmail's SMTP, so verification and reset links arrive in the inbox (check spam:
  it's a new sender). Gmail allows about 500 emails a day; past that, or if the account is
  flagged for spam, sending pauses. A failed send is logged and the request still succeeds, so
  a tester can ask for a new link. Anyone can register any address on this public server, so
  strangers could be sent verification emails; that risk is accepted (owner, 2026-12-20). If it
  happens, revoke the App Password (that account → Security → App passwords) and the server
  stops sending at once.

### How deploys work

Every push to `release/1.0` whose CI passes is deployed by
[`.github/workflows/deploy-dev.yml`](.github/workflows/deploy-dev.yml). It can also be run by
hand: **Actions → Deploy dev server → Run workflow** (on `release/1.0`).

```
CI green on a push to release/1.0
  → log in to Google (Workload Identity Federation: no stored key)
  → build the image (Dockerfile) and push it to Artifact Registry
  → prisma migrate deploy + seed, against Neon (once per deploy)
  → gcloud run deploy (switch traffic to the new image)
  → health check
```

- A broken build never touches the database, and if any step fails, **the previous version
  keeps serving**. The reason is in the run's log in the Actions tab; the app's own logs are in
  [Cloud Run → flash-trainer-dev-api → Logs](https://console.cloud.google.com/run/detail/europe-west1/flash-trainer-dev-api/logs?project=flash-trainer-dev).
- Migrations and the seed never run when the server wakes up. Every deploy restores the dev
  accounts (`prisma/seed/README.md`, "Running it again"); other data, like accounts you
  registered, stays.
- Only this workflow file, in this repository, on `release/1.0`, can log in to Google (the
  Workload Identity Federation condition below). Forks and pull requests can't deploy, and the
  workflow also refuses CI runs that weren't a push to `release/1.0`.
- Settings live in the workflow's `--set-env-vars` (plain values) and `--set-secrets` (Secret
  Manager). `src/config/deploy-config.spec.ts` checks them against `env.validation.ts`, and
  checks the cost limits below, so a typo fails CI instead of the deploy.

### Costs and limits

Set up to cost **$0**. Google's Free Trial ($300) runs until **2027-03-16**; nothing is charged
during it, and when it ends everything stops unless the account is upgraded.

| Resource                           | Setting                                      | Free allowance (per month)                      |
| ---------------------------------- | -------------------------------------------- | ----------------------------------------------- |
| Cloud Run                          | 0 to **1** instance, 1 vCPU, 512 MiB         | 180,000 vCPU-s, 360,000 GiB-s, 2M requests      |
|                                    | Request-based billing (`--cpu-throttling`)   | Only time spent handling requests counts        |
| Artifact Registry                  | Keeps the **last 2** images (cleanup policy) | 0.5 GB (~124 MB per image)                      |
| Secret Manager                     | 4 secrets, 1 version each                    | 6 active versions, 10,000 reads                 |
| Vulnerability scanning             | **Off** ($0.26 per image)                    | CI's `pnpm audit` covers dependencies           |
| Budget `flash-trainer-dev monthly` | **$1**, emails at 50 / 90 / 100 %            | Counts real charges, so silent during the trial |

A budget only warns. What actually stops spending is the **billing kill switch** below.

Pricing: [Cloud Run](https://cloud.google.com/run/pricing) ·
[regions and tiers](https://cloud.google.com/run/docs/locations) ·
[Artifact Registry](https://cloud.google.com/artifact-registry/pricing) ·
[Secret Manager](https://cloud.google.com/secret-manager/pricing). `europe-west1` is a Tier 1
(cheapest) region; list regions with `gcloud run regions list`.

### What exists in Google Cloud

No secret value is in this repository or in GitHub.

| What                    | Name                                                                                                          | Can do                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloud Run service       | `flash-trainer-dev-api`                                                                                       | Public (`allUsers` → Cloud Run Invoker, set by hand); the API's own sign-in protects data                                                                                              |
| Image repository        | `europe-west1-docker.pkg.dev/flash-trainer-dev/flash-trainer`                                                 |                                                                                                                                                                                        |
| Secrets                 | `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_EMAIL_SECRET`, `SMTP_PASS` (Gmail App Password) (`europe-west1`)    |                                                                                                                                                                                        |
| Runtime service account | `flash-trainer-run@flash-trainer-dev.iam.gserviceaccount.com`                                                 | Read the 4 secrets. Nothing else                                                                                                                                                       |
| Deploy service account  | `flash-trainer-deploy@flash-trainer-dev.iam.gserviceaccount.com`                                              | Push images, deploy (Cloud Run Developer), run the service as the runtime account, read `DATABASE_URL` (migrations). Can't read the JWT keys, delete images or make the service public |
| GitHub login (WIF)      | pool `github`, provider `flash-trainer-backend`                                                               | Lets `deploy-dev.yml` on `release/1.0` of this repository (by numeric repo and owner ID) become the deploy account                                                                     |
| Kill switch             | function `billing-kill-switch` (`europe-west1`), topic `billing-kill-switch`, account `billing-kill-switch@…` | Project Billing Manager on this project only: can unlink its billing account, nothing else                                                                                             |

### Billing kill switch

If the month's cost ever passes the $1 budget, billing is turned **off** for the project, which
stops everything in it (Google's
[Disable billing with notifications](https://cloud.google.com/billing/docs/how-to/disable-billing-with-notifications)).
The Neon database is outside Google and is unaffected.

```
budget "flash-trainer-dev monthly" ──(several times a day: cost so far)──► topic billing-kill-switch
  ──► function billing-kill-switch (ops/billing-kill-switch/)
        cost ≤ budget → log "Under budget, nothing to do"
        cost > budget → unlink the billing account (kill-switch.js, updateProjectBillingInfo)
```

- It counts cost **after credits**, so it never fires during the free trial; it guards against
  real charges once an account is upgraded.
- Google warns that disabling billing shuts down every resource and that some
  **might be irretrievably deleted**. Everything here can be rebuilt from this README.
- `DRY_RUN=true` only checks that it is allowed to disable billing and logs "WOULD disable";
  only the exact value `DRY_RUN=false` arms it. It is **armed**.
- Its code is unit-tested (`pnpm test:ops`, also in CI). On 2026-12-20 it was tested in Google in
  dry-run with a fake under-budget and over-budget message, then armed; the live "disable" was
  not triggered on purpose.

Check it's healthy (safe: an under-budget message), then read its log:

```bash
gcloud pubsub topics publish billing-kill-switch \
  --message='{"budgetDisplayName":"health check","costAmount":0,"budgetAmount":1}'
gcloud functions logs read billing-kill-switch --region=europe-west1 --limit=10
```

**Never publish a message with `costAmount` above `budgetAmount`** while it's armed: it would
really disable billing.

Redeploy after changing its code (from the repository root; use `DRY_RUN=true` to test first):

```bash
gcloud functions deploy billing-kill-switch --gen2 --region=europe-west1 --runtime=nodejs24 \
  --source=ops/billing-kill-switch --entry-point=stopBilling --trigger-topic=billing-kill-switch \
  --service-account=billing-kill-switch@flash-trainer-dev.iam.gserviceaccount.com \
  --trigger-service-account=billing-kill-switch@flash-trainer-dev.iam.gserviceaccount.com \
  --set-env-vars=TARGET_PROJECT=flash-trainer-dev,DRY_RUN=false --memory=256Mi --max-instances=1
```

**If it fired:** find out why first (Billing → Reports), then re-link the project to a billing
account with `gcloud billing projects link flash-trainer-dev --billing-account=<account ID>`
and run the deploy workflow. Recreate any secret that was lost ("Rotate a secret").

### Common changes

Run these with `gcloud` logged in as the project owner (`gcloud auth login`, then
`gcloud config set project flash-trainer-dev`).

**Rotate a secret** (e.g. a leaked JWT key, or a new Neon password). Add a version, deploy, then
destroy the old one: old versions still count towards the 6 free ones.

```bash
openssl rand -base64 48 | tr -d '\n' | gcloud secrets versions add JWT_ACCESS_SECRET --data-file=-
# Actions → Deploy dev server → Run workflow, then:
gcloud secrets versions list JWT_ACCESS_SECRET
gcloud secrets versions destroy 1 --secret=JWT_ACCESS_SECRET
```

For `DATABASE_URL`, pipe Neon's **direct** connection string instead (no `-pooler` in the
host, `sslmode=verify-full`), straight from the Neon CLI so it never shows on screen:

```bash
neon connection-string production --project-id <neon project> --database-name neondb \
  --role-name neondb_owner --ssl verify-full | tr -d '\n' \
  | gcloud secrets versions add DATABASE_URL --data-file=-
```

For `SMTP_PASS` (a new Gmail App Password), type it into a hidden prompt:

```bash
read -rs "?Gmail App Password: " P; echo
printf '%s' "$P" | tr -d ' ' | gcloud secrets versions add SMTP_PASS --data-file=-; unset P
```

**If the Neon password leaks**, reset it first (the new one is generated by Neon and never
shown; `neon connection-string` fetches it), then add the version above and deploy at once:
until then the server can't open new database connections.

```bash
neon roles reset-password neondb_owner --project-id <neon project> --branch production > /dev/null
```

Run these in a plain terminal: in zsh a leading `!` (as in Claude Code's prompt) negates the
first command, so `! date && neon … | gcloud …` silently skips everything after `date`.

**Deploy from a new release branch** (e.g. `release/2.0`): change `branches:` and the
`head_branch` check in `deploy-dev.yml`, and the branch in Google's login condition:

```bash
gcloud iam workload-identity-pools providers update-oidc flash-trainer-backend \
  --location=global --workload-identity-pool=github \
  --attribute-condition="assertion.repository_id == '1472404523' && assertion.repository_owner_id == '71901005' && assertion.ref == 'refs/heads/release/2.0' && assertion.workflow_ref.contains('/.github/workflows/deploy-dev.yml@')"
```

### Measuring `TRUST_PROXY_HOPS`

The number of proxies in front of the app decides which IP the rate limits see: too low and
every tester shares one limit, too high and anyone can fake their IP. On Cloud Run it is **1**
(measured 2026-12-20, research D8). Remeasure if the hosting changes.

The test reads the server's rate-limit counter (`x-ratelimit-remaining`, 10 sign-in attempts
per minute) from two networks within the same minute, so it doesn't depend on hitting a 429:

```bash
URL=https://flash-trainer-dev-api-94318044261.europe-west1.run.app/api/v1/auth/login
# A. From your laptop: 5 failed sign-ins, each forging a different X-Forwarded-For.
for i in 1 2 3 4 5; do
  curl -s -D - -o /dev/null -X POST "$URL" -H 'content-type: application/json' \
    -H "X-Forwarded-For: 203.0.113.$i" \
    -d "{\"identifier\":\"ghost$i@example.com\",\"password\":\"Wrong123\",\"deviceName\":\"hops\"}" \
    | grep -i x-ratelimit-remaining
done; date -u +%T
# B. In the same minute, once from another network (Google Cloud Shell works):
date -u +%T; curl -s -D - -o /dev/null -X POST "$URL" -H 'content-type: application/json' \
  -d '{"identifier":"ghost-b@example.com","password":"Wrong123","deviceName":"hops-b"}' \
  | grep -i x-ratelimit-remaining
```

| A           | B   | Meaning                                                               |
| ----------- | --- | --------------------------------------------------------------------- |
| `9 8 7 6 5` | `9` | ✅ Correct: forged values ignored, and each network has its own count |
| `9 9 9 9 9` | —   | Too high: the forged value is believed. Lower it                      |
| `9 8 7 6 5` | `4` | Too low: everyone shares one count. Raise it                          |

To try a value without a deploy:
`gcloud run services update flash-trainer-dev-api --region=europe-west1 --update-env-vars=TRUST_PROXY_HOPS=<n>`.
Then put the value that passes in `deploy-dev.yml` (the next deploy would overwrite it).

### If the database is lost

1. In Neon, create a new free project in Frankfurt (or reset the branch).
2. Store its **direct** connection string as a new `DATABASE_URL` version ("Rotate a secret"
   above; [Neon: Prisma](https://neon.com/docs/guides/prisma)).
3. Run the deploy (Actions → Deploy dev server → Run workflow). It migrates and seeds, so the
   dev accounts are back.
4. Destroy the old `DATABASE_URL` versions.

Rehearsed on 2026-12-20 (003 T038) with an empty `drill` database in the same Neon project:
the deploy rebuilt every table and the dev accounts in about 2 minutes (target: 15). The
server reads `DATABASE_URL:latest` each time an instance starts, so a new version is used by
the next instance even before the deploy: add it and deploy straight away.

To find a log line: `gcloud run services logs read flash-trainer-dev-api --region=europe-west1`
prints each line's `message`; for a search, use
`gcloud logging read 'resource.type="cloud_run_revision" AND jsonPayload.message:"<text>"'`.

## API conventions

- Base path `/api/v1`. Every JSON response uses one envelope:
  - success: `{ "success": true, "data": …, "meta": { "requestId", "timestamp" } }`
  - error: `{ "success": false, "error": { "statusCode", "code", "message", "details?" }, "meta": … }`
- Branch on `error.code` (catalogued in Swagger), never on `message`. `meta.requestId`
  matches the `X-Request-Id` header and the server logs.
- Auth: `Authorization: Bearer <accessToken>`. On `AUTH_TOKEN_EXPIRED`, call
  `POST /auth/refresh` **once** (serialise refreshes), then retry. Any other 401 → sign in.

## Project structure

```
src/
├── common/      # errors, envelope, filter, interceptor, guard, decorators, validators, logging
├── config/      # env validation + typed AppConfigService
├── prisma/      # PrismaService (Prisma 7 + pg adapter)
├── health/      # GET /api/v1/health
├── dev/         # dev-account constants + Swagger cheat sheet (non-production only)
└── modules/
    ├── auth/    # see src/modules/auth/README.md
    ├── users/   # see src/modules/users/README.md
    └── mail/    # see src/modules/mail/README.md
prisma/          # schema + migrations + seed (prisma/seed/README.md)
Dockerfile       # dev-server image (Cloud Run)
ops/billing-kill-switch/  # Cloud Run function that turns billing off past the budget
.github/workflows/  # ci.yml, deploy-dev.yml (dev server), scheduled secret scan
test/            # e2e suites + helpers
```

## Development workflow

- Features are specified and planned with [Spec Kit](https://github.com/github/spec-kit):
  spec → plan → tasks → implement. Feature 001 lives in `specs/001-user-auth/`.
- Project rules (API contract, naming, testing, CI) are in the constitution:
  `.specify/memory/constitution.md`.
- Commits follow Conventional Commits; the pre-commit hook runs lint, Prettier and a
  TruffleHog scan of staged files.
- CI (GitHub Actions) runs 9 blocking jobs: secret scan, install, lint/format, typecheck,
  build, unit + coverage, e2e (real Postgres), boot + OpenAPI check (migrate, seed twice,
  start, health: the same steps as a dev-server deploy), dependency audit.
- After CI passes on a push to `release/1.0`, `deploy-dev.yml` deploys the dev server (see
  "Dev server").

> Note: `specs/` and `.specify/` are currently git-ignored, so the spec and constitution exist
> only locally until that changes.
