# Krikbuzz Live

Follow a simulated India vs Australia T20 match, predict the next over, chat with fans and ask questions about recorded deliveries. The match ID is `demo`. A new game starts automatically after a result.

[Architecture, data model and trade-offs](ARCHITECTURE.md)

## Run locally

Use Node.js 24 with npm and a running MongoDB instance. A local MongoDB service on port 27017 works. From the repository root in PowerShell, run the following on a fresh checkout. Keep any existing environment files.

```powershell
npm ci --prefix server
npm ci --prefix client
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Save the generated value privately as `JWT_SECRET` in `server/.env`. Set `MONGODB_URI=mongodb://127.0.0.1:27017/krikbuzz`. Add your own Gemini key for moderated chat and AI features. Use a dedicated database. Startup creates the demo and may migrate a legacy prediction index.

Run each block in a separate terminal from the root.

```powershell
cd server
npm start
```

```powershell
cd client
npm run dev
```

Open http://localhost:5173 and check http://localhost:5000/api/health for `{"status":"ok"}`. The simulator starts automatically. Stop it with Ctrl+C when finished to conserve Gemini quota.

### Test logins

- **Guest** — open the app to view scores and ask a question.
- **Fan** — use Sign in, then New here? to register a unique address such as `fan@example.invalid` with your own password (at least eight characters, up to 72 bytes). Sign out and sign back in with those details. There is no seeded password.
- **Admin** — for local testing only, register a separate `admin@example.invalid` fan. In mongosh connected to the same local database, run `db.users.updateOne({email:"admin@example.invalid"},{$set:{role:"admin"}})`. Log in again. Never publish admin credentials.

## Configuration

See [server/.env.example](server/.env.example) and [client/.env.example](client/.env.example). Keep real environment files out of Git. All Vite variables are public at build time.

| Server setting | Purpose |
| --- | --- |
| `MONGODB_URI`, `JWT_SECRET` | Database connection and private token signing secret for the primary |
| `PORT`, `JWT_EXPIRES_IN` | Defaults of 5000 and 7d |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Key required on the production or Render primary. Default model is `gemini-3.1-flash-lite` |
| `NODE_ENV`, `RENDER` | Production checks apply with `NODE_ENV=production` or `RENDER=true` |
| `CLIENT_ORIGINS` | Comma-separated exact browser origins, including scheme and port, without trailing slashes. Defaults to localhost and 127.0.0.1 on port 5173 |
| `RENDER_EXTERNAL_URL`, `TRUST_PROXY_HOPS` | Render's own URL is also allowed. Trusted proxy count accepts 0, 1 or 2. Defaults to 0 locally and 1 on Render. Verify the actual chain before overriding |
| `SERVE_CLIENT` | Set to `true` to serve a prebuilt client/dist from Express |
| `REDIS_URL`, `WS_REPLICA` | Optional relay. A socket-only replica requires the same MongoDB and Redis, with `WS_REPLICA=true` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_CONTACT` | Optional Web Push credentials and contact URI |

For separate hosting, set `VITE_API_URL` to the HTTPS backend origin without `/api`. The client derives WSS automatically. Optional `VITE_WS_URL` overrides the socket origin without `/ws`. Leave both unset for local development or same-origin production.

## HTTP and WebSocket contract

Send JSON with `Content-Type: application/json`. Protected requests use `Authorization: Bearer <token>`. The JSON body limit is 16 KB.

| Method and path | Access and behavior |
| --- | --- |
| GET /api/health | Public process health |
| POST /api/auth/signup | `{name,email,password}` creates a fan. Returns `{token,user}` |
| POST /api/auth/login | `{email,password}` returns `{token,user}` |
| GET /api/matches | Returns `{matches}` |

Append these paths to `/api/matches/:id`, substituting `demo` for `:id`.

| Method and suffix | Access and behavior |
| --- | --- |
| GET /scoreboard | Current score, player figures and latestSeq |
| GET /balls?since=42 | `{balls}` in increasing sequence order, strictly after 42. Omit since to start at zero |
| POST /predictions | Fan. Example `{"innings":1,"over":2,"bucket":"6-10"}` for the third over. Use the currently open next over. Optional cycle rejects stale picks |
| GET /predictions/me | Signed in. Returns `{predictions}` for the current game |
| GET /leaderboard | Returns `{leaderboard}` for the current game |
| GET /chat | Latest 50 approved messages at most |
| POST /chat | Signed in. `{text}` of 1–500 characters. Blocked messages return 422, moderation outages return 503 |
| POST /ask | Public. `{question}` of 1–300 characters returns `{answer}`. Try “Who is the top scorer?” |
| POST /simulate | Admin only. Advances one delivery and returns `{ball}` |
| GET /push-key | Returns the public push key when configured |
| POST /push | Signed in. Register a browser subscription containing endpoint and keys |
| POST /push/remove | Signed in. Remove the signed-in fan's subscription for this match using `{endpoint}` |

Connect to `ws://localhost:5000/ws?matchId=demo&since=42`. Save the last applied sequence and reconnect with that value. Each delivery has the shape `{"type":"ball","seq":43,"ball":{...}}`. Add `&ready=1` for a ready event after replay. Chat, commentary and summary events are separate from the ball sequence.

