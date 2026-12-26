# Krikbuzz Live architecture

The primary Node process serves the HTTP API and the WebSocket hub on the same port. It is the only process that advances the game. MongoDB stores the deliveries needed to reconstruct scores and replay a gap.

```mermaid
flowchart LR
  UI[React and Vite] -->|HTTPS| API[Express API]
  UI <-->|WSS| Hub[Primary socket hub]
  API -->|Fan picks and admin simulation| Lock[Per-match queue]
  Timer[Demo timer] --> Lock
  Lock --> DB[(MongoDB)]
  API --> DB
  Lock -->|Saved ball| Hub
  DB -->|Ordered replay| Hub
  API -->|Chat and questions| AI[Gemini]
  Lock -->|Async commentary and highlights| AI
  Hub -.-> Redis[Optional Redis Pub/Sub]
  Redis -.-> Replica[Socket replica]
  DB -->|Ordered replay| Replica
  Replica <-->|Optional WSS| UI
```

## Data model

| Document | Identity and purpose |
| --- | --- |
| User | Unique normalized email, display name, bcrypt password hash and fan/admin role |
| Match | Stable matchId, current cycle, teams, innings, chase target, status and result |
| Ball | Unique (matchId, seq). Cycle, innings, over, ballInOver, players, runs, extras, legality, wicket and commentary |
| Prediction | Unique (matchId, cycle, userId, innings, over). Stores bucket, scored flag and points |
| Chat | Match, author, display name, approved text, moderation status and timestamps |
| Subscription | Unique Web Push endpoint, browser keys, user and match |

Schemas live in [models](server/src/models) and [push.js](server/src/services/push.js). A cycle identifies one game within the looping demo. A sequence number identifies one delivery across all games of that match. Older records without a cycle belong to game one. [Demo startup](server/src/services/demo.js) checks for the cycle-aware unique prediction index before removing the legacy index.

## From timer to scoreboard

1. [matchSimulator.js](server/src/services/matchSimulator.js) schedules a delivery every 2.4 seconds under normal load. It compensates for processing time. Long database operations can delay the next tick.
2. The simulator reads innings history, chooses a weighted outcome and saves the delivery with the next sequence. Fictional players rotate strike and bowling duties. This is a simplified simulation.
3. Runs include extras. Wides and no-balls advance the sequence without consuming a legal ball. Six legal balls complete an over. With 20 runs from 13 legal balls the display reads 2.1 overs and the rate is 20 × 6 / 13, or 9.23 runs per over.
4. An innings ends on 120 legal balls, ten wickets or a successful chase. The second team needs the first innings total plus one. A completed demo starts a fresh cycle on the next automatic tick.
5. The server broadcasts the saved ball independently of Gemini. The client displays the feed and refreshes match data. A production service worker caches the app shell. Local storage holds the last scorecard with its timestamp for offline reload.

## How a reconnecting fan catches up

[websocketService.js](server/src/services/websocketService.js) registers a socket in its match group before querying MongoDB. Suppose the fan has applied sequence 42. On reconnect the server streams records above 42 in ascending order, buffering broadcasts during that query. If 45 arrives both through MongoDB and the buffer, the last-sent check suppresses the duplicate. The server drains the sorted buffer, switches to live delivery and optionally signals ready.

The heartbeat checks connections every 15 seconds. Replay pauses above 1 MiB of buffered output. During broadcasts the server disconnects slow sockets above 4 MiB or when the catch-up queue would exceed 256 pending deliveries. The client can resume from its last applied sequence. The replay guarantee covers balls. Other events such as chat have separate retrieval paths.

## Predictions and race conditions

[matchLock.js](server/src/services/matchLock.js) serializes delivery writes and submissions per match inside the primary. [predictionService.js](server/src/services/predictionService.js) checks the current innings, next zero-based over and optional cycle. The first delivery locks that over, including an illegal delivery. The unique index prevents a second pick by the same fan.

After six legal balls, scoring sums all runs including extras. The ordered buckets are 0–5, 6–10 and 11+. Exact picks earn 10 points, adjacent picks 3, others 0. For an eight-run over the three buckets earn 3, 10 and 3 respectively. Updates only touch unscored rows. Leaderboard reads retry pending scoring and sum current-cycle points by fan. Partial final overs remain unscored.

## AI safeguards

| Path | Validation and failure behavior |
| --- | --- |
| [Commentary](server/src/services/matchAI.js) | Every ball starts with a factual local description. Gemini can add an approved opener consistent with that ball. A validated update is saved and published by sequence. Invalid output leaves the original line intact. Exceptions trigger a 60-second commentary cooldown |
| Ask the match | Gemini classifies the question into a supported intent. JavaScript computes the answer from match and innings records. Unknown intents or missing facts produce a refusal. A limited keyword fallback handles common questions during provider errors |
| [Moderation](server/src/services/chatService.js) | The model checks the display name and message. Only explicit approval allows storage and broadcast. A block or safety rejection returns 422. An unavailable or invalid verdict returns 503 |
| [Innings highlights](server/src/services/highlights.js) | The model selects from computed facts. Invalid selections or provider errors retain the local three-highlight fallback |

[Gemini requests](server/src/services/geminiService.js) have an eight-second timeout. Quota exhaustion can reduce AI coverage and interrupt chat. A factual fallback line alone does not demonstrate a successful AI call.

## Security and operational limits

Public signup always creates a fan. Login issues a JWT and the client stores its session in sessionStorage. Protected routes verify the token and reload the user from MongoDB so role checks use the stored role. HTTP CORS and WebSocket origin checks share [the origin list](server/src/config/origins.js). Browser origin restrictions supplement route authorization. Rate counters and match locks are process-local.

For a second socket node, configure the same Redis URL and database on both processes. Set `WS_REPLICA=true` only on the replica and direct HTTP mutations to the primary. [relay.js](server/src/services/relay.js) distributes live events through Redis Pub/Sub. The replica exposes health and sockets. Reconnecting to Redis disconnects replica clients so they can replay from MongoDB. Pub/Sub has no durable backlog.

### What would break first at 100,000 fans?

The likely bottlenecks are socket fan-out, outbound bandwidth and simultaneous scoreboard reads after each ball. The 50-client test cannot establish capacity at that scale. Measure event-loop delay, queue depth, database latency and end-to-end delivery percentiles. Add socket replicas, publish a shared scoreboard snapshot per sequence and move rate counters to shared storage. Keep a single writer per match or introduce distributed coordination before adding writers.

History grows across cycles. A request with since=0 returns the entire match history. Prefer recent cursors for normal browsing. A future retention or archival policy must preserve the promised replay window. The primary remains a single point of failure.

See [README.md](README.md) for setup, the external contract, local results and remaining deployment checks.
