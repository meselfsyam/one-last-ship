# One Last Ship

**Live: https://one-last-ship.one-last-ship.workers.dev**

A local, projector-friendly planetarium show made from the room's 2026 builds.

This is a single Vite app with a small in-process API, not a monorepo.

## Run it

```sh
npm install
npm run dev
```

Open `http://localhost:5173` on the stage computer. Attendees on the same Wi-Fi can scan the QR shown on stage; it opens `/join`. The stage polls the app's local `/api/entries` endpoint every 1.6 seconds and animates new opted-in submissions. Entries live in memory and clear when the server stops.

## Go live at an event

```sh
./go-live.sh          # start everything, or repair it. Safe to run again: submissions are kept
./go-live.sh status   # current public link and health
./go-live.sh offline  # close the public link, keep the show and hotspot/Wi-Fi QR
./go-live.sh stop     # stop everything. This erases all submissions
./go-live.sh fresh    # rebuild after code changes and restart. This erases all submissions
```

It needs Docker Desktop and Homebrew. It builds and starts the app, opens a free Cloudflare quick tunnel, puts the public address in the QR code, checks the link works, opens the stage, and keeps the Mac awake. A background watcher replaces the tunnel if it dies and the QR updates itself within seconds, so ask people to scan the screen again if an old link stops working.

- `http://localhost:5173` is the stage. It is only reachable from this computer.
- Port `5174` is what phones reach, through the tunnel or the local network. It serves the form and accepts submissions, nothing else.
- Submissions pass through Cloudflare, and live in the container's memory until it stops. They are limited to 450 in total.
- Quick tunnels have no uptime guarantee. If the tunnel cannot start, the QR falls back to the local network address.

## The show

It runs by itself. The ship of light waits in the harbour with the QR code, lifts off, and jumps at light speed from one constellation to the next. On the way it drops out of light speed for a flyby: an asteroid belt, a ringed planet, a black hole or an ice world, in turn. The whole constellation first appears in the distance, then the ship flies in and it opens up. Each stop introduces up to four people with a picture, name, funny line, and what they shipped. After six stops it returns to the harbour, then sets off again.

Whoever has been shown least goes next, and live submissions go ahead of the 25 fictional seeded personas. Live stars are gold and seeded ones are blue. A submission made during the voyage shows a gold meteor and a notice, and joins one of the next constellations.

| Key | What it does |
| --- | --- |
| **1** | Harbour. Reopens submissions and restarts the loop |
| **2** | Hush. Dims the sky and closes submissions |
| **3** | Voyage. Constellation after constellation, without returning to harbour |
| **4** | Matches. Pairs people by need and offer, then resumes the voyage |
| **5** | Finale. The ship rises over the city with fireworks |
| **Space** | Hold on the current stop, or sail on |
| **→** | Skip to the next stop |
| **R** | Restart the current scene |

Photos are optional. They are cropped and shrunk on the phone and held in memory with the entry. Nothing is moderated before it appears: **click a portrait to hide that person** on this browser, and press **U** to bring everyone hidden back. People without a photo get an illustrated portrait.

There is no AI component, API key, or external service. Constellation names come from a local dictionary. Three.js and the fonts are bundled locally. The stage lowers its resolution automatically if the computer cannot keep up.

## Public version (free, on Cloudflare)

Anyone can open the site, add a star and share a link to it. On a computer, "Add your star" shows a QR code for the phone, and the computer flies to the star once it is sent.

- Try it on this Mac: `npm run dev:public`, then http://localhost:8787
- Put it online or publish changes: `npx wrangler login` once, then `./publish.sh`
- Remove a star: use the host link that `publish.sh` prints, then click the portrait. People can also remove their own star from the browser they added it with.
- Photos: up to 15 MB to pick, shrunk on the device to about 40 KB. The server refuses anything over 60 KB.
- Real people come first in random order. The made-up examples disappear once a visitor's sky has 24 real stars.

The code is in `worker/`, `migrations/` and `wrangler.jsonc`. The event version (`go-live.sh`) still works separately.
