const test = require("node:test");
const assert = require("node:assert/strict");
const { once, on } = require("node:events");
const { randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");
const WebSocket = require("ws");
const app = require("../src/app");
const User = require("../src/models/User");
const Match = require("../src/models/Match");
const Ball = require("../src/models/Ball");
const Chat = require("../src/models/Chat");
const { initializeWebSocket } = require("../src/services/websocketService");
const { retryAfter } = require("../src/services/chatService");

test("rolling chat limit expires per attempt", () => {
  for (let i = 0; i < 5; i++) assert.equal(retryAfter("fan", i * 1000), 0);
  assert.equal(retryAfter("fan", 9500), 1);
  assert.equal(retryAfter("other", 9500), 0);
  assert.equal(retryAfter("fan", 10000), 0);
  assert.equal(retryAfter("fan", 10001), 1);
});

test("chat accepts only approved messages and isolates matches", { timeout: 8000 }, async t => {
  const server = app.listen(0, "127.0.0.1");
  initializeWebSocket(server);
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port;
  const original = { ...process.env };
  process.env.JWT_SECRET = randomUUID();
  process.env.GEMINI_API_KEY = "test";
  t.after(() => {
    server.close();
    for (const key of ["JWT_SECRET", "GEMINI_API_KEY"]) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  });
  const saved = [];
  t.mock.method(User, "findById", async id => ({ _id: id, name: "Fan" }));
  t.mock.method(Match, "exists", async ({ matchId }) => matchId !== "missing");
  t.mock.method(Ball, "find", () => ({
    sort() { return this; }, lean() { return this; }, cursor: () => [],
  }));
  t.mock.method(Chat, "create", async data => {
    const doc = new Chat(data);
    await doc.validate();
    saved.push(doc);
    return doc;
  });
  const http = global.fetch;
  let verdict = "BLOCK";
  t.mock.method(global, "fetch", async (url, options) => {
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    assert.equal(options.headers["x-goog-api-key"], "test");
    if (verdict === "timeout") throw new Error("timeout");
    return Response.json({ candidates: [
      { finishReason: "STOP", content: { parts: [{ text: verdict }] } },
    ] });
  });
  const watch = async id => {
    const ws = new WebSocket("ws://" + host + "/ws?matchId=" + id);
    t.after(() => ws.terminate());
    await once(ws, "open");
    return on(ws, "message");
  };
  const demo = await watch("demo");
  const other = await watch("other");
  const token = () => jwt.sign({ id: new User().id }, process.env.JWT_SECRET);
  const fan = token();
  const post = (text, id = "demo", auth = fan) => http(
    "http://" + host + "/api/matches/" + id + "/chat", {
      method: "POST",
      headers: { Authorization: "Bearer " + auth, "Content-Type": "application/json" },
      body: JSON.stringify({ text, userName: "Spoof", moderationStatus: "approved" }),
    });
  assert.equal((await post("hello", "demo", "")).status, 401);
  assert.equal((await post(" ")).status, 400);
  assert.equal((await post("x".repeat(501))).status, 400);
  assert.equal((await post("hello", "missing", token())).status, 404);
  assert.equal((await post("blocked")).status, 422);
  verdict = "unexpected";
  assert.equal((await post("invalid verdict")).status, 503);
  verdict = "timeout";
  assert.equal((await post("timeout")).status, 503);
  delete process.env.GEMINI_API_KEY;
  assert.equal((await post("missing key")).status, 503);
  assert.equal(saved.length, 0);
  process.env.GEMINI_API_KEY = "test";
  verdict = "ALLOW";
  assert.equal((await post(" Six! ")).status, 201);
  assert.equal((await post("sixth attempt", "other")).status, 429);
  assert.equal((await post("Four!", "other", token())).status, 201);
  for (const [stream, text] of [[demo, "Six!"], [other, "Four!"]]) {
    const packet = JSON.parse((await stream.next()).value[0]);
    assert.equal(packet.type, "chat");
    assert.equal(packet.message.text, text);
    assert.equal(packet.message.userName, "Fan");
  }
  assert.equal(saved.length, 2);
});
