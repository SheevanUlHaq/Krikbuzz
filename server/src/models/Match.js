const mongoose = require("mongoose");

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
    },

    teamA: {
      type: String,
      required: true,
    },

    teamB: {
      type: String,
      required: true,
    },

    venue: {
      type: String,
      default: "Demo Stadium",
    },

    status: {
      type: String,
      enum: ["live", "completed", "upcoming"],
      default: "live",
    },

    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },

    battingTeam: {
      type: String,
      required: true,
    },

    bowlingTeam: {
      type: String,
      required: true,
    },
  },
  {
    timestamps: true,
  },
);

const Match = mongoose.model("Match", matchSchema);

module.exports = Match;
