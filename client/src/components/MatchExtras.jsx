import {useState} from "react";
import {Bell, BellOff, ChartNoAxesColumn} from "lucide-react";

import {enablePush,disablePush} from "../services/wickets";
export function WicketAlerts({matchId,token}){
 const storage="wickets:"+matchId;
 const [enabled,setEnabled]=useState(!!localStorage.getItem(storage) && window.Notification?.permission==="granted");
 const [error,setError]=useState("");
 if(!window.Notification)return null;
 async function toggle(){
  if(!enabled && await Notification.requestPermission()!=="granted"){
    setError("Enable notifications in browser settings.");return;
  }
  setError("");
  try{
 if(enabled){await disablePush();localStorage.removeItem(storage);}
 else { const push=await enablePush(matchId,token);localStorage.setItem(storage,push?"push":"on");}
 }catch{setError("Unable to change alerts. Please retry.");return;}
  setEnabled(!enabled);
 }
 return <div><button aria-label="Wicket alerts" className="alert-toggle" onClick={toggle} aria-pressed={enabled}>
 {enabled?<Bell size={16}/>:<BellOff size={16}/>} Wicket alerts
 </button>{error && <p role="alert">{error}</p>}</div>;
}

export function Stats({score}){
 const [mode,setMode]=useState("batting");
 const rows=score[mode]||[];
 const batting=mode==="batting";
 return <section className="card panel figures">
 <div className="row flex-wrap"><h2><ChartNoAxesColumn/>Innings {score.innings}</h2>
 <div>{["batting","bowling"].map(id=><button key={id} className="chip capitalize" aria-pressed={mode===id} onClick={()=>setMode(id)}>{id}</button>)}</div></div>
 {rows.length ? <table><caption className="sr-only">Current innings {mode} statistics</caption>
 <thead><tr>{(batting?["Batter","R","B","4s","6s","SR"]:["Bowler","O","R","W","Econ"]).map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map(p=><tr key={p.name}><th scope="row">{p.name}{batting&&!p.out?" *":""}</th>
 {batting?<><td>{p.runs}</td><td>{p.balls}</td><td>{p.fours}</td><td>{p.sixes}</td><td>{p.balls?(p.runs*100/p.balls).toFixed(1):"–"}</td></>:<>
 <td>{Math.floor(p.balls/6)}.{p.balls%6}</td><td>{p.runs}</td><td>{p.wickets}</td><td>{p.balls?(6*p.runs/p.balls).toFixed(1):"–"}</td></>}</tr>)}</tbody>
 </table>:<p className="mt-3">Waiting for player data…</p>}
 <p className="mt-2 text-xs">Simulated players {batting && " · * not out"}</p>
 {score.summary?.length>0 && <details className="highlights"><summary>Last innings highlights</summary>{score.summary.map(line=><p key={line}>{line}</p>)}</details>}
 </section>;
}
