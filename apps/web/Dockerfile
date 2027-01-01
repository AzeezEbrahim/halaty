# syntax=docker/dockerfile:1.7
#
# Halaty Next.js 16 web app — multi-stage build.
# Output: ~300 MB runtime image using Next.js standalone server.
#
# Build context: REPO ROOT (not apps/web/). Run from repo root:
#   docker build -f apps/web/Dockerfile -t halaty/web .
#
# Required build args (NEXT_PUBLIC_* are baked in at build time):
#   --build-arg NEXT_PUBLIC_SUPABASE_URL=...
#   --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY=...
#   --build-arg NEXT_PUBLIC_APP_URL=...
#   --build-arg NEXT_PUBLIC_WHOP_COMPANY_ID=...
#   --build-arg NEXT_PUBLIC_WHOP_PLAN_BASIC_MONTHLY=...
#   (etc. — see compose.prod.yml `args:` block)
#
# OHIF viewer is NOT rebuilt here anymore — we pull the prebuilt dist
# from the `halaty-ohif-base` image (built by .github/workflows/build-ohif-base.yml).
# Whoever bumps OHIF_BRANCH in apps/viewer/build.sh has to re-run that
# workflow to publish a fresh `halaty-ohif-base:<branch>` image and
# update OHIF_BASE_IMAGE below to match. The trade is an extra workflow
# in exchange for ~8–12 minutes off every halaty-web deploy.

ARG NODE_VERSION=22-alpine
# Pulled by the `ohif` stage below. Override via build-arg if the
# halaty-ohif-base tag changes.
ARG OHIF_BASE_IMAGE=ghcr.io/azeezebrahim/halaty-ohif-base:v3.9.2

# ── Stage 0: OHIF prebuilt dist — pulled from a separate image ────────
FROM ${OHIF_BASE_IMAGE} AS ohif

# ── Stage 1: Pruner — extract only the web app + its workspace deps ────
FROM node:${NODE_VERSION} AS pruner
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm dlx turbo@2.6.3 prune --scope=web --docker

# ── Stage 2: Builder — install deps, build OHIF, build Next.js ─────────
FROM node:${NODE_VERSION} AS builder
RUN corepack enable && \
    apk add --no-cache libc6-compat git bash yarn

WORKDIR /app

# Install pnpm deps from the pruned package.json files (better cache).
# The cache-mount keeps pnpm's content-addressed store across builds even
# when the layer cache misses — re-runs reuse already-downloaded
# tarballs instead of re-fetching them from npm. Saves ~1–2 min per build.
COPY --from=pruner /app/out/json/ .
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# Bring in the pruned source tree
COPY --from=pruner /app/out/full/ .

# Build args — inlined into the client bundle and Next.js config at build time
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_LIVEKIT_URL
ARG NEXT_PUBLIC_POSTHOG_KEY
ARG NEXT_PUBLIC_POSTHOG_HOST
ARG NEXT_PUBLIC_GA_MEASUREMENT_ID
ARG NEXT_PUBLIC_WHOP_COMPANY_ID
ARG NEXT_PUBLIC_WHOP_PLAN_BASIC_MONTHLY
ARG NEXT_PUBLIC_WHOP_PLAN_BASIC_YEARLY
ARG NEXT_PUBLIC_WHOP_PLAN_FAMILY_MONTHLY
ARG NEXT_PUBLIC_WHOP_PLAN_FAMILY_YEARLY
ARG NEXT_PUBLIC_WHOP_SANDBOX
ARG SENTRY_AUTH_TOKEN
ARG SENTRY_ORG
ARG SENTRY_PROJECT
ARG NEXT_PUBLIC_SENTRY_DSN
# Sentry release identifier (the git commit SHA, passed from CI). Lets the
# Sentry build plugin tag uploaded source maps + injected runtime release so
# errors are attributed to a specific deploy (enables resolve/regression).
ARG SENTRY_RELEASE

