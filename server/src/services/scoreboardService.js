const { getInningsStats } = require("./inningsService");
const Match = require("../models/Match");

const calculate = async (matchId) => {
  // Find the match
  const match = await Match.findOne({ matchId });

  if (!match) {
    throw new Error("Match not found");
  }

  const innings = match.currentInnings;

  const history=[];
  let lastOver = -1;
  const stats = await getInningsStats(match, (ball) => {
    lastOver = ball.over;
    history.push(ball);
  });
  const first =
    innings === 2
      ? await getInningsStats({ matchId, cycle:match.cycle,currentInnings: 1, target: null })
      : null;

  // Convert legal balls into cricket overs
  const completedOvers = Math.floor(stats.legalBalls / 6);
  const remainingBalls = stats.legalBalls % 6;

  const overs = `${completedOvers}.${remainingBalls}`;

  // Calculate run rate
  const runRate =
    stats.legalBalls === 0
      ? 0
      : Number((stats.totalRuns / (stats.legalBalls / 6)).toFixed(2));

  return {
    matchId,
    cycle:match.cycle,
    previousResult:match.previousResult,
    summary:match.summary,
    aiSummary:match.aiSummary,
    summaryCycle:match.summaryCycle,
    previousOver: history.filter(b => b.over === completedOvers - 1)
      .map(({seq, over, ballInOver, runs, extras, extraType, isWicket, isLegal}) =>
        ({seq, over, ballInOver, runs, extras, extraType, isWicket, isLegal})),
    ...require("./players").figures(history),
    latestSeq:history.at(-1)?.seq ?? (await require("../models/Ball").findOne({matchId}).sort({seq:-1}))?.seq ?? 0,
    nextOver:
      match.status === "live" && !stats.finished && lastOver < 19
        ? lastOver + 1
        : null,
    first,
    innings,
    status: match.status,
    target: match.target,
    winner: match.winner,
    result: match.result,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    runs: stats.totalRuns,
    wickets: stats.wickets,
    overs,
    runRate,
  };
};

// Concurrent viewers requesting the same snapshot share one DB read.
const pending = new Map();
function getScoreboard(matchId) {
 if(!pending.has(matchId)){
  const read=calculate(matchId).finally(()=>pending.delete(matchId));
  pending.set(matchId,read);
 }
 return pending.get(matchId);
}
module.exports = { getScoreboard };
