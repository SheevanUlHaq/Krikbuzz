const Ball = require("../models/Ball");
const Match = require("../models/Match");
const withMatchLock = require("./matchLock");
const { scoreOver } = require("./predictionService");
const {
  getInningsStats,
  addDelivery,
  finishInnings,
} = require("./inningsService");
const { broadcastBall, publish } = require("./websocketService");
const { describe, enrich } = require("./matchAI");

const MATCH_ID = "demo";
const {players}=require("./players");
const {restart}=require("./demo");
const INTERVAL = 2400;

// Generate a random delivery outcome
const generateDelivery = () => {
  const outcomes = [
    { runs: 0, extras: 0, isLegal: true, isWicket: false },
    { runs: 1, extras: 0, isLegal: true, isWicket: false },
    { runs: 2, extras: 0, isLegal: true, isWicket: false },
    { runs: 3, extras: 0, isLegal: true, isWicket: false },
    { runs: 4, extras: 0, isLegal: true, isWicket: false },
    { runs: 6, extras: 0, isLegal: true, isWicket: false },
    { runs: 0, extras: 1, isLegal: false, isWicket: false, extraType: "wide" },
    {
      runs: 0,
      extras: 1,
      isLegal: false,
      isWicket: false,
      extraType: "no-ball",
    },
    { runs: 0, extras: 1, isLegal: true, isWicket: false, extraType: "bye" },
    { runs: 0, extras: 0, isLegal: true, isWicket: true, wicketType: "bowled" },
  ];

  const roll=Math.random();
  return outcomes[[.28,.59,.7,.72,.84,.9,.93,.945,.96,1].findIndex(limit=>roll<limit)];
};

// The timer and admin requests share this guard within one Node process.
const activeMatches = new Set();

const simulateBall = async (matchId = MATCH_ID, automatic=false) => {
  if (activeMatches.has(matchId)) return { reason: "busy" };
  activeMatches.add(matchId);
  try {
    return await withMatchLock(matchId, () => simulateLocked(matchId, automatic && matchId===MATCH_ID));
  } finally {
    activeMatches.delete(matchId);
  }
};

const simulateLocked = async (matchId,loop) => {
  const match = await Match.findOne({ matchId });
  if (!match) return { reason: "missing" };
  if(loop && match.status==="completed") await restart(match);
  if (match.status !== "live") return { reason: "inactive" };
  const history=[];
  const collect=b=>history.push(b);
  let stats = await getInningsStats(match,collect);
  // Recover if the process stopped after saving the final delivery.
  if (stats.finished) {
    await finishInnings(match, stats);
    if (match.status === "completed") {
      if(!loop)return { reason: "inactive" };
      await restart(match);
    }
    history.length=0;
    stats = await getInningsStats(match,collect);
  }
  const ball = await saveDelivery(match, stats.legalBalls,players(match,history));
  addDelivery(stats, ball, match.target);
  try {
    if (stats.finished) {
      const team=match.battingTeam;
      await finishInnings(match, stats);
      if(!match.isNew)void require("./highlights").summarize(match,team,stats,[...history,ball],publish).catch(()=>console.error("Summary could not be saved"));
    }
  } finally {
    // Even if saving the match fails, the delivery is already persisted.
    broadcastBall(ball.toObject());
    void enrich(ball, publish);
    if(ball.isWicket)void require("./push").notify(ball).catch(()=>console.error("Wicket notification unavailable"));
  }
  if (ball.isLegal && ball.ballInOver === 6) {
    // A leaderboard read also retries any interrupted scoring.
    scoreOver(matchId, ball.innings, ball.over,ball.cycle).catch(error =>
      console.error("Prediction scoring failed:", error.name)
    );
  }
  return { ball };
};

const saveDelivery = async (match, legalBalls, striker) => {
  const { matchId } = match;
  // Get the latest delivery to generate the next seq
  const lastBall = await Ball.findOne({ matchId }).sort({ seq: -1 });

  const seq = lastBall ? lastBall.seq + 1 : 1;

  // Calculate over and ball number
  const over = Math.floor(legalBalls / 6);
  const ballInOver = (legalBalls % 6) + 1;

  let outcome = generateDelivery();
  if(striker.freeHit && outcome.isWicket)outcome={runs:0,extras:0,isLegal:true,isWicket:false};

  const ball = await Ball.create({
    matchId,
    seq,
    innings: match.currentInnings,
    over,
    ballInOver,
    cycle:match.cycle,
    batter:striker.batter,
    bowler:striker.bowler,
    ...outcome,
    commentary: describe(outcome),
  });

  console.log(
    `Ball ${seq}: Over ${over}.${ballInOver} | ` +
      `Runs: ${ball.runs + ball.extras} | ` +
      `Wicket: ${ball.isWicket}`,
  );

  return ball;
};

// Start automatic simulation
const startMatchSimulator = () => {
  console.log("Starting Krikbuzz ball simulator...");

  const run = async () => {
    const started=Date.now();
    try {
      await simulateBall(MATCH_ID,true);
    } catch (error) {
      console.error("Ball simulation error:", error.name);
    }

    setTimeout(run,Math.max(0,INTERVAL-(Date.now()-started)));
  };

  run();
};

module.exports = { simulateBall, startMatchSimulator };
