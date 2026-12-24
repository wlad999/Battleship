# Battleship server

WebSocket server for online games. It keeps both fleets and decides every shot,
so a player never receives the opponent's ships until the game is over.
All state is in memory: a restart ends every game.

## Run

```bash
cd server
npm install
npm run dev     # restarts on file changes, ws://localhost:8080
npm start       # production
npm test        # unit tests + real games with two test clients
```

`GET /health` answers `ok` (used by the hosting health check).

## Settings (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 8080 | Port (Render sets it) |
| `ALLOWED_ORIGINS` | empty = all | Comma-separated sites allowed to connect |
| `RECONNECT_TIMEOUT_MS` | 60000 | Time to come back before the opponent wins |
| `INVITE_TIMEOUT_MS` | 1800000 | How long an invite link lives after its owner disconnects |
| `HEARTBEAT_INTERVAL_MS` | 10000 | Ping interval for dead connections |
| `PLACEMENT_TIMEOUT_MS` | 60000 | Time to place ships; then the client starts the battle itself |
| `PLACEMENT_GRACE_MS` | 5000 | Extra server wait, then it places missing fleets randomly |
| `TURN_TIMEOUT_MS` | 30000 | Time for one shot |
| `LAST_CHANCE_MS` | 30000 | "Last chance" after the turn time; then the shooter flees and loses |
| `CHAT_MAX_LENGTH` | 200 | Max chat message length |
| `CHAT_MIN_INTERVAL_MS` | 500 | Min pause between chat messages |
| `NICK_MAX_LENGTH` | 20 | Max nickname length |
| `CONFIRM_TIMEOUT_MS` | 15000 | Time for a queue player busy with the CPU to accept a match |
| `END_IDLE_TIMEOUT_MS` | 300000 | After a game ends, the room closes if nobody starts a new game |
| `MAX_CONNECTIONS` | 1000 | Max open connections on the whole server |
| `MAX_CONNECTIONS_PER_IP` | 30 | Max open connections from one IP |
| `MAX_MESSAGES_PER_SECOND` | 20 | More messages in one second close the connection |
| `MAX_REPORTS_PER_IP` | 5 | Client error reports (`POST /report`) accepted from one IP in 5 minutes |
| `HELLO_TIMEOUT_MS` | 10000 | A connection without "hello" in this time is closed |
| `CLIENT_IP_HEADER` | true-client-ip | Header with the real player IP behind the proxy (Cloudflare on Render) |
| `TELEGRAM_BOT_TOKEN` | empty = off | Telegram bot for error alerts and the contact bot |
| `TELEGRAM_CHAT_ID` | empty = off | Private channel for error alerts and usage summaries |
| `TELEGRAM_OWNER_ID` | empty = off | Who gets players' messages from the contact bot; send `/id` to the bot to see yours |
| `CONTACT_MAX_PER_MINUTE` | 5 | Messages one player can send to the contact bot per minute |
| `CONTACT_MAX_LENGTH` | 500 | Max length of a player's message to the contact bot |
| `GEMINI_API_KEY` | empty = off | Google AI Studio key; turns on the Gemini nickname check (any language) |
| `GEMINI_MODEL` | gemini-2.5-flash-lite | Gemini model for the nickname check |
| `GEMINI_TIMEOUT_MS` | 2000 | Wait for Gemini; after it the nickname is accepted |

## Nicknames

`src/nick.js` checks every nickname on the server:

1. Spaces are collapsed; max `NICK_MAX_LENGTH` characters.
2. Only Latin and Cyrillic letters, digits, space and `- _ .`.
3. Swear words: English, Russian (also in Latin letters) and Ukrainian via
   the `bad-words-next` package, plus a short list of words it misses
   (src/nick.js). Dots, dashes and digits instead of letters count too.
4. Only when `GEMINI_API_KEY` is set: Gemini is asked whether the nickname is
   offensive. No answer in time, an error or no quota = the nickname is accepted.

The nickname from `hello` (saved in the browser) gets steps 1–3 only. A player
without a nickname is shown as an automatic name, `Corsair 42` / `Sailor 17`,
made from a hash of the player id (always the same, the id is not shown).

## Messages

