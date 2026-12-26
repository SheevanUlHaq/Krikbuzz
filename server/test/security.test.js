const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const express = require("express");
const { missingSettings, proxyHops } = require("../src/config/runtime");

test("startup requirements depend on deployment and server role", () => {
  assert.deepEqual(missingSettings({ JWT_SECRET: " " }), ["MONGODB_URI", "JWT_SECRET"]);
  const local = { MONGODB_URI: "local", JWT_SECRET: "test" };
  assert.deepEqual(missingSettings(local), []);
  assert.deepEqual(missingSettings({ ...local, RENDER: "true" }), ["GEMINI_API_KEY"]);
  assert.deepEqual(missingSettings({ ...local, WS_REPLICA: "true" }), ["REDIS_URL"]);
  assert.equal(proxyHops({}), 0);
  assert.throws(() => proxyHops({ TRUST_PROXY_HOPS: "true" }));
});

test("auth limits separate routes and clients behind one trusted proxy", async t => {
  const app = express();
  app.set("trust proxy", proxyHops({ RENDER: "true" }));
  app.use(require("../src/routes/authRoutes"));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const send = (route, ip) => fetch("http://127.0.0.1:" + server.address().port + route, {
    method: "POST", headers: { "X-Forwarded-For": ip },
  });
  for (const [route, max] of [["/signup", 10], ["/login", 20]]) {
    for (let i = 0; i < max; i++) {
      assert.equal((await send(route, "192.0.2.1")).status, 400);
    }
    const limited = await send(route, "192.0.2.9, 192.0.2.1");
    assert.equal(limited.status, 429);
    assert.ok(Number(limited.headers.get("retry-after")) > 0);
    assert.equal((await send(route, "192.0.2.2")).status, 400);
  }
});
