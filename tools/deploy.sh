#!/bin/sh
# Builds the app with the public keys from ~/.config/binome/env and publishes it on GitHub Pages (branch gh-pages).
set -e
cd "$(dirname "$0")/.."
. "$HOME/.config/binome/env"
export VITE_SUPABASE_URL="$SUPABASE_URL" VITE_SUPABASE_ANON_KEY="$SUPABASE_ANON_KEY" VITE_VAPID_PUBLIC_KEY="$VAPID_PUBLIC_KEY"
TZ=Europe/Paris npx vitest run
BINOME_BASE=/binome/ npm run build
touch dist/.nojekyll
cd dist
git init -q -b gh-pages
git add -A
git -c user.name="Binôme" -c user.email="binome@users.noreply.github.com" commit -q -m "Mise en ligne"
git push -q -f "$(cd .. && git remote get-url origin)" gh-pages
rm -rf .git
echo "En ligne : https://yxng-bxrdy.github.io/binome/"
