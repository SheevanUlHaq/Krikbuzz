const mongoose = require("mongoose");

const ballSchema = new mongoose.Schema(
  {
    cycle: {type:Number,default:1,min:1},
    matchId: {
      type: String,
      required: true,
      default: "demo",
    },

    seq: {
      type: Number,
      required: true,
      min: 1,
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
    },

    ballInOver: {
      type: Number,
      required: true,
      min: 1,
      max: 6,
    },

    batter: {
      type: String,
      required: true,
    },

    bowler: {
      type: String,
      required: true,
    },

    runs: {
      type: Number,
      default: 0,
      min: 0,
    },

    extras: {
      type: Number,
      default: 0,
      min: 0,
    },

    extraType: {
      type: String,
      enum: ["wide", "no-ball", "bye", "leg-bye", null],
      default: null,
    },

    isLegal: {
      type: Boolean,
      default: true,
    },

    isWicket: {
      type: Boolean,
      default: false,
    },

    wicketType: {
      type: String,
      default: null,
    },

    aiCommentary: { type: Boolean, default: false },
    commentary: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

// Every sequence number must be unique within a match.
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

ballSchema.index({matchId:1,cycle:1,innings:1,seq:1});
const Ball = mongoose.model("Ball", ballSchema);

module.exports = Ball;
