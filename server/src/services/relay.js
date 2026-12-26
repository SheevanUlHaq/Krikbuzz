// The secondary handles only sockets. All mutations go to the primary.
const topic="krikbuzz:v1";
let publisher;
async function startRelay(replica,receive,disconnect){
 if(!process.env.REDIS_URL){
  if(replica)throw Error("Replica needs REDIS_URL");
  return;
 }
 const redis=require("redis").createClient({url:process.env.REDIS_URL,disableOfflineQueue:true});
 redis.on("error",()=>console.error("Redis connection unavailable"));
 redis.on("reconnecting",()=>{ if(replica)disconnect(); });
 await redis.connect();
 if(replica){
  await redis.subscribe(topic,raw=>{
    try{const {id,event}=JSON.parse(raw);receive(id,event);}
    catch{console.error("Invalid relay message");}
  });
 }else publisher=redis;
}
function forward(id,event){
 if(publisher)publisher.publish(topic,JSON.stringify({id,event})).catch(()=>console.error("Redis delivery failed"));
}
module.exports={startRelay,forward};
