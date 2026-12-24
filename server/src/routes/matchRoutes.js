const express = require("express");
const {
  getMatchScoreboard,
  getMatchBalls,
} = require("../controllers/matchController");

const router = express.Router();

// GET /api/matches/:id/scoreboard
router.get("/:id/scoreboard", getMatchScoreboard);
router.get("/:id/balls", getMatchBalls);

module.exports = router;
