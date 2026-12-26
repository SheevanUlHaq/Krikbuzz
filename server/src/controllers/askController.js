const { ask } = require("../services/matchAI");
const nextRequest = new Map();

module.exports = async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question.trim() : "";
  if (!question || question.length > 300) {
    return res.status(400).json({ message: "Enter a question of 1 to 300 characters." });
  }
  const now = Date.now();
  if (nextRequest.get(req.ip) > now) {
    return res.status(429).json({ message: "Please wait two seconds between questions." });
  }
  if (process.env.GEMINI_API_KEY) {
    nextRequest.set(req.ip, now + 2000);
    setTimeout(() => {
      if (nextRequest.get(req.ip) <= Date.now()) nextRequest.delete(req.ip);
    }, 2100).unref();
  }
  try {
    const answer = await ask(req.params.id, question);
    if (answer === null) return res.status(404).json({ message: "Match not found" });
    return res.json({ answer });
  } catch {
    return res.status(500).json({ message: "Could not load match data." });
  }
};
