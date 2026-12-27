# One Last Ship

A 3D sky of the things people shipped. Add one thing you made, it becomes a star, and a glowing ship flies from constellation to constellation to introduce the people behind them.

**Live example: https://one-last-ship.one-last-ship.workers.dev**

![A glowing ship on a night sea, under a spiral galaxy](public/og.jpg)

It was made for "One Last Ship", a Codex community meetup held at a planetarium in Bengaluru in December 2026. It is a personal project, not affiliated with OpenAI. It's built with [Three.js](https://threejs.org), TypeScript and Vite, and comes in two versions that share the same show:

| | Public site | Event stage |
| --- | --- | --- |
| For | Anyone on the internet | A projector in a room, with a host |
| Runs on | Cloudflare Workers and D1 (the free plan is enough) | One computer |
| Stars are kept | In a database, until removed | In memory, until the app stops |
| Works on | macOS, Linux, or Windows with WSL | Any system. The one-command script is macOS only |

## Requirements

- Node.js 22.19 or newer
- For publishing: a Cloudflare account, and `curl`
- For `go-live.sh`: macOS, Docker Desktop, and Homebrew or `cloudflared`

```sh
git clone https://github.com/meselfsyam/one-last-ship.git
cd one-last-ship
npm ci
```

## Public site

Run it locally, with a local database and no Cloudflare account:

```sh
npm run dev:public
```

Then open http://localhost:8787. The QR code points to `localhost`, so phones can only use it once the site is published.

Publish it to your own Cloudflare account, or publish later changes. Stars are kept:

```sh
npx wrangler@4.177.0 login
./publish.sh
```

The script runs the tests, updates the database, uploads the site, checks that it answers, and prints your address and a private host link. It stops at the first failure, so nothing is published if a test fails. There is no CI: publishing is always this one command. A new address can take a few minutes to start working. If your Cloudflare account has never used Workers, open **Workers & Pages** in the dashboard once first, so that it has a `workers.dev` subdomain. If your login has several accounts, choose one in `.env`; `.env.example` shows how.

Back up every star and photo, after your first publish:

```sh
npx wrangler@4.177.0 d1 export one-last-ship --remote -c wrangler.deploy.jsonc --output stars-backup.sql
```

How it behaves:

- On a computer, "Add your star" shows a QR code. When the form is sent from the phone, the computer flies to the new star. On a phone, the form opens directly.
- **Nothing is moderated before it appears.** Most web addresses are refused, each network can add about 8 stars a minute, and the sky holds 8,000 stars.
- The database keeps what people typed, their photo and the time, but no IP addresses. Cloudflare keeps the Worker's error messages, but its log of every request is turned off in `wrangler.jsonc`.
- Visitors can report a star. Open the host link and choose **Reports** to keep or remove what was reported. Nobody is notified, so check it from time to time.
- To remove any other star, open the host link and click that person's portrait. People can also remove their own star from the browser they added it with. The host key is saved in `.host-key`, which git ignores. Publishing from another copy without that file makes a new key, and the old host link stops working.
- Photos can be up to 15 MB. They are cropped and shrunk in the browser to about 40 KB, and the server refuses anything over 60 KB.
- Real people come first, in random order. The made-up examples disappear once a visitor has loaded 24 real stars.

## Event stage

```sh
npm run dev
```

Open http://localhost:5173 on the computer connected to the projector. People on the same network can scan the QR code to open the form. This is a development server that everyone on the network can reach, including its controls, so only use it on a network you trust.

If phones can't open the QR code's address, the app picked the wrong network. Set the address yourself: `PUBLIC_URL=http://<your-ip>:5173 npm run dev`.

### Going online at an event (macOS)

`go-live.sh` runs the stage in Docker and puts only the form online, through a free Cloudflare quick tunnel. No Cloudflare account is needed.

```sh
./go-live.sh          # start everything, or repair it. Safe to run again: submissions are kept
./go-live.sh status   # current public link and health
./go-live.sh offline  # close the public link; the QR code then works on the local network only
./go-live.sh stop     # stop everything. This erases all submissions
./go-live.sh fresh    # rebuild after code changes and restart. This erases all submissions
```

It installs `cloudflared` with Homebrew if it's missing, checks that the link works, opens the stage and keeps the computer awake. If the tunnel dies, it is replaced and the QR code updates itself, so ask people to scan again if an old link stops working.

- Port `5173` is the stage. It can only be reached from the computer running it.
- Port `5174` is what phones reach. It serves the form and accepts submissions, nothing else.
- Submissions pass through Cloudflare. There is room for 450.
- Quick tunnels have no uptime guarantee. If one can't start, the QR code uses the local network address.

### Controls

The stage runs by itself, and these keys let a host steer it:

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
| **U** | Bring back everyone hidden in this browser |

Most of these also work on the public site, where they only affect the visitor's own screen.

Nothing is moderated here either. Click a portrait to hide that person in this browser.

## The show

The ship waits in the harbour, lifts off, and jumps at light speed from one constellation to the next. On some jumps it passes an asteroid belt, a ringed planet, a black hole or an ice world. Each constellation first appears in the distance, then opens up to introduce up to four people (two on tall screens, one on small phones) with a picture, a name, a funny line and what they shipped.

Whoever has been shown least goes next, and real people go ahead of the 25 fictional examples. Real stars are gold and examples are blue. People without a photo get an illustrated portrait. The show lowers its resolution by itself on slower computers.

## Make it your own

- **Words:** the title, place, year and form text are in `src/main.ts` and `index.html`; the captions during the show are in `src/stage.ts`.
- **Example people:** the `demo` list in `src/main.ts`. They are fictional.
- **Constellation names and sights:** `names` and `SIGHTS` in `src/stage.ts`.
- **Link preview picture:** `public/og.jpg`. The title, place and year are part of the picture.
- **Name on Cloudflare:** replace `one-last-ship` in `wrangler.jsonc`, `publish.sh` and the `dev:public` script in `package.json`. Do this before your first publish: a new name starts with an empty sky.

## Where things are

| Path | What it is |
| --- | --- |
| `src/main.ts` | Page, form and photo shrinking |
| `src/stage.ts` | The show: scenes, camera, stars and profiles |
| `src/world.ts`, `src/cosmos.ts` | Scenery: harbour, ship, galaxy, planets, black hole, asteroids |
| `src/portrait.ts` | Illustrated portraits |
| `worker/`, `migrations/`, `wrangler.jsonc` | Public site: API, database and Cloudflare settings |
| `vite.config.ts` | Event stage: its small in-memory API |
| `test/` | Tests for the public site's API. Run them with `npm test` |
| `publish.sh`, `go-live.sh`, `Dockerfile` | Publishing the public site, and running an event |

## Licence

Public domain, under the [Unlicense](LICENSE): do anything you like with it, no credit needed. One exception: the small noise function in `src/world.ts` is by Inigo Quilez, under the MIT licence included there.
