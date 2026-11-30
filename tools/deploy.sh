#!/bin/sh
# Builds the app with the public keys from ~/.config/binome/env and publishes it on GitHub Pages (branch gh-pages).
set -e
cd "$(dirname "$0")/.."
. "$HOME/.config/binome/env"
export VITE_SUPABASE_URL="$SUPABASE_URL" VITE_SUPABASE_ANON_KEY="$SUPABASE_ANON_KEY" VITE_VAPID_PUBLIC_KEY="$VAPID_PUBLIC_KEY"
TZ=Europe/Paris npx vitest run
# add the change to the in-app history (unless this exact title is already the latest)
if [ -n "${1:-}" ]; then
  node -e '
    const fs = require("fs"); const f = "src/lib/changelog.json"; const l = JSON.parse(fs.readFileSync(f, "utf8"));
    const title = process.argv[1]; const t = title.charAt(0).toUpperCase() + title.slice(1);
    if (!l.length || l[0].title !== t) { l.unshift({ date: new Date().toISOString().slice(0, 10), title: t, details: [] }); fs.writeFileSync(f, JSON.stringify(l, null, 2) + "\n");
      require("child_process").execSync("git add src/lib/changelog.json && git -c user.name=Claude commit -q -m \"Historique : " + t.replace(/"/g, "") + "\" && git push -q", { stdio: "inherit" }); }
  ' "$1"
fi
# a version number for every release: date + commit
export BINOME_BUILT_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
export BINOME_BUILD="$(date -u +%Y%m%d%H%M%S)-$(git rev-parse --short HEAD)"
BINOME_BASE=/binome/ npm run build
printf '{"build":"%s","builtAt":"%s","note":"%s"}\n' "$BINOME_BUILD" "$BINOME_BUILT_AT" "$(printf '%s' "${1:-}" | sed 's/"/\\"/g')" > dist/version.json
touch dist/.nojekyll
cd dist
git init -q -b gh-pages
git add -A
git -c user.name="Binôme" -c user.email="binome@users.noreply.github.com" commit -q -m "Mise en ligne"
git push -q -f "$(cd .. && git remote get-url origin)" gh-pages
rm -rf .git
cd ..
echo "En ligne : https://yxng-bxrdy.github.io/binome/ (version $BINOME_BUILD)"
# tell both phones, with what changed (first argument), once GitHub Pages serves it
if [ -n "${1:-}" ]; then
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
    curl -s "https://yxng-bxrdy.github.io/binome/version.json?ts=$(date +%s)" | grep -q "$BINOME_BUILD" && break
    sleep 10
  done
  TZ=Europe/Paris node tools/binome.ts maj "$1"
fi
