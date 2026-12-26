const { simulateBall } = require("../services/matchSimulator");
const { getScoreboard } = require("../services/scoreboardService");
const Ball = require("../models/Ball");
const Match = require("../models/Match");

const getMatches = async (req, res) => {
  try {
    const matches = await Match.find().sort({ createdAt: -1 }).lean();
    return res.status(200).json({ matches });
  } catch (error) {
    console.error("Fetch matches error:", error.name);
    return res.status(500).json({ message: "Unable to fetch matches" });
  }
};

// Get live scoreboard
const getMatchScoreboard = async (req, res) => {
  try {
    const scoreboard = await getScoreboard(req.params.id);

    return res.status(200).json(scoreboard);
  } catch (error) {
    console.error("Scoreboard error:", error.name);

    if (error.message === "Match not found") {
      return res.status(404).json({
        message: error.message,
      });
    }

    return res.status(500).json({
      message: "Unable to fetch scoreboard",
    });
  }
};

const getMatchBalls = async (req, res) => {
  try {
    const { id } = req.params;
    const since = Number(req.query.since || 0);

    // Validate sequence number
    if (!Number.isSafeInteger(since) || since < 0) {
      return res.status(400).json({
        message: "Invalid sequence number",
      });
    }

    // Check whether match exists
    const match = await Match.findOne({ matchId: id });

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    // Fetch all deliveries after the given sequence
    const balls = await Ball.find({
      matchId: id,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();

    return res.status(200).json({ balls });
  } catch (error) {
    console.error("Fetch balls error:", error.name);

    return res.status(500).json({
      message: "Unable to fetch match balls",
    });
  }
};

const simulateMatch = async (req, res) => {
  try {
    const { ball, reason } = await simulateBall(req.params.id);
    if (reason === "missing") {
      return res.status(404).json({ message: "Match not found" });
    }
    if (reason === "inactive") {
      return res.status(409).json({ message: "Match is not live" });
    }
    if (reason === "busy") {
      return res.status(409).json({ message: "Delivery in progress, retry shortly" });
    }
    return res.status(201).json({ ball });
  } catch (error) {
    console.error("Simulation error:", error.name);
    return res.status(500).json({ message: "Unable to simulate delivery" });
  }
};

module.exports = { getMatches, getMatchScoreboard, getMatchBalls, simulateMatch };
