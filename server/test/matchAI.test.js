const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const app = require("../src/app");
const Ball = require("../src/models/Ball");
const Match = require("../src/models/Match");
const gemini = require("../src/services/geminiService");
const { describe, enrich } = require("../src/services/matchAI");

test("Ask returns recorded statistics and handles unavailable data", async t => {
  const rows = [0,4,1,0,0,2,1,6].map((runs,i) => ({
    runs, extras: i === 0 ? 1 : 0, isLegal: i !== 0, isWicket: i === 3,
    over: i === 7 ? 1 : 0, ballInOver: i === 7 ? 1 : Math.max(i,1),
  }));
  t.mock.method(Match, "findOne", async ({matchId}) => matchId === "demo" ?
    {matchId, currentInnings: 1, battingTeam: "India", bowlingTeam: "Australia"} : null);
  t.mock.method(Ball, "find", () => ({
    sort(){return this}, select(){return this}, lean(){return this}, cursor: () => rows,
  }));
  let intent = "previous";
  t.mock.method(gemini, "generateText", async () => {
    if (!intent) throw new Error("timeout");
    return intent;
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const post = (question, id = "demo") => fetch(
    "http://127.0.0.1:" + server.address().port + "/api/matches/" + id + "/ask",
    {method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify({question})}
  );
  const query = async q => (await (await post(q)).json()).answer;
  assert.equal((await post(" ")).status, 400);
  assert.equal((await post("score", "missing")).status, 404);
  assert.match(await query("previous over"), /9 in over 1/);
  intent = "recent";
  assert.equal((await (await post("Recap the last few deliveries")).json()).kind, "recent");
  assert.match(await query("last five balls"), /^0.3 Wicket!.*1.1 Six!/);
  intent = "India scored 999";
  assert.match(await query("highest scorer"), /can’t determine/);
  intent = null;
  assert.match(await query("current run rate"), /12\.86/);
  assert.match(await query("score"), /15\/1 after 1\.1/);
  assert.match(await query("how many wickets"), /lost 1 wicket/);
});

test("only grounded commentary is persisted and published", async t => {
  const key = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "test";
  t.after(() => {
    if (key === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = key;
  });
  const ball = {matchId:"demo", seq:8, runs:6, extras:0};
  ball.commentary = describe(ball);
  let lead = "What a hit!";
  t.mock.method(gemini, "generateText", async () => {
    if (!lead) throw new Error("quota");
    return lead;
  });
  const update = t.mock.method(Ball, "updateOne", async () => ({modifiedCount:1}));
  const publish = t.mock.fn();
  await enrich(ball, publish);
  lead = "Invented score";
  await enrich({...ball, runs:4, commentary:"Four!"}, publish);
  lead = null;
  await enrich({...ball, runs:1, commentary:"A single."}, publish);
  assert.equal(update.mock.callCount(), 1);
  assert.equal(publish.mock.callCount(), 1);
  assert.equal(publish.mock.calls[0].arguments[1].commentary, "What a hit! Six!");
  assert.equal(publish.mock.calls[0].arguments[1].aiCommentary,true);
  assert.equal(update.mock.calls[0].arguments[1].$set.aiCommentary,true);
  assert.equal(ball.commentary, "Six!");
});
