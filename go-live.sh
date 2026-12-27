#!/bin/bash
# Event stage, macOS only: one command to put the show on stage and the form online.
set -u
[ "$(uname)" = Darwin ] || { echo "go-live.sh only works on macOS. On other systems, see \"Event stage\" in README.md." >&2; exit 1; }
cd "$(dirname "$0")" || exit 1
APP=one-last-ship; LIVE="$PWD/.live"; mkdir -p "$LIVE"
STAGE=http://localhost:5173; DOOR=http://127.0.0.1:5174
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

say() { printf '\n\033[1;33m✦\033[0m %s\n' "$*"; }
die() { printf '\n\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }
code() { curl -s -m 8 -o /dev/null -w '%{http_code}' "$@" 2>/dev/null; }
# Ask Cloudflare's DNS directly: macOS can remember that a brand-new name "does not exist".
# Venue and phone networks drop the odd connection, so one failure is not "offline".
public_ok() { [ -n "$1" ] || return 1; for _ in 1 2 3; do [ "$(code --doh-url https://1.1.1.1/dns-query "$1/join")" = 200 ] && return 0; done; return 1; }
app_ok() { [ "$(code "$DOOR/join")" = 200 ] && [ "$(code "$STAGE/api/info")" = 200 ]; }
stars() { curl -s -m 5 "$STAGE/api/entries" | grep -o '"id":' | wc -l | tr -d ' '; }
lan_url() { local ip; ip=$(ipconfig getifaddr en0 || ipconfig getifaddr en1); [ -n "$ip" ] && echo "http://$ip:5174" || echo "$DOOR"; }
set_qr() { printf '%s' "$1" | docker exec -i "$APP" sh -c 'cat > /tmp/one-last-ship-url'; }
# Only ever stop processes this script started.
running() { local p; p=$(cat "$LIVE/$1.pid" 2>/dev/null) && [ -n "$p" ] && ps -o command= -p "$p" 2>/dev/null | grep -q "$2" && echo "$p"; }
end() { local p; p=$(running "$1" "$2") && kill "$p" 2>/dev/null; rm -f "$LIVE/$1.pid"; }

start_app() {
  say "Building the app"; docker build -q -t "$APP" . >/dev/null || die "The build failed. Run: docker build -t $APP ."
  docker stop "$APP" >/dev/null 2>&1; while docker ps -a --format '{{.Names}}' | grep -qx "$APP"; do sleep .5; done
  docker run -d --rm --name "$APP" -p 127.0.0.1:5173:5173 -p 5174:5174 -e PUBLIC_URL="$(lan_url)" "$APP" >/dev/null || die "The app could not start. Is something else using port 5173 or 5174?"
  for _ in $(seq 40); do app_ok && return; sleep .5; done; die "The app did not respond. Run: docker logs $APP"
}

start_tunnel() { # sets URL, or leaves it empty
  end tunnel cloudflared; URL=''; : > "$LIVE/tunnel.log"; rm -f "$LIVE/url"
  nohup cloudflared tunnel --config /dev/null --no-autoupdate --protocol http2 --url "$DOOR" >> "$LIVE/tunnel.log" 2>&1 &
  echo $! > "$LIVE/tunnel.pid"
  local found=''
  for _ in $(seq 60); do found=$(grep -oE 'https://[a-z0-9]+(-[a-z0-9]+)+\.trycloudflare\.com' "$LIVE/tunnel.log" | head -1); [ -n "$found" ] && break; sleep .5; done
  [ -n "$found" ] || { end tunnel cloudflared; return 1; }
  for _ in $(seq 30); do public_ok "$found" && { URL=$found; echo "$URL" > "$LIVE/url"; set_qr "$URL"; return 0; }; sleep 1; done
  end tunnel cloudflared; return 1
}

watch() { # background: heal the tunnel, keep the QR truthful
  local bad=0
  while sleep 10; do
    docker ps --format '{{.Names}}' 2>/dev/null | grep -qx "$APP" || continue
    if running tunnel cloudflared >/dev/null && public_ok "$(cat "$LIVE/url" 2>/dev/null)"; then bad=0; continue; fi
    bad=$((bad+1))
    # cloudflared reconnects by itself after a short drop and keeps its address, so give it a minute.
    if ! running tunnel cloudflared >/dev/null || [ $bad -ge 6 ]; then
      [ "$(code https://www.cloudflare.com/cdn-cgi/trace)" = 200 ] || continue
      echo "$(date '+%H:%M:%S') replacing the tunnel"; if start_tunnel; then echo "$(date '+%H:%M:%S') now $URL"; bad=0; else set_qr "$(lan_url)"; sleep 20; fi
    fi
  done
}

status() {
  local url; url=$(cat "$LIVE/url" 2>/dev/null)
  if app_ok; then echo "Stage:       running at $STAGE ($(stars) live stars)"; else echo "Stage:       not running"; fi
  if public_ok "$url"; then echo "Public form: $url/join"; else echo "Public form: offline"; fi
  echo "QR points to: $(curl -s -m 5 "$STAGE/api/info" | sed 's/.*"joinUrl":"\([^"]*\)".*/\1/')"
  running watch 'go-live.sh _watch' >/dev/null && echo "Watcher:     on" || echo "Watcher:     off"
}

confirm_loss() { local n; n=$(stars); [ "${n:-0}" -gt 0 ] || return 0; [ -t 0 ] || die "This would erase $n live stars. Run it yourself in a terminal to confirm."
  read -r -p "This erases $n live stars. Type yes to continue: " a; [ "$a" = yes ] || die "Cancelled. Nothing changed."; }
offline() { end watch 'go-live.sh _watch'; end awake caffeinate; end tunnel cloudflared; rm -f "$LIVE/url"; }

case "${1:-start}" in
  _watch) watch ;;
  status) status ;;
  offline) offline; app_ok && set_qr "$(lan_url)"; say "The public link is closed. The QR now works only on your own network."; status ;;
  stop) confirm_loss; offline; docker stop "$APP" >/dev/null 2>&1; say "Everything is stopped." ;;
  start|fresh)
    command -v docker >/dev/null || die "Install Docker Desktop first."
    if ! docker info >/dev/null 2>&1; then say "Starting Docker"; open -a Docker; for _ in $(seq 60); do docker info >/dev/null 2>&1 && break; sleep 2; done; docker info >/dev/null 2>&1 || die "Docker did not start."; fi
    if ! command -v cloudflared >/dev/null; then command -v brew >/dev/null || die "Install Homebrew, or cloudflared, first."; say "Installing cloudflared"; HOMEBREW_NO_AUTO_UPDATE=1 brew install cloudflared || die "cloudflared could not be installed."; fi
    if [ "${1:-start}" != fresh ] && app_ok; then say "The app is already running with $(stars) live stars. Keeping it."; else confirm_loss; start_app; fi
    end watch 'go-live.sh _watch'
    if running tunnel cloudflared >/dev/null && public_ok "$(cat "$LIVE/url" 2>/dev/null)"; then URL=$(cat "$LIVE/url"); set_qr "$URL"; say "The public link is already up"
    else say "Opening the public link"; start_tunnel || start_tunnel || { set_qr "$(lan_url)"; say "The public link could not start, so the QR uses your own network. Still trying in the background."; }; fi
    nohup "$PWD/go-live.sh" _watch >> "$LIVE/watch.log" 2>&1 & echo $! > "$LIVE/watch.pid"
    end awake caffeinate; nohup caffeinate -dims >/dev/null 2>&1 & echo $! > "$LIVE/awake.pid"
    say "Ready"; status; [ -n "${NO_OPEN:-}" ] || open "$STAGE" ;;
  *) echo "Usage: ./go-live.sh [start|status|offline|stop|fresh]"; exit 1 ;;
esac
