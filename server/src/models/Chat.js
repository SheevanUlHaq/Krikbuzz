const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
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

    userName: {
      type: String,
      required: true,
    },

    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    moderationStatus: {
      type: String,
      enum: ["pending", "approved", "blocked"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  },
);

chatSchema.index({ matchId: 1, createdAt: -1 });

const Chat = mongoose.model("Chat", chatSchema);

module.exports = Chat;
