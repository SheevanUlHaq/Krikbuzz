import {useState} from "react";
import {Bell, BellOff, ChartNoAxesColumn, StepForward, Sparkles, BookOpen} from "lucide-react";
import {request} from "../services/liveMatchService";

import {enablePush,disablePush} from "../services/wickets";
export function WicketAlerts({matchId,token}){
 const storage="wickets:"+matchId;
 const [mode,setMode]=useState(()=>window.Notification?.permission==="granted" && localStorage.getItem(storage));
 const enabled=!!mode;
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 if(!window.Notification)return null;
 async function toggle(){
  if(busy)return;
  setBusy(true);
  setError("");
  try{
  if(!enabled && await Notification.requestPermission()!=="granted"){
    setError("Enable notifications in browser settings.");return;
  }
    if(enabled){
      if(mode==="push")await disablePush(matchId,token);
      localStorage.removeItem(storage);
      setMode(null);
    }else{
      const next=await enablePush(matchId,token)?"push":"on";
      localStorage.setItem(storage,next);
      setMode(next);
    }
  }catch{setError("Unable to change alerts. Please retry.");}
  finally{setBusy(false);}
 }
 return <div><button disabled={busy} aria-label="Wicket alerts" className="alert-toggle" onClick={toggle} aria-pressed={enabled}>
 {enabled?<Bell size={16}/>:<BellOff size={16}/>} Wicket alerts
 </button>{enabled && <p className="text-xs" role="status">{mode==="push"?"Background alerts on":"While open only"}</p>}
 {error && <p role="alert">{error}</p>}</div>;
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
 </section>;
}

export function Highlights({score}) {
  return <section className="card panel innings-recap">
    <div className="row flex-wrap gap-2">
      <h2><BookOpen/>Innings highlights</h2>
      {score.aiSummary && <small className="ai-label"><Sparkles size={13}/>AI-selected</small>}
    </div>
    {score.summaryCycle && <p className="text-sm mt-2">Game {score.summaryCycle}</p>}
    <ul>{score.summary.map(line => <li key={line}>{line}</li>)}</ul>
  </section>;
}

export function Simulator({session, path, expire, score, connection}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function advance() {
    setBusy(true);
    setMessage("");
    try {
      const {ball} = await request(path + "simulate", {}, session.token);
      setMessage("Delivery " + ball.seq + " added · " + ball.commentary);
    } catch (error) {
      if (error.status === 401) expire();
      else setMessage(error.status ? error.message : "Check the feed before retrying.");
    } finally {
      setBusy(false);
    }
  }
  return <section className="card panel" id="predict">
    <h2><StepForward/>Admin simulator</h2>
    <p className="my-3">Add one delivery for everyone watching. Automatic play continues.</p>
    <button className="primary w-full" onClick={advance}
      disabled={busy || connection !== "Live" || score?.status !== "live"}>
      {busy ? "Adding delivery…" : "Simulate one ball"}
    </button>
    <p role="status" className="mt-2 text-sm">{message}</p>
  </section>;
}
