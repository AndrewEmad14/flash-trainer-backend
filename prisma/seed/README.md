# Seed data

Fills a database with fake but realistic data, Laravel-style: fixed **dev accounts** you can
sign in with, plus **sample members** and sample rows for every table. Run it after migrating;
run it again whenever you like.

> **Dev and test databases only.** The dev accounts below have a public password. The seed
> refuses to run unless you opt in, and always refuses in production.

## Commands

| Command         | What it does                                                                       |
| --------------- | ---------------------------------------------------------------------------------- |
| `pnpm db:seed`  | Seeds `DATABASE_URL`. Safe to rerun (see [Running it again](#running-it-again)).   |
| `pnpm db:reset` | **Wipes** `DATABASE_URL`, reapplies every migration, then seeds. All data is lost. |

Both read `.env` (through `prisma.config.ts`). Prisma 7 never seeds on its own: `migrate dev`
and `migrate reset` don't run the seed, which is why `db:reset` calls it explicitly.

### Opting in

The seed only runs when **`ALLOW_DEV_SEED=true`** (exactly that value) and `NODE_ENV` isn't
`production`. Otherwise it stops before connecting and exits 1:

```
Refusing to seed: set ALLOW_DEV_SEED=true to allow seeding this database (dev only).
Refusing to seed: NODE_ENV=production (constitution "Seed Data").
```

`.env.example` sets `ALLOW_DEV_SEED=true` for your local database. Never set it in production.
The CLI (`index.ts`) doesn't load `.env` itself, so the opt-in comes only from the environment
the command was given.

## Dev accounts

Every dev account uses the same password: **`FlashTrainerDev1`**. Sign in with the email
or the username.

| Email                              | Username         | What you'll see                                            |
| ---------------------------------- | ---------------- | ---------------------------------------------------------- |
| `new@dev.flashtrainer.test`        | `dev_new`        | Just registered: not onboarded, no profile                 |
| `onboarded@dev.flashtrainer.test`  | `dev_onboarded`  | Onboarded with a full profile                              |
| `skipped@dev.flashtrainer.test`    | `dev_skipped`    | Onboarded but skipped every question                       |
| `unverified@dev.flashtrainer.test` | `dev_unverified` | Email not verified yet (a verification email is pending)   |
| `devices@dev.flashtrainer.test`    | `dev_devices`    | Signed in on three devices (session list, sign out others) |

The single source is [`src/dev/dev-accounts.ts`](../../src/dev/dev-accounts.ts). The Swagger
cheat sheet reads it too, and `test/e2e/seed.e2e-spec.ts` fails if this table drifts from it.
To change an account, edit that file and this table together.

`.test` is a reserved domain, so these addresses can't belong to anyone, and sign-up rejects
them while the email DNS check is on: nobody can register a dev account by hand.

## Sample members

20 members, `member01@seed.flashtrainer.test` … `member20@seed.flashtrainer.test` (usernames
`seed_member_01` … `seed_member_20`), with the **same password** as the dev accounts. About
half are onboarded with partly or fully answered profiles; some haven't verified their email;
some are signed in on one or two devices; a few have asked for a password reset.

There are also a valid, a used and an expired reset link (members 01–03) and a sign-in throttle
row for an unknown identifier, so every table has rows.

Seeded sessions and reset links have made-up token hashes: they show up in lists, but no
token can use them. To use an account, sign in.

## Running it again

| Data                                         | On every run                                                                                                       |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Dev accounts                                 | **Restored** to the table above, with their seeded sessions and emails. A lockout from wrong passwords is cleared. |
| Sample members                               | Created if missing; **never changed** if they exist.                                                               |
| Reset links, throttle row                    | Added if missing.                                                                                                  |
| Anything else (your accounts, real sign-ins) | **Never touched.**                                                                                                 |

So if you onboard `dev_new` while testing, the next `pnpm db:seed` puts it back to "just
registered". A real sign-in on a dev account stays signed in.

## How it works

| File                | Role                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`          | The CLI: guard, connect, seed, print a summary, exit code.                                                               |
| `seed-guard.ts`     | The opt-in / production check.                                                                                           |
| `seed-plan.ts`      | Builds **every** row from the seeded faker before reading the database.                                                  |
| `seed.ts`           | Writes the plan with the rules above, one transaction per account.                                                       |
| `seed.constants.ts` | Faker seed, reference date, counts, time offsets.                                                                        |
| `factories/`        | One factory per model: `buildUser`, `buildAuthSession`, `buildPasswordReset`, `buildEmailDispatch`, `buildLoginAttempt`. |

- **Deterministic:** the same code gives the same data on every machine (fixed faker seed and
  reference date, `@faker-js/faker` pinned exactly). Only password hashes and times relative
  to "now" differ, so a seeded session is always active and a reset link always valid or
  expired as designed.
- **Valid:** every value passes the API's own rules. Limits are imported from the code
  (`PROFILE_LIMITS`, `PASSWORD_RESET_TTL_MS`, `EMAIL_DISPATCH_LIMITS`, `LOGIN_FAILURE_POLICY`),
  never copied.

## Adding or changing a model

Constitution "Seed Data": a schema change isn't done until the seed covers it.

1. Add or update the factory in `factories/` (with its spec), drawing values from `seedFaker`
   and the API's own limits.
2. Use it in `seed-plan.ts` and write it in `seed.ts`.
3. Run `pnpm test -- prisma/seed` and `pnpm test:e2e -- seed`. CI's boot check seeds a fresh
   database twice, so a schema change that breaks the seed fails the build.

## Troubleshooting

| Output                                               | Fix                                                                   |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| `Refusing to seed: set ALLOW_DEV_SEED=true …`        | Add `ALLOW_DEV_SEED=true` to `.env`.                                  |
| `Seeding failed (P2021): The table … does not exist` | Run `pnpm prisma:deploy` (or `pnpm prisma:migrate`) first.            |
| `Seeding failed (ECONNREFUSED)`                      | Start the database (`docker compose up -d`) and check `DATABASE_URL`. |
| `db:reset` says it was invoked by an AI agent        | Prisma's guard: run `pnpm db:reset` yourself.                         |
