#!/usr/bin/env bash
# Publishes the public site to your own Cloudflare account. Run it again to publish changes; stars are kept.
# Works on macOS, Linux and WSL.
set -euo pipefail
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false
NAME=one-last-ship
CONFIG=wrangler.deploy.jsonc # generated below and ignored by git: wrangler.jsonc plus your own database id
wrangler() { npx --yes wrangler@4.177.0 "$@"; }

if wrangler whoami 2>&1 | grep -q 'not authenticated'; then echo "Log in to Cloudflare first:  npx wrangler@4.177.0 login"; exit 1; fi
[ -d node_modules ] || npm ci

find_db() {
  local list
  list=$(wrangler d1 list --json </dev/null) || { printf '%s\n' "$list" >&2; echo "Could not read your Cloudflare account. If your login has several accounts, choose one in .env (see .env.example)." >&2; return 1; }
  printf '%s' "$list" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const a=JSON.parse(s.slice(s.indexOf("[")));console.log(a.find(d=>d.name===process.argv[1])?.uuid??"")})' "$NAME"
}
id=$(find_db)
if [ -z "$id" ]; then echo "Creating the database…"; wrangler d1 create "$NAME" </dev/null >/dev/null; id=$(find_db); fi
[ -n "$id" ] || { echo "Could not find the new database."; exit 1; }
sed "s/\"database_id\": \"local\"/\"database_id\": \"$id\"/" wrangler.jsonc > "$CONFIG"
grep -qF "$id" "$CONFIG" || { echo "Could not write the database id to $CONFIG."; exit 1; }
wrangler d1 migrations apply "$NAME" --remote -c "$CONFIG" </dev/null

ship() { npm run -s build:public; wrangler deploy -c "$CONFIG" | tee .wrangler/deploy.log; }
mkdir -p .wrangler; ship
# Set on every publish, so the saved key also works after a rename or a change of account.
[ -f .host-key ] || (umask 077; node -e 'console.log(require("crypto").randomBytes(16).toString("hex"))' > .host-key)
wrangler secret put HOST_KEY -c "$CONFIG" < .host-key
url=$(grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' .wrangler/deploy.log | head -1 || true)
[ -n "$url" ] || { echo "Published, but no workers.dev address was found. Check Workers & Pages in the Cloudflare dashboard. Your host key is in .host-key."; exit 0; }
# Link previews need the full address, which is only known after the first publish.
if ! grep -qsF "$url" .env.public.local; then echo "VITE_SITE_URL=$url" > .env.public.local; ship; fi
echo; echo "Your sky:   $url"
echo "Host link:  $url/#host=$(cat .host-key)   (keep private: click a real person's portrait to remove it)"
