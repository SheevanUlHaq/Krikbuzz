const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      default: "demo",
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    innings: {
      type: Number,
      required: true,
      enum: [1, 2],
    },

    over: {
      type: Number,
      required: true,
      min: 1,
    },

    bucket: {
      type: String,
      required: true,
      enum: ["0-5", "6-10", "11+"],
    },

    points: {
      type: Number,
      default: 0,
      enum: [0, 3, 10],
    },

    scored: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

// One prediction per fan per over per match and innings.
predictionSchema.index(
  { matchId: 1, userId: 1, innings: 1, over: 1 },
  { unique: true },
);

const Prediction = mongoose.model("Prediction", predictionSchema);

module.exports = Prediction;
