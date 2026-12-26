const test=require("node:test");
const assert=require("node:assert/strict");
const {players,figures}=require("../src/services/players");
const match={battingTeam:"India",bowlingTeam:"Australia"};
test("rotate strike, replace dismissed batters and rotate bowlers",()=>{
 const dot={isLegal:true,runs:0,extras:0};
 const first=players(match,[]);
 const odd=players(match,[{...dot,runs:1}]);
 assert.notEqual(first.batter,odd.batter);
 const wicket=players(match,[{...dot,isWicket:true}]);
 assert.ok(![first.batter,odd.batter].includes(wicket.batter));
 const over=players(match,Array(6).fill(dot));
 assert.equal(odd.batter,over.batter);
 assert.notEqual(first.bowler,over.bowler);
 const stats=figures([{...first,...dot,runs:4},{...first,...dot,extraType:"bye",extras:1}]);
 assert.equal(stats.batting[0].runs,4);
 assert.equal(stats.bowling[0].runs,4);
});
