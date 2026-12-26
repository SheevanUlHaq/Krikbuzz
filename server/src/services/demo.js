const Match = require("../models/Match");
const Prediction = require("../models/Prediction");

// Older data predates cycle numbering.
const cycleFilter = (cycle = 1) => cycle === 1 ? { $in: [null, 1] } : cycle;

async function prepareDemo(){
 await Prediction.init();
 const legacy = "matchId_1_userId_1_innings_1_over_1";
 const indexes = await Prediction.listIndexes();
 if(indexes.some(i=>i.name===legacy && i.unique)){
   if(!indexes.some(i=>i.name==="matchId_1_cycle_1_userId_1_innings_1_over_1" && i.unique)) throw new Error("Missing cycle index");
   await Prediction.updateMany({cycle:{$exists:false}},{$set:{cycle:1}});
   await Prediction.collection.dropIndex(legacy);
 }
 await Match.updateOne({matchId:"demo"},{$setOnInsert:{
   matchId:"demo",teamA:"India",teamB:"Australia",battingTeam:"India",bowlingTeam:"Australia", status:"live"
 }},{upsert:true});
}
async function restart(match){
 match.previousResult=match.winner ? match.winner+" won game "+match.cycle : "Game "+match.cycle+" tied";
 Object.assign(match,{cycle:match.cycle+1,currentInnings:1,target:null,winner:null,result:null,status:"live",
 battingTeam:match.teamA,bowlingTeam:match.teamB});
 await match.save();
}
module.exports={prepareDemo,cycleFilter,restart};
