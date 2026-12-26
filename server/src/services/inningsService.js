const Ball = require("../models/Ball");
const {cycleFilter}=require("./demo");

const addDelivery = (stats, ball, target) => {
  stats.totalRuns += ball.runs + ball.extras;
  if (ball.isLegal) stats.legalBalls++;
  if (ball.isWicket) stats.wickets++;
  stats.finished =
    stats.legalBalls >= 120 ||
    stats.wickets >= 10 ||
    (target != null && stats.totalRuns >= target);
};

const getInningsStats = async (match, onDelivery) => {
  const stats = { totalRuns: 0, wickets: 0, legalBalls: 0, finished: false };
  const deliveries = Ball.find({
    matchId: match.matchId,
    cycle: cycleFilter(match.cycle),
    innings: match.currentInnings,
  })
    .sort({ seq: 1 })
    .select("runs extras isLegal isWicket over ballInOver extraType wicketType batter bowler seq cycle")
    .lean()
    .cursor();

  // Older demo matches may contain deliveries beyond the T20 limit.
  for await (const ball of deliveries) {
    addDelivery(stats, ball, match.target);
    onDelivery?.(ball);
    if (stats.finished) break;
  }
  return stats;
};

const finishInnings = async (match, stats) => {
  if (match.currentInnings === 1) {
    match.target = stats.totalRuns + 1;
    match.currentInnings = 2;
    const firstTeam = match.battingTeam;
    match.battingTeam = match.bowlingTeam;
    match.bowlingTeam = firstTeam;
  } else {
    match.status = "completed";
    if (stats.totalRuns === match.target - 1) {
      match.result = "tie";
      match.winner = null;
    } else {
      match.result = "win";
      match.winner = stats.totalRuns >= match.target
        ? match.battingTeam
        : match.bowlingTeam;
    }
  }
  await match.save();
};

module.exports = { getInningsStats, addDelivery, finishInnings };
