# Dev server image for Google Cloud Run (003 US2, T031).
# Two stages: "build" has every dependency and compiles the app; "runtime" gets only the compiled
# app and production dependencies, so the image is small (cheaper to store, faster to start).
# Migrations and the seed are NOT run here: the deploy workflow runs them before deploying.

ARG NODE_VERSION=26
# Must match "packageManager" in package.json (checked by src/config/deploy-config.spec.ts).
ARG PNPM_VERSION=12.23.0

# ---------- build ----------
FROM node:${NODE_VERSION}-slim AS build
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app

# Dependencies first, so this layer is reused while only source code changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY prisma ./prisma
COPY prisma.config.ts tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
# prisma generate only reads the schema; this placeholder URL is never connected to.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm prisma:generate \
  && pnpm build

# Production dependencies only. --ignore-scripts skips "prepare: husky" (a dev tool);
# argon2 ships prebuilt binaries, checked by the smoke test below.
RUN rm -rf node_modules \
  && pnpm install --frozen-lockfile --prod --ignore-scripts \
  && node -e "require('argon2').hash('smoke-test').then(() => console.log('argon2 ok'))"

# ---------- runtime ----------
FROM node:${NODE_VERSION}-slim AS runtime
WORKDIR /app
# The official image's unprivileged user: the app never runs as root.
USER node
COPY --chown=node:node --from=build /app/package.json ./
COPY --chown=node:node --from=build /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/dist ./dist
# Cloud Run sets PORT (8080 by default); the app reads it. EXPOSE only documents it.
EXPOSE 8080
CMD ["node", "dist/main"]