# Build-time placeholders for env vars that throw at module load if missing.
# Next.js's "Collecting page data" step LOADS each route to detect its config
# — module-level `if (!process.env.X) throw` checks fire here. Real values
# come from compose.prod.yml `environment:` block + Coolify env panel at runtime.
# Defaults match the docker-compose internal hostnames so they're at least correct.
ARG AI_SERVICE_URL=http://ai-v3-api:8000
ARG AI_SERVICE_API_KEY=build-time-placeholder
ARG LITELLM_URL=http://litellm:4000
ARG LITELLM_API_KEY=build-time-placeholder
ARG OPENAI_BASE_URL=https://api.openai.com/v1
ARG OPENAI_MODEL=gpt-4o-mini
ARG GLM_MODEL=glm-4-flash

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL \
    NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY \
    NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_LIVEKIT_URL=$NEXT_PUBLIC_LIVEKIT_URL \
    NEXT_PUBLIC_POSTHOG_KEY=$NEXT_PUBLIC_POSTHOG_KEY \
    NEXT_PUBLIC_POSTHOG_HOST=$NEXT_PUBLIC_POSTHOG_HOST \
    NEXT_PUBLIC_GA_MEASUREMENT_ID=$NEXT_PUBLIC_GA_MEASUREMENT_ID \
    NEXT_PUBLIC_WHOP_COMPANY_ID=$NEXT_PUBLIC_WHOP_COMPANY_ID \
    NEXT_PUBLIC_WHOP_PLAN_BASIC_MONTHLY=$NEXT_PUBLIC_WHOP_PLAN_BASIC_MONTHLY \
    NEXT_PUBLIC_WHOP_PLAN_BASIC_YEARLY=$NEXT_PUBLIC_WHOP_PLAN_BASIC_YEARLY \
    NEXT_PUBLIC_WHOP_PLAN_FAMILY_MONTHLY=$NEXT_PUBLIC_WHOP_PLAN_FAMILY_MONTHLY \
    NEXT_PUBLIC_WHOP_PLAN_FAMILY_YEARLY=$NEXT_PUBLIC_WHOP_PLAN_FAMILY_YEARLY \
    NEXT_PUBLIC_WHOP_SANDBOX=$NEXT_PUBLIC_WHOP_SANDBOX \
    SENTRY_AUTH_TOKEN=$SENTRY_AUTH_TOKEN \
    SENTRY_ORG=$SENTRY_ORG \
    SENTRY_PROJECT=$SENTRY_PROJECT \
    NEXT_PUBLIC_SENTRY_DSN=$NEXT_PUBLIC_SENTRY_DSN \
    SENTRY_RELEASE=$SENTRY_RELEASE \
    NEXT_TELEMETRY_DISABLED=1 \
    NODE_ENV=production \
    NEXT_OUTPUT_FILE_TRACING_ROOT=/app \
    NODE_OPTIONS="--max-old-space-size=8192" \
    AI_SERVICE_URL=$AI_SERVICE_URL \
    AI_SERVICE_API_KEY=$AI_SERVICE_API_KEY \
    LITELLM_URL=$LITELLM_URL \
    LITELLM_API_KEY=$LITELLM_API_KEY \
    OPENAI_BASE_URL=$OPENAI_BASE_URL \
    OPENAI_MODEL=$OPENAI_MODEL \
    GLM_MODEL=$GLM_MODEL

# Drop the prebuilt OHIF dist in place BEFORE running `pnpm build`. The
# `prebuild` lifecycle hook (apps/viewer/build.sh) detects the dist is
# already populated and short-circuits — see the early-exit guard at the
# top of build.sh. The COPY itself is ~30 MB and a few seconds.
COPY --from=ohif /ohif-dist /app/apps/web/public/ohif

# Builds: prebuild (no-op, dist already in place) → next build (standalone)
RUN pnpm dlx turbo@2.6.3 run build --filter=web

# ── Stage 3: Runner — minimal Next.js standalone runtime ────────────────
FROM node:${NODE_VERSION} AS runner
RUN apk add --no-cache libc6-compat tini && \
    addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

# Standalone server includes a minimal node_modules with only what's used.
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/web/public ./apps/web/public

USER nextjs
EXPOSE 3000

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
