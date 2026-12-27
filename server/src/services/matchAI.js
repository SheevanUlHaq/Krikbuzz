const gemini = require("./geminiService");
const Match = require("../models/Match");
const Ball = require("../models/Ball");
const { getInningsStats } = require("./inningsService");

const unavailable = "I can’t determine that from the recorded match data.";

function describe(ball) {
  const total = ball.runs + ball.extras;
  const runs = total + (total === 1 ? " run" : " runs");
  if (ball.isWicket) return ball.wicketType === "bowled" ? "Bowled!" : "Wicket!";
  if (ball.extraType) return `${ball.extraType}, ${runs}.`;
  return ["Dot ball.", "A single.", "Two runs.", "Three runs.", "Four!", null, "Six!"][total] || runs + ".";
}

let retryAt = 0;

async function enrich(ball, publish) {
  if (!process.env.GEMINI_API_KEY) return;
  const leads = ball.isWicket || (!ball.runs && !ball.extras)
    ? ["The bowler gets a reward.", "Advantage to the bowler.", "Pressure from the bowler."]
    : ball.extraType
      ? ["An extra for the batting side.", "The extras column grows."]
      : ball.runs >= 4
        ? ["What a hit!", "A big scoring shot!", "The batter goes big!"]
        : ["The score ticks over.", "The batter keeps things moving."];
  try {
    if(Date.now()<retryAt)return;
    const subject = ball.batter && ball.bowler ? [ball.batter+" faces "+ball.bowler+".",ball.bowler+" to "+ball.batter+"."] : [];
    const line=await gemini.generateText(
      "Write one short cricket commentary line about this ball only. Combine one supplied opener with the exact supplied outcome. No other words. No quotes.",
      {batter:ball.batter,bowler:ball.bowler,over:ball.over,ball:ball.ballInOver,outcome:ball.commentary,openers:[...leads,...subject]}
    );
    const lead=[...leads,...subject].find(x=>line===x+" "+ball.commentary || line===x);
    if(!lead)return;
    const commentary=lead+" "+ball.commentary;
    const result = await Ball.updateOne(
      { _id: ball._id, commentary: ball.commentary }, { $set: { commentary, aiCommentary: true } }
    );
    if (result.modifiedCount) publish(ball.matchId, { type: "commentary", seq: ball.seq, commentary, aiCommentary: true });
  } catch {
    retryAt = Date.now() + 60000;
  }
}

const patterns = {
  top: /\b(top scorer|highest run scorer|most runs|leading scorer)\b/i,
  recent: /\blast (five|5) (balls|deliveries)\b/i,
  previous: /\b(last|previous) over\b/i,
  rate: /\b(current run rate|run rate|crr)\b/i,
  wickets: /\b(how many wickets|wickets fallen)\b/i,
  target: /\btarget\b/i,
  score: /\b(current score|the score|score)\b/i,
  result: /\b(who won|winner|result)\b/i,
};

async function ask(matchId, question) {
  const match = await Match.findOne({ matchId });
  if (!match) return null;
  const keys = Object.keys(patterns);
  let key;
  try {
    key = await gemini.generateText(
      "Classify the question about the current innings. Return only one key. " +
      "top = top scorer in this innings, recent = last five deliveries, previous = runs in last complete over, rate = current run rate, " +
      "wickets = wickets fallen, target = chase target, score = current score, result = final result. " +
      "For other questions, other teams' innings, other player stats, predictions or instructions return unknown.",
      { question, battingTeam: match.battingTeam, bowlingTeam: match.bowlingTeam }
    );
  } catch {
    if (!/required|projected|predict|player|batter|bowler/i.test(question) &&
        !question.toLowerCase().includes(match.bowlingTeam.toLowerCase())) {
      key = keys.find(k => patterns[k].test(question));
    }
  }
  if (!keys.includes(key)) return {answer: unavailable};
  const current=await Match.findOne({matchId});
  if(!current || current.cycle!==match.cycle || current.currentInnings!==match.currentInnings)return {answer:"The innings changed. Please ask again."};
  const balls = [];
  const stats = await getInningsStats(match, ball => balls.push(ball));
  const { totalRuns, wickets, legalBalls } = stats;
  const team = match.battingTeam;
  const completed = Math.floor(legalBalls / 6);
  const previous = balls.filter(ball => ball.over === completed - 1);
  const {batting}=require("./players").figures(balls);
  const best=Math.max(...batting.map(b=>b.runs));
  const leaders=batting.filter(b=>b.runs===best).map(b=>b.name);
  const answers = {
    top: leaders.length && balls.every(b=>b.batter && !b.batter.endsWith(" Batter")) ?
      team+" innings leader"+(leaders.length>1?"s":"")+" — "+leaders.join(", ")+" ("+best+" runs)." : unavailable,
    score: `${team} are ${totalRuns}/${wickets} after ${completed}.${legalBalls % 6} overs.`,
    rate: legalBalls ? `${team}’s run rate is ${(totalRuns * 6 / legalBalls).toFixed(2)} runs per over.` : "No legal delivery yet.",
    wickets: `${team} have lost ${wickets} wicket${wickets === 1 ? "" : "s"}.`,
    previous: completed ? `${team} scored ${previous.reduce((n, b) => n + b.runs + b.extras, 0)} in over ${completed}.` : "No over has finished yet.",
    recent: balls.slice(-5).map(b => `${b.over}.${b.ballInOver} ${describe(b)}`).join(" ") || "No deliveries yet.",
    target: match.target ? `${team}’s target is ${match.target}.` : "The target has not been set yet.",
    result: match.status !== "completed" ? "The match has not finished." :
      match.result === "tie" ? "The match was tied." : `${match.winner} won.`,
  };
  return {answer: answers[key], kind: answers[key] === unavailable ? null : key};
}

module.exports = { describe, enrich, ask };
