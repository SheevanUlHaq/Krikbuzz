import {request} from "./liveMatchService";
export async function enablePush(matchId,token){
 if(!token || !navigator.serviceWorker?.controller || !window.PushManager)return false;
 const path="matches/"+encodeURIComponent(matchId)+"/";
 const {key}=await request(path+"push-key");
 if(!key)return false;
 const {pushManager}=await navigator.serviceWorker.ready;
 const sub=await pushManager.getSubscription() || await pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
 await request(path+"push",sub.toJSON(),token);
 return true;
}
export async function disablePush(matchId,token){
 if(!navigator.serviceWorker?.controller)return;
 const sub=await (await navigator.serviceWorker.ready).pushManager?.getSubscription();
 if(!sub)return;
 if(token)await request("matches/"+encodeURIComponent(matchId)+"/push/remove",{endpoint:sub.endpoint},token);
 if(!await sub.unsubscribe())throw new Error("Subscription still active");
}
export function notifyWicket(ball){
 if(!ball.isWicket || localStorage.getItem("wickets:"+ball.matchId)!=="on" || window.Notification?.permission!=="granted")return;
 const body=ball.bowler+" dismisses "+ball.batter+" at "+ball.over+"."+ball.ballInOver;
 const options={body,icon:"/ball.svg",tag:ball.matchId+"-"+ball.seq};
 if(navigator.serviceWorker?.controller)navigator.serviceWorker.ready.then(reg=>reg.showNotification("Wicket!",options)).catch(()=>{});
 else try{new Notification("Wicket!",options);}catch{ /* Browser requires a service worker */ }
}
