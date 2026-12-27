#!/usr/bin/env bash
# Publishes the public site to your own Cloudflare account. Run it again to publish changes; stars are kept.
# Order: run the tests, update the database, upload the site, check that it answers. It stops at the first failure.
# Works on macOS, Linux and WSL.
set -euo pipefail
cd "$(dirname "$0")"
export WRANGLER_SEND_METRICS=false WRANGLER_HIDE_BANNER=true
NAME=one-last-ship
CONFIG=wrangler.deploy.jsonc # generated below and ignored by git: wrangler.jsonc plus your own database id
wrangler() { npx --yes wrangler@4.177.0 "$@"; }

if wrangler whoami 2>&1 | grep -q 'not authenticated'; then echo "Log in to Cloudflare first:  npx wrangler@4.177.0 login"; exit 1; fi
[ -d node_modules ] || npm ci
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then echo "Note: you have changes that are not committed. They will be published too."; fi

echo "Testing…"
npm test --silent > .test.log 2>&1 || { tail -60 .test.log; echo "Tests failed. Nothing was published."; exit 1; }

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

# Everything in dist-public and the Worker's code goes to Cloudflare. Stop if a value from .env or the host key is in there.
check_private() {
  rm -rf .wrangler/upload; wrangler deploy -c "$CONFIG" --dry-run --outdir .wrangler/upload >/dev/null
  node -e '
    const fs=require("fs"),path=require("path"),read=f=>fs.existsSync(f)?fs.readFileSync(f,"utf8"):"";
    const files=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(d,e.name)):[path.join(d,e.name)]);
    const secret=[["the host key",read(".host-key").trim()]];
    for(const line of read(".env").split("\n")){const m=/^\s*(?:export\s+)?(\w*(?:KEY|SECRET|TOKEN|PASSWORD|EMAIL|ACCOUNT|LINK)\w*)\s*=\s*["\x27]?([^"\x27\n]+)/.exec(line);if(m)secret.push([m[1],m[2].trim()]);}
    const sent=[...files("dist-public"),...files(".wrangler/upload")];let bad=0;
    for(const f of sent){const text=fs.readFileSync(f,"latin1");for(const [name,value] of secret)if(value.length>5&&text.includes(value)){console.error(`${f} contains ${name}`);bad=1;}
      if(/(^|\/)\.(env|host-key)|\.sql$/.test(f)){console.error(`${f} should not be published`);bad=1;}}
    if(bad){console.error("Private information would be uploaded. Nothing was published.");process.exit(1);}
    console.log(`Checked ${sent.length} files: no private values.`);'
}
ship() { npm run -s build:public; check_private; wrangler deploy -c "$CONFIG" | tee .wrangler/deploy.log; }
mkdir -p .wrangler; ship
# Set on every publish, so the saved key also works after a rename or a change of account.
[ -f .host-key ] || (umask 077; node -e 'console.log(require("crypto").randomBytes(16).toString("hex"))' > .host-key)
wrangler secret put HOST_KEY -c "$CONFIG" < .host-key
url=$(grep -oE 'https://[a-zA-Z0-9.-]+\.workers\.dev' .wrangler/deploy.log | head -1 || true)
[ -n "$url" ] || { echo "Published, but no workers.dev address was found. Check Workers & Pages in the Cloudflare dashboard. Your host key is in .host-key."; exit 0; }
# Link previews need the full address, which is only known after the first publish.
if ! grep -qsF "$url" .env.public.local; then echo "VITE_SITE_URL=$url" > .env.public.local; ship; fi
# A brand-new address can take a few minutes to start working.
for _ in $(seq 60); do curl -fsS -m 10 "$url/api/entries" 2>/dev/null | grep -q '"total"' && live=yes && break; sleep 5; done
[ -n "${live:-}" ] || { echo "Published, but $url is not answering yet. Try it again in a few minutes."; exit 1; }
echo; echo "Published and answering."; echo "Your sky:   $url"
echo "Host link:  $url/#host=$(cat .host-key)   (keep private: see reports, or click a real person's portrait to remove it)"
