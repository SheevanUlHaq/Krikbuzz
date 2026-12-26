const test = require("node:test");
const assert = require("node:assert/strict");
const Ball = require("../src/models/Ball");
const Match = require("../src/models/Match");
const { simulateBall } = require("../src/services/matchSimulator");
const { getScoreboard } = require("../src/services/scoreboardService");

const dot = { runs: 0, extras: 0, isLegal: true, isWicket: false };
const wicket = { ...dot, isWicket: true };

function setup(t, history, outcome, target = null) {
  const innings = target ? 2 : 1;
  const match = new Match({
    matchId: "demo", teamA: "India", teamB: "Australia",
    battingTeam: "India", bowlingTeam: "Australia", currentInnings: innings, target,
  });
  const balls = history.map((b, i) => ({ ...b, innings, seq: i + 1 }));
  t.mock.method(match, "save", () => match.validate());
  t.mock.method(Match, "findOne", async () => match);
  t.mock.method(Ball, "find", (query) => ({
    sort() { return this; },
    select() { return this; },
    lean() { return query.over === undefined ? this : []; },
    cursor: () => balls.filter(b => b.innings === query.innings),
  }));
  t.mock.method(Ball, "findOne", () => ({ sort: () => balls.at(-1) }));
  t.mock.method(Ball, "create", async data => {
    const ball = new Ball(data);
    await ball.validate();
    balls.push(ball);
    return ball;
  });
  t.mock.method(Math, "random", () => outcome);
  return match;
}

test("120th legal ball switches teams and resets overs", async t => {
  const match = setup(t, [...Array(119).fill(dot), { ...dot, isLegal: false, extras: 1 }], 0.8);
  const { ball } = await simulateBall();
  assert.deepEqual([ball.over, ball.ballInOver], [19, 6]);
  assert.equal(match.target, 6);
  assert.equal(match.battingTeam, "Australia");
  const score = await getScoreboard("demo");
  assert.deepEqual([score.innings, score.overs, score.runs], [2, "0.0", 0]);
});

test("tenth wicket ends first innings", async t => {
  const match = setup(t, Array(9).fill(wicket), 0.98);
  await simulateBall();
  assert.equal(match.currentInnings, 2);
  assert.equal(match.target, 1);
});

test("legacy excess deliveries do not increase target or reset sequence", async t => {
  const match = setup(t, [...Array(10).fill(wicket), { ...dot, runs: 6 }], 0);
  const { ball } = await simulateBall();
  assert.deepEqual([match.target, ball.innings, ball.seq, ball.over], [1, 2, 12, 0]);
});

for (const [name, history, outcome, target, winner] of [
  ["winning wide", [], 0.91, 1, "India"],
  ["winning no-ball", [], 0.94, 1, "India"],
  ["defended target", Array(9).fill(wicket), 0.98, 5, "Australia"],
  ["tie", Array(119).fill(dot), 0, 1, null],
]) {
  test(name, async t => {
    setup(t, history, outcome, target);
    await simulateBall();
    const score = await getScoreboard("demo");
    assert.equal(score.status, "completed");
    assert.equal(score.winner, winner);
    assert.equal(score.result, winner ? "win" : "tie");
    assert.equal((await simulateBall()).reason, "inactive");
  });
}
