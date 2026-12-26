const mongoose = require("mongoose");

const predictionSchema = new mongoose.Schema(
  {
    cycle: {type:Number,default:1,min:1},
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
      min: 0,
      max: 19,
      validate: Number.isInteger,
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
  { matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 },
  { unique: true },
);

predictionSchema.index({ matchId: 1, scored: 1, innings: 1, over: 1 });
const Prediction = mongoose.model("Prediction", predictionSchema);

module.exports = Prediction;
