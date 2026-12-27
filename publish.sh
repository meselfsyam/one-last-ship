#!/bin/bash
# Puts the public sky online on Cloudflare's free plan. Run it again to publish changes; stars are kept.
set -euo pipefail
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false
W="npx --yes wrangler@4.177.0"
if $W whoami 2>&1 | grep -q 'not authenticated'; then echo "Log in to Cloudflare first:  npx wrangler login"; exit 1; fi
[ -d node_modules ] || npm install

if grep -q '"database_id": "local"' wrangler.jsonc; then
  find_db() { $W d1 list --json </dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s.slice(s.indexOf("[")));console.log(a.find(d=>d.name==="one-last-ship")?.uuid??"")})'; }
  id=$(find_db)
  if [ -z "$id" ]; then echo "Creating the database…"; $W d1 create one-last-ship </dev/null >/dev/null; id=$(find_db); fi
  [ -n "$id" ] || { echo "Could not find the new database."; exit 1; }
  sed -i '' "s/\"database_id\": \"local\"/\"database_id\": \"$id\"/" wrangler.jsonc
fi
$W d1 migrations apply one-last-ship --remote </dev/null

ship() { npm run -s build:public; $W deploy | tee .wrangler/deploy.log; }
mkdir -p .wrangler; ship
url=$(grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' .wrangler/deploy.log | head -1)
# Link previews need the full address, which is only known after the first publish.
if [ -n "$url" ] && ! grep -qsF "$url" .env.public.local; then echo "VITE_SITE_URL=$url" > .env.public.local; ship; fi
if [ ! -f .host-key ]; then
  (umask 077; openssl rand -hex 16 > .host-key.new)
  $W secret put HOST_KEY < .host-key.new; mv .host-key.new .host-key
fi
echo; echo "Your sky:   $url"
echo "Host link:  $url/#host=$(cat .host-key)   (keep private: click a real person's portrait to remove it)"
