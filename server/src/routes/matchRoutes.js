const express = require("express");
const askMatch = require("../controllers/askController");
const { postChat, getChat } = require("../controllers/chatController");
const {
  submitPrediction,
  getLeaderboard,
  getMyPredictions,
} = require("../controllers/predictionController");
const { protect, authorize } = require("../middleware/authMiddleware");
const {
  simulateMatch,
  getMatches,
  getMatchScoreboard,
  getMatchBalls,
} = require("../controllers/matchController");

const router = express.Router();

router.get("/", getMatches);
const push=require("../services/push");
router.get("/:id/push-key",(req,res)=>res.json({key:push.key()}));
router.post("/:id/push",protect,push.register);
router.post("/:id/push/remove",protect,push.unregister);
router.post("/:id/ask", askMatch);
router.post("/:id/chat", protect, postChat);
router.get("/:id/chat", getChat);
router.get("/:id/predictions/me", protect, getMyPredictions);
router.post("/:id/predictions", protect, authorize("fan"), submitPrediction);
router.get("/:id/leaderboard", getLeaderboard);
router.post("/:id/simulate", protect, authorize("admin"), simulateMatch);

// GET /api/matches/:id/scoreboard
router.get("/:id/scoreboard", getMatchScoreboard);
router.get("/:id/balls", getMatchBalls);

module.exports = router;
