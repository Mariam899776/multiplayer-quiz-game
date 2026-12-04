# Quiz Duel (تحدي الأصحاب)

An online quiz game for friends. One player creates a room and shares a 4-letter code, friends join, and everyone answers the same questions at the same time. Correct answers score 100 points plus up to 50 for speed. The leaderboard shows after every question.

The app also has an online **XO (tic-tac-toe)** game: the room creator plays X (black), the guest plays O (blue), with a win counter and rematch button. The question bank includes country flag questions.

There is also a real-time car game, **Friends Taxi** (`/cars/`): up to 4 friends drive Mercedes, BMW, Audi, Porsche, Lamborghini or Toyota (brand names as text only) around a city, pick up passengers and drop them at landmarks. Most deliveries in 150 seconds wins. The server runs the physics at 30 ticks per second and relays every car over a WebSocket (each device drives its own car so the controls are instant, with Server-Sent Events as a fallback). It is plain HTML canvas, served by the same Node server.

Built with **Flutter (Dart)** for the app and a small **Node.js** server for the game rooms.

## How it works

- `lib/` Flutter app (Arabic, right-to-left): home, lobby, question and results screens, plus an API client.
- `server/game.js` the game rules (rooms, scoring, timers). Pure functions, covered by tests.
- `server/index.js` a zero-dependency HTTP server with a small JSON API. The app polls the room state every ~0.8 seconds.
- `server/public/` the compiled Flutter web app, served by the same server, so one deploy runs everything.
- `server/cars.js` the car game rules and physics (covered by tests). The page is `server/public/cars/index.html`.
- `server/xo.js` the XO rules (turns, win and draw detection, rematch), covered by tests.
- `server/questions.js` the question bank (53 Arabic questions including 23 about flags, easy to extend).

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

Rooms live in memory and expire after 2 hours without activity, so a server restart clears them. There are no accounts and no data is stored.