Invalid inputs can return 400, missing authentication 401, wrong roles 403 and conflicting predictions 409. Rate limits return 429. Per process, signup allows 10 attempts and login 20 per IP per minute. Chat allows five attempts per user per rolling ten seconds. With Gemini configured, Ask allows one request per IP every two seconds.

## Verification and feature status

From the root, run the following in PowerShell. Tests with local MongoDB enabled create and drop temporary databases on localhost. Omitting the flag skips integration coverage.

```powershell
$env:TEST_LOCAL_MONGO='1'
node --test --test-isolation=none server/test/*.test.js
npm --prefix client run lint
npm --prefix client run build
# With the primary running
node server/src/scripts/checkLive.js http://localhost:5000
```

| Area | Local results through 27 December 2026 |
| --- | --- |
| M1–M6 | 22 backend tests passed with zero skips, including auth, innings, replay, predictions, chat, alert removal and delayed highlights |
| Realtime | Four balls reached 50 clients each, worst measured latency 6 ms. Ordered HTTP and socket replay passed |
| M7 | Lint and production build passed. Chrome checks at 1400 and 375 px found no horizontal overflow. Checked dialog focus, Escape, loading and retry states, login, predictions, chat and Q&A |
| Optional features | Local Redis relay across two processes and offline scorecard reload passed. Chrome passed foreground alert toggling and simulated dictation including cancellation. Real background delivery and physical microphone input remain unverified |

For background wicket alerts, configure all three VAPID settings, open the production build over HTTPS or localhost, sign in and enable alerts. Confirm that the label says **Background alerts on**. Without background push, **While open only** means live wicket notifications depend on an open, connected page.

To repeat the offline check, build the client, start the primary with `SERVE_CLIENT=true`, allow its browser origin and open the server URL. Wait for a delivery and service worker activation, then go offline and reload. Look for **Offline snapshot** and a saved score. The service worker runs in production builds on localhost or HTTPS.

## Deployment checklist

1. Create a dedicated Atlas database user with access to the app database and restrict network access to the backend's outbound addresses. Store the connection URI only on the server.
2. For separate hosting, configure a Render Node web service rooted at `server` with `npm ci`, `npm start` and health path `/api/health`. Set the primary variables above. Keep a single simulator running. The included [render.yaml](render.yaml) instead builds both parts for a single origin.
3. On Vercel use root `client`, Vite, build `npm run build`, output `dist` and the Render origin in `VITE_API_URL`. Add the final Vercel origin to Render's `CLIENT_ORIGINS`. Rebuild after changing Vite variables.
4. Verify the public app in incognito, HTTPS API access, WSS replay, separate users' rate limits, Gemini availability and continuous uptime through 31 January. Run the live script against the owned backend with synchronized clocks. A sleeping server interrupts the demo.

Public links and production behavior have yet to be verified.

## AI usage log

- **Development** — OpenAI Codex assisted with implementation, debugging, tests, UI checks and documentation. The interface used a Stitch design reference.
- **Runtime** — Gemini receives selected ball facts, questions with team context, display names and chat text for moderation, or candidate highlights. It never receives application passwords or signing keys from the AI integration. See [AI safeguards](ARCHITECTURE.md#ai-safeguards) for failure behavior.
