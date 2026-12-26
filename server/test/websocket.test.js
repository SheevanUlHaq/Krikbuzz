const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { once, on } = require("node:events");
const WebSocket = require("ws");
const Match = require("../src/models/Match");
const Ball = require("../src/models/Ball");
const { initializeWebSocket, broadcastBall } = require("../src/services/websocketService");

test("reconnect, replay, concurrent broadcasts and heartbeat", { timeout: 5000 }, async t => {
  const server = http.createServer();
  initializeWebSocket(server, 100);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const connect = (since, options = {}, id = "demo") => {
    const ws = new WebSocket(
      `ws://127.0.0.1:${server.address().port}/ws?matchId=${id}&since=${since}`, options
    );
    t.after(() => ws.terminate());
    const messages = on(ws, "message");
    return { ws, next: async () => JSON.parse((await messages.next()).value[0]).ball.seq };
  };
  const ball = seq => ({ matchId: "demo", seq });
  const history = [ball(1)];
  t.mock.method(Match, "exists", async ({ matchId }) => matchId === "demo");
  t.mock.method(Ball, "find", query => ({
    sort() { return this; },
    lean() { return this; },
    async *cursor() {
      for (const row of history) if (row.seq > query.seq.$gt) yield row;
      if (query.seq.$gt === 1) {
        broadcastBall(ball(3));
        broadcastBall(ball(4));
      }
    },
  }));
  const first = connect(0);
  assert.equal(await first.next(), 1);
  first.ws.terminate();
  await once(first.ws, "close");
  history.push(ball(2), ball(3));
  const second = connect(1);
  for (const seq of [2, 3, 4]) assert.equal(await second.next(), seq);
  const start = performance.now();
  broadcastBall(ball(5));
  assert.equal(await second.next(), 5);
  t.diagnostic(`Local broadcast took ${(performance.now() - start).toFixed(2)} ms`);
  const invalid = connect(0, {}, "unknown");
  assert.equal((await once(invalid.ws, "close"))[0], 1008);
  const silent = connect(5, { autoPong: false });
  assert.equal((await once(silent.ws, "close"))[0], 1006);
  assert.equal(second.ws.readyState, WebSocket.OPEN);
});