All messages are JSON objects with a `type`. Cells are indexes 0–99 (`row * 10 + col`).

### Client → server

| type | fields | |
|---|---|---|
| `hello` | `playerId`, `nick` | Must be first. `playerId` is a random id the client keeps in localStorage; sending it again after a reload returns the player to their game |
| `setNick` | `nick` | Answers `welcome` with the new nick, or `nickRejected` (old nick stays) |
| `ping` | | Connection check, answers `pong` (the client reconnects when no answer comes) |
| `joinQueue` / `leaveQueue` | | Random opponent |
| `setBusy` | `busy` | The player is fighting the CPU: a queue match must be accepted |
| `acceptMatch` / `declineMatch` | | Answer to `matchOffer` |
| `createRoom` | | Game by link, answers `roomCreated` |
| `joinRoom` | `roomId` | |
| `leave` | | Leave the queue or the room |
| `ready` | `ships`: array of cell arrays | Server checks the fleet |
| `shoot` | `idx` | |
| `surrender` | | Give up the battle, in anyone's turn; the room stays open for a rematch |
| `chat` | `text` | Same checks as nicknames, plus punctuation and emoji; up to `CHAT_MAX_LENGTH`; answers `chatRejected` when it does not pass |
| `rematch` | | "Play again" in the same room |

### Server → client

| type | fields |
|---|---|
| `welcome` | `nick` ('' = none), `autoNick` (name shown to others when `nick` is empty), `roomId` (the player's current room or null; null after a server restart) |
| `nickRejected` | `reason`: 'tooLong' / 'badChars' / 'offensive' |
| `queueStatus` | `waitingNick` (someone else waiting, or null), `inQueue` |
| `roomCreated` | `roomId` |
| `matchOffer` | `opponentNick`, `timeoutMs` — someone came while we are busy; no answer in time = declined |
| `waitingForConfirm` | `opponentNick` — the waiting player is busy and decides first |
| `matchDeclined` | `opponentNick` — they said no or did not answer; the server puts us back in the queue |
| `matchCancelled` | the offered match is off (declined, or the other player left) |
| `chatRejected` | `reason`: 'empty' / 'tooLong' / 'badChars' / 'offensive' |
| `pong` | |
| `matchFound` | `roomId`, `opponentNick`, `opponentConnected`, `placingTimeoutMs` |
| `readyAccepted`, `opponentReady` | |
| `gameStart` | `yourTurn`, `yourShips` (the fleet the server plays with) |
| `turnTimer` | `kind` ('turn' / 'lastChance'), `remainingMs`, `yourTurn` — sent at every turn start and when the last chance begins |
| `shotResult` | `by` ('you' / 'opponent'), `idx`, `result` ('miss' / 'hit' / 'sunk'), `shipId` and `shipCells` (only when sunk), `yourTurn` |
| `gameOver` | `youWon`, `reason` ('allSunk' / 'fled': the loser ran out of time, left or did not come back / 'surrendered'), `score` ({ you, opponent }: wins in this room, kept across rematches), `opponentShips` (loser only) |
| `opponentDisconnected` | `timeoutMs` |
| `opponentReconnected`, `opponentLeft` | |
| `rematchRequested` | |
| `rematchStart` | `opponentConnected`, `placingTimeoutMs` |
| `chat` | `from` ('you' / 'opponent'), `nick`, `text`, `at` |
| `roomState` | full room picture after a reconnect, including `timer`, `score`, `endReason` and who asked for a rematch |
| `error` | `code`: `badMessage`, `helloFirst`, `badPlayerId`, `unknownType`, `alreadyInGame`, `roomNotFound`, `roomFull`, `notPlacing`, `invalidFleet`, `notPlaying`, `notYourTurn`, `badTarget`, `chatTooFast`, `serverError` |

Close code `1012` means the server is restarting.

## Timers

- Placing: `PLACEMENT_TIMEOUT_MS` for both; the client sends its current placement when its countdown ends.
- Turn: every shot restarts `TURN_TIMEOUT_MS`. Then `LAST_CHANCE_MS`. Then the player who did not shoot loses (`fled`) and the room closes (no rematch).
- Disconnect: `RECONNECT_TIMEOUT_MS` to come back; otherwise during a battle it counts as `fled`.
