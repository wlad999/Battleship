# Battleship

A browser Battleship game. Play against the computer, a random opponent or a
friend online.

**[Play it live](https://battleship-2kb1.vercel.app/)**

![Online battle on a desktop](.github/screenshots/desktop.webp)

<img src=".github/screenshots/phone.webp" alt="Online battle on a phone" width="260">

## Features

- **Against the computer:** after a hit it looks for the rest of the ship.
  You choose how fast it fires.
- **Place your ships by hand:** drag a ship to move it, click or tap it to turn
  it. The ships in the way move aside.
- **Online:** play a random opponent or send a friend an invite link. No
  sign-up, and your nickname can be changed.
- **Connection lost?** Reload the page or come back within a minute, and the
  battle continues where it stopped. A battle against the computer survives a
  reload too.
- **No waiting forever:** every turn in an online game has a timer.
- **Surrender** at any moment of the battle.
- **Rematch** with the score kept between games.
- Sounds, animations, and a layout for both desktop and phone.

## How it works

- **Client:** Next.js 16, React 19, plain JS and SCSS, on Vercel.
- **Server:** Node with the `ws` library, on Render. All online games live in
  memory, there is no database.
- **The server is the referee.** It keeps both fleets and decides every shot.
  The browser gets only the results, and the opponent's surviving ships are
  revealed only after the game ends.
- Games against the computer run entirely in the browser.
- **Monitoring:** the server sends error alerts and usage stats to Telegram.
  Players can write to the author through a Telegram bot.
- **Tests:** client and server tests run in CI on every push and pull request,
  and two real browsers play online games against each other.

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
  index.js                starts and stops the server
  src/                    connections, lobby, matchmaking, rooms, battle, stats, Telegram bot, ...
  test/                   server tests (Node built-in test runner)

e2e/                      browser tests of online play (Playwright)

.github/workflows/ci.yml  CI: lint, tests and build on every push and PR
```

## Development

Client (from the repo root):

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # client and server
npm run format   # Prettier
npm test         # client tests (Vitest)
npm run test:e2e # two browsers play online (needs Chrome and server/ installed)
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
