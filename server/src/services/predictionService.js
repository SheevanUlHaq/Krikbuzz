const Ball = require("../models/Ball");
const {cycleFilter}=require("./demo");
const Match = require("../models/Match");
const Prediction = require("../models/Prediction");
const withMatchLock = require("./matchLock");

const buckets = Prediction.schema.path("bucket").enumValues;

function pointsFor(bucket, runs) {
  const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
  return [10, 3, 0][Math.abs(buckets.indexOf(bucket) - actual)];
}

async function submit(matchId, userId, { innings, over, bucket, cycle: requested }) {
  if (![1, 2].includes(innings) || !Number.isInteger(over) ||
      over < 0 || over > 19 || !buckets.includes(bucket)) {
    return { status: 400, message: "Invalid innings, over (0-19) or bucket" };
  }
  return withMatchLock(matchId, async () => {
    const match = await Match.findOne({ matchId });
    if (!match) return { status: 404, message: "Match not found" };
    if (match.status !== "live" || match.currentInnings !== innings) {
      return { status: 409, message: "Innings is not live" };
    }
    // Even an illegal first delivery closes predictions.
    const cycle = match.cycle;
    const last = await Ball.findOne({matchId,innings,cycle:cycleFilter(cycle)}).sort({seq:-1});
    if (requested != null && requested !== cycle) return {status:409,message:"New game started"};
    if (last && over <= last.over) {
      return { status: 409, message: "Over already started" };
    }
    try {
      if(over !== (last ? last.over+1 : 0)) return {status:409,message:"Only the next over is open"};
      const prediction = await Prediction.create({ matchId, cycle, userId, innings, over, bucket });
      return { status: 201, prediction };
    } catch (error) {
      if (error.code !== 11000) throw error;
      return { status: 409, message: "Already predicted this over" };
    }
  });
}

async function scoreOver(matchId, innings, over, cycle=1) {
  const key = { matchId, innings, over, cycle:cycleFilter(cycle) };
  const balls = await Ball.find(key).select("runs extras isLegal").lean();
  if (balls.filter(ball => ball.isLegal).length !== 6) return;
  const runs = balls.reduce((sum, ball) => sum + ball.runs + ball.extras, 0);
  await Prediction.bulkWrite(buckets.map(bucket => ({
    updateMany: {
      filter: { ...key, bucket, scored: false },
      update: { $set: { scored: true, points: pointsFor(bucket, runs) } },
    },
  })));
}

async function leaderboard(matchId,cycle=1) {
  const pending = await Prediction.aggregate([
    { $match: { matchId,cycle:cycleFilter(cycle), scored: false } },
    { $group: { _id: { innings: "$innings", over: "$over" } } },
  ]);
  for (const { _id } of pending) {
    await scoreOver(matchId, _id.innings, _id.over,cycle);
  }
  return Prediction.aggregate([
    { $match: { matchId,cycle:cycleFilter(cycle), scored: true } },
    { $group: { _id: "$userId", points: { $sum: "$points" } } },
    { $sort: { points: -1, _id: 1 } },
    { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "fan" } },
    { $project: { _id: 0, userId: "$_id", points: 1, name: { $first: "$fan.name" } } },
  ]);
}

module.exports = { submit, pointsFor, scoreOver, leaderboard };
