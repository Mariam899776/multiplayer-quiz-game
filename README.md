# Quiz Duel

An online quiz game for friends. One player creates a room and shares a 4-letter code, friends join, and everyone answers the same questions at the same time. Correct answers score 100 points plus up to 50 for speed. The leaderboard shows after every question.

Live: https://quiz-duel-production.up.railway.app

The app also has an online **XO (tic-tac-toe)** game: the room creator plays X (black), the guest plays O (blue), with a win counter and rematch button. The question bank includes country flag questions.

There is also a real-time car game, **Friends Taxi** (`/cars/`): up to 4 friends drive Mercedes, BMW, Audi, Porsche, Lamborghini or Toyota (brand names as text only) around a city, pick up passengers and drop them at landmarks. Most deliveries in 150 seconds wins. The server runs the physics at 30 ticks per second and relays every car over a WebSocket (each device drives its own car so the controls are instant, with Server-Sent Events as a fallback). It is plain HTML canvas, served by the same Node server.

Built with **Flutter (Dart)** for the app and a small **Node.js** server for the game rooms.

![The live site](docs/screenshot.jpg)

## How it works

- `lib/` Flutter app (Arabic, right-to-left): home, lobby, question and results screens, plus an API client.
- `server/game.js` the game rules (rooms, scoring, timers). Pure functions, covered by tests.
- `server/index.js` a zero-dependency HTTP server with a small JSON API. The app polls the room state every ~0.8 seconds.
- `server/public/` the compiled Flutter web app, served by the same server, so one deploy runs everything.
- `server/cars.js` the car game rules and physics (covered by tests). The page is `server/public/cars/index.html`.
- `server/xo.js` the XO rules (turns, win and draw detection, rematch), covered by tests.
- `server/questions.js` the question bank (53 Arabic questions including 23 about flags, easy to extend).
- `server/store.js` where the question bank and the admin password are kept: a Postgres database when `DATABASE_URL` is set, the JSON files under `data/` otherwise.

## API

| Method | Path | What it does |
| --- | --- | --- |
| POST | `/api/rooms` | create a room `{name}` |
| POST | `/api/rooms/:code/join` | join a room `{name}` |
| POST | `/api/rooms/:code/start` | host starts `{playerId, rounds}` |
| POST | `/api/rooms/:code/answer` | submit an answer `{playerId, choice}` |
| GET | `/api/rooms/:code?playerId=` | current room state |
| POST | `/api/cars` | create a car room `{name}` |
| POST | `/api/cars/:code/join`, `/config`, `/input`, `/start` | join, pick color and car, steer, start |
| GET | `/api/cars/:code/stream?playerId=` | live state (SSE) |
| POST | `/api/xo` | create an XO room `{name}` |
| POST | `/api/xo/:code/join` | join as O `{name}` |
| POST | `/api/xo/:code/move` | play a cell `{playerId, cell}` (0 to 8) |
| POST | `/api/xo/:code/rematch` | start another round `{playerId}` |
| GET | `/api/xo/:code?playerId=` | current XO state |

## Admin dashboard

`/admin` is the question bank editor. It needs a password:

> **Note on the live build.** The deployment at quiz-duel-production.up.railway.app is older than this admin page: `/admin` there returns a 404, and so does `/api/admin/state`. The admin runs on a local copy — start the server as below and open http://localhost:3000/admin. Redeploying would put it online, but the Railway credit on this account is kept for another project, so the live build is left as it is.

```
cd server
ADMIN_PASSWORD=choose-a-password npm start
```

- If `ADMIN_PASSWORD` is not set, the first visit to `/admin` asks you to create a password once. That first password is only accepted together with the `ADMIN_SETUP_TOKEN` environment variable, unless the request comes from the machine itself (a clone run locally), so the first visitor from the internet cannot claim the page; the hash (PBKDF2-SHA256, 100k rounds, per-user salt) is stored in `server/data/admin.json`.
- Sign-in sets an HttpOnly session cookie for 8 hours. Five wrong passwords from the same IP locks sign-in for 10 minutes.
- Every admin API call is checked on the server, not in the page: `/api/admin/questions` returns 401 without a valid session.
- Edit the questions the game deals: write the question, give two to four choices, pick the correct one. Add, delete and reorder freely, then Save. The game reads the bank on every new round, so changes apply to the next game without a restart.
- The bank starts from the built-in list in `server/questions.js` and is copied to `server/data/questions.json` on first run. Delete that file to reset.

| Method | Path | What it does |
| --- | --- | --- |
| GET | `/api/admin/state` | is a password set, is this session signed in |
| POST | `/api/admin/login` | sign in `{password}` |
| POST | `/api/admin/logout` | clear the session |
| GET | `/api/admin/questions` | list the bank (auth required) |
| PUT | `/api/admin/questions` | replace the bank `{questions:[{q,c:[...],a}]}` (auth required, validated) |

## Run it locally

```
cd server
npm test
npm start          # http://localhost:3000 (serves the web app too)
```

To rebuild the web app after changing `lib/`:

```
flutter pub get
flutter test
flutter build web --release
# copy build/web into server/public
```

## Notes

Rooms live in memory and expire after 2 hours without activity, so a server restart clears them. Starting a game is limited to 20 per address every 10 minutes, so one script cannot fill the server with rooms. Players have no accounts. The only stored data is the admin password hash and the question bank, both in `server/data/` (git-ignored).

## Tests

```bash
cd server && npm test
flutter test
```

The server tests cover the game state machine and the cars mini game. The Flutter tests cover the models and the widgets.

## Architecture

![Architecture](docs/architecture.png)

## How this was built

I chose the idea, wrote the requirements and decided what shipped.
An AI assistant wrote a large part of the code with me, including most of the first drafts.
I reviewed every file, ran the app and the tests, and fixed what broke.
When something did not match what I wanted, I changed it or had it redone.
The limits above are things I ran into while testing, not guesses.
