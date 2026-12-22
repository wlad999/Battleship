# Battleship

A browser Battleship game. Play against the computer, or against a friend
online over WebSockets.

- **Live:** https://battleship-2kb1.vercel.app/
- Client: Next.js 16 + React 19, plain JS and SCSS, deployed on Vercel.
- Server: a Node WebSocket server for online play, deployed on Render.

## Firework added especially for Viktoriia Adonina

Celebrate the victory in the game with a fireworks animation!

**Wishing you victory, Captain!**

## Project structure

```
src/                      Next.js client
  app/                    pages, layout, global styles
    components/           UI components (field, ship, controlPanel, onlinePanel, ...)
  gameLogic/              game rules (ship placement, shots, CPU strategy, game over)
  online/                 online board state and storage
  hooks/                  React hooks
    online/               online hooks (connection, queue, invite, battle, ...)
  audio/                  sound manager
  constants/              shared constants
  state/ utils/           helpers

server/                   WebSocket multiplayer server (own package.json)
  index.js                HTTP + WebSocket entry, connection limits, heartbeat
  src/                    lobby, matchmaking, rooms, battle, chat, stats, Telegram bot, ...
  test/                   server tests (Node built-in test runner)

.github/workflows/ci.yml  CI: lint, tests and build on every push and PR
```

The server owns both fleets and decides every shot; clients only receive
results, so the opponent's ships are never sent to the browser. Games against
the computer run entirely in the browser and never reach the server.

## Development

Client (from the repo root):

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint
npm test         # client tests (Vitest)
npm run build
```

Server (from `server/`):

```bash
cd server
npm install
npm run dev      # watch mode, ws://localhost:8080
npm test         # server tests
```

Online play is disabled unless the client knows where the server is. Set
`NEXT_PUBLIC_WS_URL` (for example `ws://localhost:8080` locally) to turn it on.

## Deployment

- **Client:** pushing to `main` deploys to production on Vercel. The Vercel
  env var `NEXT_PUBLIC_WS_URL` points to the production WebSocket server.
- **Server:** deployed on Render from the `server/` directory. Its settings
  (connection and rate limits, timeouts, allowed origins, optional nickname
  check) are environment variables; see `server/src/config.js` and
  `server/README.md`.

## Author

[wlad999](https://github.com/wlad999)
