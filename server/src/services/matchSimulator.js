const Ball = require("../models/Ball");
const Match = require("../models/Match");
const { broadcastBall } = require("./websocketService");

const MATCH_ID = "demo";
const INTERVAL = 3000;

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

  return outcomes[Math.floor(Math.random() * outcomes.length)];
};

// Generate and save one delivery
const simulateBall = async () => {
  const match = await Match.findOne({ matchId: MATCH_ID });

  if (!match || match.status !== "live") {
    console.log("Demo match not found or not live.");
    return;
  }

  // Get the latest delivery to generate the next seq
  const lastBall = await Ball.findOne({ matchId: MATCH_ID }).sort({ seq: -1 });

  const seq = lastBall ? lastBall.seq + 1 : 1;

  // Count legal deliveries in the current innings
  const legalBalls = await Ball.countDocuments({
    matchId: MATCH_ID,
    innings: match.currentInnings,
    isLegal: true,
  });

  // Calculate over and ball number
  const over = Math.floor(legalBalls / 6);
  const ballInOver = (legalBalls % 6) + 1;

  const outcome = generateDelivery();

  const ball = await Ball.create({
    matchId: MATCH_ID,
    seq,
    innings: match.currentInnings,
    over,
    ballInOver,
    batter: "Indian Batter",
    bowler: "Australian Bowler",
    ...outcome,
  });

  console.log(
    `Ball ${seq}: Over ${over}.${ballInOver} | ` +
      `Runs: ${ball.runs + ball.extras} | ` +
      `Wicket: ${ball.isWicket}`,
  );

  broadcastBall(ball.toObject());

  return ball;
};

// Start automatic simulation
const startMatchSimulator = () => {
  console.log("Starting Krikbuzz ball simulator...");

  const run = async () => {
    try {
      await simulateBall();
    } catch (error) {
      console.error("Ball simulation error:", error.message);
    }

    setTimeout(run, INTERVAL);
  };

  run();
};

module.exports = { simulateBall, startMatchSimulator };
