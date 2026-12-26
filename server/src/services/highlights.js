const gemini=require("./geminiService");
const Match=require("../models/Match");
const {figures}=require("./players");

async function summarize(match,team,stats,balls,publish){
 const {batting,bowling}=figures(balls);
 const top=batting.sort((a,b)=>b.runs-a.runs)[0];
 const best=bowling.sort((a,b)=>b.wickets-a.wickets)[0];
 const choices=[
   team+" finished on "+stats.totalRuns+"/"+stats.wickets+".",
   top && top.name+" led with "+top.runs+" runs.",
   balls.filter(b=>b.runs===6).length+" sixes in the innings.",
   best?.wickets ? best.name+" took "+best.wickets+" wickets." : null,
   balls.filter(b=>b.runs===4).length+" fours in the innings.",
 ].filter(Boolean);
 let picks=[0,1,2];
 try{
   const raw=await gemini.generateText("Curate three highlights. Return only a JSON array of three distinct zero-based indices into the supplied list, starting with 0.",choices);
   const ids=JSON.parse(raw);
   if(Array.isArray(ids)&&ids[0]===0&&ids.length===3&&new Set(ids).size===3&&ids.every(i=>Number.isInteger(i)&&choices[i]))picks=ids;
 }catch{ /* Keep the three verified highlights. */ }
 const summary=picks.map(i=>choices[i]);
 const result=await Match.updateOne({_id:match._id,cycle:match.cycle,currentInnings:match.currentInnings,status:match.status},{$set:{summary}});
 if(result.modifiedCount)publish(match.matchId,{type:"summary",summary});
}
module.exports={summarize};
