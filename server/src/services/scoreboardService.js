const Ball = require("../models/Ball");
const Match = require("../models/Match");

const getScoreboard = async (matchId) => {
  // Find the match
  const match = await Match.findOne({ matchId });

  if (!match) {
    throw new Error("Match not found");
  }

  const innings = match.currentInnings;

  // Calculate statistics from stored deliveries
  const result = await Ball.aggregate([
    {
      $match: {
        matchId,
        innings,
      },
    },
    {
      $group: {
        _id: null,

        totalRuns: {
          $sum: { $add: ["$runs", "$extras"] },
        },

        wickets: {
          $sum: { $cond: ["$isWicket", 1, 0] },
        },

        legalBalls: {
          $sum: { $cond: ["$isLegal", 1, 0] },
        },
      },
    },
  ]);

  const stats = result[0] || {
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
  };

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
    innings,
    battingTeam: match.battingTeam,
    bowlingTeam: match.bowlingTeam,
    runs: stats.totalRuns,
    wickets: stats.wickets,
    overs,
    runRate,
  };
};

module.exports = { getScoreboard };
