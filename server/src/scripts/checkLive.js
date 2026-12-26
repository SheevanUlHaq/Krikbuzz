// Only run against a deployment you control. Compare clocks before remote runs.
const WebSocket=require("ws");
const assert=require("node:assert/strict");
const base=process.argv[2] || "http://localhost:5000";
const sockets=new Set();
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function waitFor(check){
 const deadline=Date.now()+20000;
 while(!check()){
 if(Date.now()>deadline)throw Error("Delivery or handshake timed out");
 await delay(15);
 }
}
function watch(since){
 const ws=new WebSocket(base.replace(/^http/,"ws")+"/ws?matchId=demo&ready=1&since="+since);
 sockets.add(ws);
 const client={ws,last:since,times:new Map(),ready:false};
 ws.on("message",data=>{
 const event=JSON.parse(data);
 if(event.type==="ready")client.ready=true;
 if(event.type!=="ball")return;
 assert.equal(event.seq,event.ball.seq);
 assert.equal(event.seq,client.last+1);
 client.last=event.seq;
 client.times.set(event.seq,{received:Date.now(),created:Date.parse(event.ball.createdAt)});
 });
 return client;
}
async function check(){
 const get=async path=>{
 const r=await fetch(base+"/api/"+path);
 assert.equal(r.status,200);
 return r.json();
 };
 assert.deepEqual(await get("health"),{status:"ok"});
 const {latestSeq}=await get("matches/demo/scoreboard");
 const clients=Array.from({length:50},()=>watch(latestSeq));
 await waitFor(()=>clients.every(c=>c.ready));
 const start=Math.max(...clients.map(c=>c.last));
 await waitFor(()=>clients.every(c=>c.last>=start+4));
 const latencies=[];
 for(let seq=start+1;seq<=start+4;seq++){
 const samples=clients.map(c=>c.times.get(seq));
 for(const row of samples)latencies.push(row.received-row.created);
 if(seq>start+1)assert.ok(samples[0].created-clients[0].times.get(seq-1).created<=3000,"Delivery spacing exceeded 3 seconds");
 }
 console.log("50 clients, 200 deliveries. Worst creation-to-receipt latency (ms)",Math.max(...latencies));
 assert.ok(Math.max(...latencies)<1000 && Math.min(...latencies)>=0);
 const old=clients.pop();
 old.ws.terminate();
 const since=old.last;
 await waitFor(()=>clients[0].last>=since+2);
 const back=watch(since);
 await waitFor(()=>back.ready && back.last>=since+3);
 const {balls}=await get("matches/demo/balls?since="+since);
 assert.deepEqual(balls.slice(0,3).map(b=>b.seq),[since+1,since+2,since+3]);
 console.log("Ordered HTTP and WebSocket replay passed");
}
check().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>{for(const ws of sockets)ws.terminate()});
