const mongoose=require("mongoose");
const push=require("web-push");
const config=()=>process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_CONTACT;
const Subscription=mongoose.model("Subscription",new mongoose.Schema({
 userId:mongoose.Schema.Types.ObjectId,endpoint:{type:String,unique:true},keys:{auth:String,p256dh:String},matchId:String
}));
function validEndpoint(value){
 try{
  const url=new URL(value);
  return url.protocol==="https:" && !url.port && !url.username && !url.password &&
    ["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(url.hostname);
 }catch{return false;}
}
async function register(req,res){
 if(!config())return res.status(503).json({message:"Push unavailable"});
 const {endpoint,keys}=req.body||{};
 if(typeof endpoint!=="string"||endpoint.length>2048||!validEndpoint(endpoint)||
 !/^[a-zA-Z0-9_-]{22}$/.test(keys?.auth)||!/^[a-zA-Z0-9_-]{87}$/.test(keys?.p256dh))
 return res.status(400).json({message:"Invalid subscription"});
 const userId=req.user._id;
 if(await Subscription.countDocuments({userId})>=5 && !await Subscription.exists({userId,endpoint}))
 return res.status(429).json({message:"Device limit reached"});
 await Subscription.updateOne({endpoint},{$set:{keys,userId,matchId:req.params.id}},{upsert:true});
 res.json({enabled:true});
}
async function unregister(req,res){
 const endpoint=req.body?.endpoint;
 if(typeof endpoint!=="string" || !validEndpoint(endpoint))
   return res.status(400).json({message:"Invalid subscription"});
 await Subscription.deleteOne({userId:req.user._id,matchId:req.params.id,endpoint});
 res.json({enabled:false});
}
async function notify(ball){
 if(!ball.isWicket || !config())return;
 const payload=JSON.stringify({body:ball.bowler+" dismisses "+ball.batter+" at "+ball.over+"."+ball.ballInOver,tag:ball.matchId+"-"+ball.seq});
 for await (const sub of Subscription.find({matchId:ball.matchId}).lean().cursor()){
  try{
   await push.sendNotification(sub,payload,{TTL:60,timeout:4000,vapidDetails:{
    subject:process.env.VAPID_CONTACT,publicKey:process.env.VAPID_PUBLIC_KEY,privateKey:process.env.VAPID_PRIVATE_KEY}});
  }catch(e){if([404,410].includes(e.statusCode))await Subscription.deleteOne({_id:sub._id});}
 }
}
module.exports={register,unregister,notify,validEndpoint,key:()=>config()?process.env.VAPID_PUBLIC_KEY:null};
