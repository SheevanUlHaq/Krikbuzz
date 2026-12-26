const Match = require("../models/Match");
const Chat = require("../models/Chat");
const { moderate, retryAfter } = require("../services/chatService");
const { broadcastChat } = require("../services/websocketService");

async function postChat(req, res) {
  const matchId = req.params.id;
  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  if (!text || text.length > 500) {
    return res.status(400).json({ message: "Enter 1 to 500 characters" });
  }
  const userId = req.user._id;
  const userName = req.user.name;
  const delay = retryAfter(String(userId));
  if (delay) {
    res.set("Retry-After", String(delay));
    return res
      .status(429)
      .json({ message: "Limit of five messages per ten seconds" });
  }
  try {
    if (!(await Match.exists({ matchId }))) {
      return res.status(404).json({ message: "Match not found" });
    }
    let moderationStatus;
    try {
      moderationStatus = await moderate(userName, text);
    } catch {
      return res
        .status(503)
        .json({ message: "Moderation unavailable. Please retry later." });
    }
    if (moderationStatus !== "approved") {
      return res.status(422).json({ message: "Message blocked by moderation" });
    }
    const chat = await Chat.create({
      matchId,
      userId,
      userName,
      text,
      moderationStatus,
    });
    const message = {
      id: chat.id,
      matchId,
      userName,
      text,
      createdAt: chat.createdAt,
    };
    broadcastChat(message);
    return res.status(201).json({ message });
  } catch {
    return res.status(500).json({ message: "Unable to send chat message" });
  }
}

async function getChat(req, res) {
  try {
    const rows = await Chat.find({
      matchId: req.params.id,
      moderationStatus: "approved",
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .select("userName text createdAt");
    const messages = rows
      .reverse()
      .map(({ id, userName, text, createdAt }) => ({
        id,
        userName,
        text,
        createdAt,
      }));
    return res.json({ messages });
  } catch {
    return res.status(500).json({ message: "Unable to load chat" });
  }
}

module.exports = { postChat, getChat };
