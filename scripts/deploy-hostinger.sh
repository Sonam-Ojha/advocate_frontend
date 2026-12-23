#!/usr/bin/env bash
# =============================================================================
# deploy-hostinger.sh — builds the web app from a branch and publishes it on
# Hostinger shared / business hosting. Safe to run again for every update.
# =============================================================================
set -euo pipefail

SITE="${SITE:-advocatemate.risodev.com}"
API_URL="${API_URL:-https://api-advocate.risodev.com}"
REPO="${REPO:-https://github.com/Sonam-Ojha/advocate_frontend.git}"
BRANCH="${BRANCH:-main}"
MAIN_DOMAIN="${SITE#*.}"
if [[ -z "${WEB_ROOT:-}" ]]; then
  if [[ -d "$HOME/domains/$SITE" ]]; then WEB_ROOT="$HOME/domains/$SITE/public_html"
  else WEB_ROOT="$HOME/domains/$MAIN_DOMAIN/public_html/${SITE%%.*}"; fi
fi
DATA_DIR="${DATA_DIR:-$HOME/apps/$SITE}"
SRC_DIR="$DATA_DIR/advocate_frontend"

[[ -d "$WEB_ROOT" ]] || { echo "ERROR: web folder $WEB_ROOT not found; nothing was changed" >&2; exit 1; }
if ! command -v npm >/dev/null 2>&1; then PATH="${NODE_BIN:-/opt/alt/alt-nodejs22/root/usr/bin}:$PATH"; export PATH; fi
echo "Web folder: $WEB_ROOT   Node: $(node -v)"
mkdir -p "$DATA_DIR"

if [[ -d "$SRC_DIR/.git" ]]; then
  git -C "$SRC_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$SRC_DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  git clone --depth 1 --branch "$BRANCH" "$REPO" "$SRC_DIR"
fi
cd "$SRC_DIR"
# Shared hosting allows few threads per account; the native build tools start one per CPU core otherwise.
export RAYON_NUM_THREADS=2 TOKIO_WORKER_THREADS=2 UV_THREADPOOL_SIZE=2
npm ci --no-audit --no-fund
export VITE_API_BASE_URL="$API_URL" VITE_API_VERSION=v1 VITE_DEFAULT_LOCALE=en
export VITE_APP_NAME="${VITE_APP_NAME:-AdvocateMate}" VITE_COMPANY_NAME="${VITE_COMPANY_NAME:-RisoDev}"
npx vite build
[[ -s dist/index.html ]] || { echo "ERROR: the build has no index.html; the site was not changed" >&2; exit 1; }

cat > dist/.htaccess <<'HTACCESS'
DirectoryIndex index.html
Options -Indexes
<IfModule mod_rewrite.c>
RewriteEngine On
RewriteBase /
RewriteRule ^index\.html$ - [L]
# A missing asset is a real 404, never the app page.
RewriteRule ^assets/ - [L]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ index.html [L]
</IfModule>
<IfModule mod_headers.c>
<FilesMatch "\.html$">
Header set Cache-Control "no-cache"
</FilesMatch>
</IfModule>
HTACCESS

# Hostinger's "Coming soon" page is kept outside the site.
if [[ -f "$WEB_ROOT/default.php" ]]; then mv "$WEB_ROOT/default.php" "$DATA_DIR/default.php.old"; fi
# Assets first, index.html last; older assets stay so that open tabs keep working.
mkdir -p "$WEB_ROOT/assets"
cp -r dist/assets/. "$WEB_ROOT/assets/"
find dist -maxdepth 1 -type f ! -name index.html -exec cp {} "$WEB_ROOT/" \;
cp dist/index.html "$WEB_ROOT/index.html"
echo "FRONTEND DEPLOYED: commit $(git rev-parse --short HEAD) at https://$SITE"
