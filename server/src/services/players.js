// Fictional demo rosters. Five rotating bowlers each get up to four overs.
const teams = {
 India:["A. Nair","R. Vyas","S. Bose","N. Rana","D. Sen","V. Shah","K. Das","I. Gill","J. Dev","A. Rai","R. Seth"],
 Australia:["L. Stone","T. Vale","C. Reed","H. Finch","B. Lane","A. Park","W. North","J. Hale","M. Ross","P. Green","E. Lake"]
};
function players(match,history){
 const lineup=teams[match.battingTeam] || Array.from({length:11},(_,i)=>match.battingTeam+" "+(i+1));
 let a=0,b=1,next=2,legal=0,freeHit=false;
 for(const ball of history){
   if(ball.isWicket)a=next++;
   else if((ball.runs+ball.extras-(ball.isLegal?0:1))%2) [a,b]=[b,a];
   if(ball.isLegal){
     if(++legal%6===0)[a,b]=[b,a];
     freeHit=false;
   }else if(ball.extraType==="no-ball")freeHit=true;
 }
 const index=6+Math.floor(legal/6)%5;
 return {batter:lineup[a],bowler:teams[match.bowlingTeam]?.[index] || match.bowlingTeam+" "+(index+1),freeHit};
}
function figures(balls){
 const bat=new Map(),bowl=new Map();
 for(const b of balls){
   if(!b.batter || / Batter$/.test(b.batter))continue;
   const p=bat.get(b.batter)||{name:b.batter,runs:0,balls:0,fours:0,sixes:0,out:false};
   const q=bowl.get(b.bowler)||{name:b.bowler,runs:0,balls:0,wickets:0};
   p.runs+=b.runs;
   if(b.extraType!=="wide")p.balls++;
   if(b.runs===4)p.fours++;
   if(b.runs===6)p.sixes++;
   if(b.isWicket){p.out=true;q.wickets++;}
   q.runs+=b.runs+(/bye/.test(b.extraType)?0:b.extras);
   if(b.isLegal)q.balls++;
   bat.set(p.name,p);bowl.set(q.name,q);
 }
 return {batting:[...bat.values()],bowling:[...bowl.values()]};
}
module.exports={players,figures};
