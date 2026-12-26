const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const app = require("../src/app");
const Match = require("../src/models/Match");
const Ball = require("../src/models/Ball");
const User = require("../src/models/User");
const Prediction = require("../src/models/Prediction");
const { scoreOver, pointsFor } = require("../src/services/predictionService");
const { simulateBall } = require("../src/services/matchSimulator");

test("bucket boundaries and adjacent points", () => {
  const buckets = ["0-5", "6-10", "11+"];
  for (const runs of [0, 5, 6, 10, 11, 36]) {
    const expected = runs < 6 ? [10, 3, 0] : runs < 11 ? [3, 10, 3] : [0, 3, 10];
    assert.deepEqual(buckets.map(b => pointsFor(b, runs)), expected);
  }
});

test("prediction HTTP lifecycle against local MongoDB", {
  skip: process.env.TEST_LOCAL_MONGO !== "1",
}, async t => {
  const db = "krikbuzz_test_" + randomUUID();
  await mongoose.connect("mongodb://127.0.0.1:27017/" + db, { serverSelectionTimeoutMS: 3000 });
  const server = app.listen(0, "127.0.0.1");
  const oldSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = randomUUID();
  t.after(async () => {
    server.close();
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
    try {
      if (mongoose.connection.name === db) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await Promise.all([Match.init(), Ball.init(), User.init(), Prediction.init()]);
  await Match.create({ matchId: "demo", teamA: "A", teamB: "B", battingTeam: "A", bowlingTeam: "B" });
  const users = await User.create(["Alice", "Bob", "Cara", "Admin"].map(name => ({
    name, email: name + "@example.org", password: randomUUID(), role: name === "Admin" ? "admin" : "fan",
  })));
  const base = "http://127.0.0.1:" + server.address().port + "/api/matches/demo";
  const post = (user, over = 0, bucket = "6-10", innings = 1) => fetch(base + "/predictions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: user ? "Bearer " + jwt.sign({ id: user.id }, process.env.JWT_SECRET) : "",
    },
    body: JSON.stringify({ innings, over, bucket, points: 100 }),
  });
  const board = async () => (await (await fetch(base + "/leaderboard")).json()).leaderboard;
  const [a, b, c, admin] = users;
  assert.equal((await post()).status, 401);
  assert.equal((await post(admin)).status, 403);
  assert.equal((await post(a, 20)).status, 400);
  assert.equal((await post(a, 1.1)).status, 400);
  assert.equal((await post(a, 0, "invalid")).status, 400);
  assert.equal((await post(a, 0, "11+", 2)).status, 409);
  const responses = await Promise.all([post(a), post(a)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
  assert.equal((await post(b, 0, "0-5")).status, 201);
  const outcomes = [0.91, 0.8, 0.4, 0, 0, 0, 0];
  t.mock.method(Math, "random", () => outcomes.shift() ?? 0);
  await simulateBall(); // opening wide
  assert.equal((await post(c)).status, 409);
  for (let i = 0; i < 5; i++) await simulateBall();
  assert.deepEqual(await board(), []);
  await simulateBall();
  await Promise.all([scoreOver("demo", 1, 0), scoreOver("demo", 1, 0)]);
  assert.deepEqual((await board()).map(r => r.points), [10, 3]);
  assert.equal((await post(b, 1, "0-5")).status, 201);
  const delivery = simulateBall();
  const late = post(c, 1);
  await delivery;
  assert.equal((await late).status, 409);
  for (let i = 0; i < 5; i++) await simulateBall();
  assert.deepEqual((await board()).map(r => [r.name, r.points]), [["Bob", 13], ["Alice", 10]]);

  assert.equal((await post(a, 4)).status,409);
  await Match.updateOne({matchId:"demo"},{$set:{status:"completed",winner:"A",result:"win"}});
  const next=await simulateBall("demo",true);
  assert.equal(next.ball.cycle,2);
  assert.equal(next.ball.seq,14);
  assert.equal(next.ball.over,0);
  assert.deepEqual(await board(),[]);
  assert.equal((await post(b,1)).status,201);
  assert.equal(await Prediction.countDocuments({cycle:1}),3);
  const replay=await (await fetch(base+"/balls?since=12")).json();
  assert.deepEqual(replay.balls.map(b=>b.seq),[13,14]);
  const score=await (await fetch(base+"/scoreboard")).json();
  assert.equal(score.overs,"0.1");
  assert.equal(score.batting.length,1);
  assert.equal((await fetch(base+"/simulate",{method:"POST"})).status,401);
  assert.equal((await fetch(base+"/simulate",{method:"POST",headers:{Authorization:"Bearer "+jwt.sign({id:a.id},process.env.JWT_SECRET)}})).status,403);
  assert.equal((await fetch(base+"/simulate",{method:"POST",headers:{Authorization:"Bearer "+jwt.sign({id:admin.id},process.env.JWT_SECRET)}})).status,201);
});
