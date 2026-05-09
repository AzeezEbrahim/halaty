#!/usr/bin/env bash
#
# Build OHIF Viewer v3 and copy the output to apps/web/public/ohif/
#
# Usage:
#   cd apps/viewer && bash build.sh
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OHIF_DIR="$SCRIPT_DIR/.ohif-source"
OUTPUT_DIR="$SCRIPT_DIR/../web/public/ohif"
OHIF_BRANCH="v3.9.2"  # Pin to a stable release tag

echo "==> OHIF Viewer Build Script"
echo "    Source: $OHIF_DIR"
echo "    Output: $OUTPUT_DIR"

# Short-circuit only when the dist came from `halaty-ohif-base` — which
# leaves a `.from-halaty-base` marker file (see apps/viewer/Dockerfile).
# In CI this skips 8–12 min of clone + yarn install + lerna build per
# halaty-web deploy. Local devs who ran `pnpm build` previously have a
# dist without the marker, so they keep getting normal rebuilds when
# they edit `apps/viewer/config/halaty.js` or bump `OHIF_BRANCH`.
if [ -f "$OUTPUT_DIR/.from-halaty-base" ]; then
  echo "==> OHIF dist sourced from halaty-ohif-base image — skipping build."
  echo "    (Bump OHIF_BRANCH and rerun the 'Build OHIF base image' workflow to refresh.)"
  exit 0
fi

# Clone OHIF if not present
if [ ! -d "$OHIF_DIR" ]; then
  echo "==> Cloning OHIF Viewer ($OHIF_BRANCH)..."
  git clone --depth 1 --branch "$OHIF_BRANCH" \
    https://github.com/OHIF/Viewers.git "$OHIF_DIR"
else
  echo "==> OHIF source already exists, skipping clone."
fi

# Install dependencies
# --production=false forces installing devDependencies (including lerna, which OHIF's
# build script needs). Required because our Docker build sets NODE_ENV=production at
# the builder env level for the downstream Next.js build.
echo "==> Installing OHIF dependencies..."
cd "$OHIF_DIR"
yarn install --frozen-lockfile --production=false

# Copy our custom config
echo "==> Applying Halaty config..."
cp "$SCRIPT_DIR/config/halaty.js" "$OHIF_DIR/platform/app/public/config/halaty.js"

# Build with our config
echo "==> Building OHIF..."
APP_CONFIG=config/halaty.js PUBLIC_URL=/ohif/ yarn run build

# Copy build output
echo "==> Copying build artifacts to $OUTPUT_DIR..."
rm -rf "$OUTPUT_DIR"
mkdir -p "$OUTPUT_DIR"
cp -r "$OHIF_DIR/platform/app/dist/"* "$OUTPUT_DIR/"

# Replace any base href references with /ohif/
if [ -f "$OUTPUT_DIR/index.html" ]; then
  sed -i.bak 's|<base href="[^"]*"|<base href="/ohif/"|g' "$OUTPUT_DIR/index.html"
  rm -f "$OUTPUT_DIR/index.html.bak"
fi

# Overwrite app-config.js with our custom config (ensures it's always up-to-date)
echo "==> Writing Halaty app-config.js..."
cp "$SCRIPT_DIR/config/halaty.js" "$OUTPUT_DIR/app-config.js"

# Copy Halaty theme CSS
echo "==> Applying Halaty theme CSS..."
cp "$SCRIPT_DIR/config/halaty-theme.css" "$OUTPUT_DIR/halaty-theme.css"

# Apply Halaty customizations to index.html
if [ -f "$OUTPUT_DIR/index.html" ]; then
  BUILD_TS=$(date +%s)

  # 1. Add theme CSS link after the last stylesheet
  sed -i.bak 's|rel="stylesheet"></head>|rel="stylesheet"><link href="/ohif/halaty-theme.css" rel="stylesheet"></head>|' "$OUTPUT_DIR/index.html"
  rm -f "$OUTPUT_DIR/index.html.bak"

  # 2. Cache-bust app-config.js
  sed -i.bak "s|src=\"/ohif/app-config.js\"|src=\"/ohif/app-config.js?v=${BUILD_TS}\"|" "$OUTPUT_DIR/index.html"
  rm -f "$OUTPUT_DIR/index.html.bak"

  # 3. Disable service worker (stale SW cache breaks app-config.js patches)
  sed -i.bak 's|<script[^>]*src="/ohif/init-service-worker.js"[^>]*></script>|<!-- SW disabled: stale cache breaks app-config.js patches -->|' "$OUTPUT_DIR/index.html"
  rm -f "$OUTPUT_DIR/index.html.bak"

  # 4. Add SW unregistration + PUBLIC_URL in the early script block
  sed -i.bak "s|window.PUBLIC_URL = '/ohif/';</script>|window.PUBLIC_URL = '/ohif/';if('serviceWorker' in navigator){navigator.serviceWorker.getRegistrations().then(function(r){for(var i=0;i<r.length;i++){if(r[i].scope.indexOf('/ohif')!==-1)r[i].unregister()}})}</script>|" "$OUTPUT_DIR/index.html"
  rm -f "$OUTPUT_DIR/index.html.bak"

  echo "    Applied: theme CSS, cache-bust v=${BUILD_TS}, SW disabled"
fi

echo "==> Done! OHIF viewer built at $OUTPUT_DIR"
echo "    Start the Next.js dev server and navigate to /ohif/"
