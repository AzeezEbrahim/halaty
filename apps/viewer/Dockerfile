# syntax=docker/dockerfile:1.7
#
# OHIF base image — runs `apps/viewer/build.sh` once and freezes the
# result into a tiny final image (`COPY --from=ohif /ohif-dist`) that
# `apps/web/Dockerfile` consumes. Built by `.github/workflows/build-ohif-base.yml`,
# pushed to GHCR as `halaty-ohif-base:${OHIF_BRANCH}`.
#
# Why this image exists: cloning OHIF/Viewers + `yarn install --production=false`
# + lerna build adds 8–12 minutes to every halaty-web build, but OHIF is
# pinned to a stable tag (`OHIF_BRANCH` in build.sh) and changes only
# when we explicitly bump it.
#
# Build context: REPO ROOT (so we can keep build.sh's existing relative
# `../web/public/ohif` output path working without modification).
#   docker build -f apps/viewer/Dockerfile -t halaty-ohif-base:dev .

ARG NODE_VERSION=22-alpine

FROM node:${NODE_VERSION} AS builder
RUN apk add --no-cache git bash yarn

WORKDIR /build

# build.sh writes to `$SCRIPT_DIR/../web/public/ohif`. Mirror that layout
# so the script's relative path resolves inside the image.
COPY apps/viewer/ ./apps/viewer/
RUN mkdir -p /build/apps/web/public/ohif

# `--depth 1 --branch ${OHIF_BRANCH}` clone happens inside build.sh.
# `apps/viewer/.dockerignore` excludes the host's `.ohif-source/` so we
# don't ship a stale local checkout into the build context.
RUN cd apps/viewer && bash build.sh \
    && touch /build/apps/web/public/ohif/.from-halaty-base

# Final scratch-ish layer: just the dist. ~30 MB. Faster pull than a
# full Node image; nothing else is needed at consume time. The
# `.from-halaty-base` marker tells `apps/viewer/build.sh` that this
# dist came from us and is safe to skip rebuilding — without the
# marker, local devs running `pnpm build` still rebuild OHIF normally.
FROM alpine:3 AS final
COPY --from=builder /build/apps/web/public/ohif /ohif-dist
LABEL org.opencontainers.image.title="halaty-ohif-base"
LABEL org.opencontainers.image.description="OHIF Viewer prebuilt dist for halaty-web"
LABEL org.opencontainers.image.source="https://github.com/AzeezEbrahim/halaty"
