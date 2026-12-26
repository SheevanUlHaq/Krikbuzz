const Match = require("../models/Match");
const Prediction = require("../models/Prediction");
const predictions = require("../services/predictionService");

const submitPrediction = async (req, res) => {
  try {
    const { status, ...body } = await predictions.submit(
      req.params.id,
      req.user._id,
      req.body || {},
    );
    return res.status(status).json(body);
  } catch (error) {
    console.error("Prediction error:", error.name);
    return res.status(500).json({ message: "Unable to submit prediction" });
  }
};

const getLeaderboard = async (req, res) => {
  const matchId = req.params.id;
  try {
    const match=await Match.findOne({matchId});
    if (!match) {
      return res.status(404).json({ message: "Match not found" });
    }
    return res.json({ leaderboard: await predictions.leaderboard(matchId,match.cycle) });
  } catch (error) {
    console.error("Leaderboard error:", error.name);
    return res.status(500).json({ message: "Unable to load leaderboard" });
  }
};

async function getMyPredictions(req, res) {
  const match=await Match.findOne({matchId:req.params.id});
  if(!match) return res.status(404).json({message:"Match not found"});
  const rows = await Prediction.find({
    cycle:require("../services/demo").cycleFilter(match.cycle),
    matchId: req.params.id,
    userId: req.user._id,
  })
    .select("innings over bucket scored points")
    .sort({ innings: -1, over: -1 })
    .lean();
  return res.json({ predictions: rows });
}

module.exports = { submitPrediction, getLeaderboard, getMyPredictions };
