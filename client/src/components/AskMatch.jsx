import { Activity, ArrowUp, Crown, History, Layers, Mic, Sparkles, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { request } from "../services/liveMatchService";
import "./ask.css";

const shortcuts = [
  ["recent", "Last five balls", Layers, /^(?:what happened (?:in|on) (?:the )?)?last (?:5|five) (?:balls|deliveries)$/i],
  ["top", "Top scorer", Crown, /^(?:who(?: is|'s) (?:the )?)?(?:top scorer|leading scorer|highest run scorer)$/i],
  ["rate", "Run rate", Activity, /^(?:what(?: is|'s) (?:the )?)?(?:current )?(?:run rate|crr)$/i],
  ["previous", "Previous over", History, /^(?:how many )?(?:runs (?:were scored )?in (?:the )?)?(?:previous|last) over$/i],
];

function Deliveries({ rows }) {
  const runs = rows.reduce((n, b) => n + b.runs + b.extras, 0);
  const wickets = rows.filter(b => b.isWicket).length;
  return <>
    <h3>{runs} {runs === 1 ? "run" : "runs"} <span>· {wickets} {wickets === 1 ? "wicket" : "wickets"}</span></h3>
    <ol className="ask-balls">
      {rows.map(b => {
        const extra = {wide:"Wd", "no-ball":"Nb", bye:"B", "leg-bye":"Lb"}[b.extraType];
        const label = b.isWicket ? "W" : extra || b.runs + b.extras;
        const tone = b.isWicket ? "out" : extra ? "extra" : b.runs >= 4 ? "boundary" : "";
        return <li key={b.seq}>
          <b className={tone} title={b.extraType || (b.isWicket ? "Wicket" : label + " runs")}>{label}</b>
          <small>{b.over}.{b.ballInOver}</small>
        </li>;
      })}
    </ol>
  </>;
}

function Insight({ kind, score, balls }) {
  const [overs, part] = score.overs.split(".").map(Number);
  const legal = overs * 6 + part;
  if (kind === "rate") {
    if (!legal) return "Run rate will appear after the first legal ball.";
    return <>
      <h3>{score.runRate.toFixed(2)} <span>runs per over</span></h3>
      <p>{score.battingTeam} scored {score.runs} runs from {legal} legal {legal === 1 ? "ball" : "balls"}.</p>
    </>;
  }
  if (kind === "top") {
    const best = Math.max(...score.batting.map(p => p.runs));
    if (!score.batting.length) return "No batting figures yet.";
    return score.batting.filter(p => p.runs === best).map(p =>
      <div className="ask-player" key={p.name}>
        <h3>{p.name} <span>{p.runs}{!p.out && "*"} ({p.balls})</span></h3>
        <p>{p.fours} fours · {p.sixes} sixes · Strike rate {p.balls ? (100 * p.runs / p.balls).toFixed(1) : "–"}</p>
      </div>);
  }
  const current = balls.filter(b => b.innings === score.innings && (b.cycle || 1) === (score.cycle || 1) && b.seq <= score.latestSeq);
  if (kind === "previous") {
    if (!overs) return "The first over is still in progress.";
    const previous = score.previousOver ?? current.filter(b => b.over === overs - 1);
    if (previous.filter(b => b.isLegal !== false).length < 6) return "Waiting for the full over…";
    return <Deliveries rows={previous} />;
  }
  return current.length ? <Deliveries rows={current.slice(-5)} /> : "Waiting for deliveries…";
}

export default function AskMatch({ path, active, score, balls, connection }) {
  const [draft, setDraft] = useState("");
  const [kind, setKind] = useState("recent");
  const [reply, setReply] = useState(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const microphone = useRef(null);
  const version = useRef(0);
  const Voice = window.SpeechRecognition || window.webkitSpeechRecognition;
  useEffect(() => {
    if (active) return () => microphone.current?.abort();
  }, [active]);

  function dictate() {
    if (microphone.current) return microphone.current.abort();
    setError("");
    try {
      const recognition = new Voice();
      microphone.current = recognition;
      recognition.lang = "en-IN";
      recognition.onresult = e => setDraft(e.results[0][0].transcript.slice(0, 300));
      recognition.onerror = e => {
        if (e.error !== "aborted") setError("Voice input unavailable. Type your question instead.");
      };
      recognition.onend = () => { microphone.current = null; setListening(false); };
      recognition.start();
      setListening(true);
    } catch {
      microphone.current = null;
      setListening(false);
      setError("Microphone unavailable.");
    }
  }

  function select(id) {
    version.current++;
    microphone.current?.abort();
    setKind(id);
    setReply(null);
    setError("");
  }

  const busy = reply?.pending;
  async function submit(event) {
    event.preventDefault();
    const question = draft.trim();
    if (!question || busy || listening) return;
    const shortcut = shortcuts.find(([, , , pattern]) => pattern.test(question.replace(/[?.!]+$/, "").trim()));
    select(shortcut?.[0] ?? "custom");
    setDraft("");
    if (shortcut) return;
    const id = version.current;
    setReply({ question, pending: true });
    try {
      const result = await request(path + "ask", { question });
      if (id !== version.current) return;
      if (shortcuts.some(([key]) => key === result.kind)) select(result.kind);
      else setReply({ question, answer: result.answer });
    } catch (e) {
      if (id !== version.current) return;
      setDraft(question);
      setReply({ question, answer: e.status ? e.message : "Could not reach the match server. Please try again." });
    }
  }

  const title = kind === "previous" && parseInt(score?.overs) > 0
    ? "Over " + parseInt(score.overs) : shortcuts.find(([id]) => id === kind)?.[1];
  return <form onSubmit={submit} className="panel ask-match">
    <div className="ask-options">
      {shortcuts.map(([id, label, Icon]) =>
        <button type="button" key={id} aria-pressed={kind === id} onClick={() => select(id)}>
          <Icon size={15}/>{label}
        </button>)}
    </div>
    <section className="ask-answer" role="status" aria-live={active ? "polite" : "off"}>
      {reply ? <>
        <div className="ask-prompt"><Sparkles size={16}/>{reply.question}</div>
        <p className="ask-text">{busy ? "Checking the match…" : reply.answer}</p>
      </> : score ? <>
        <div className="ask-caption"><strong>{title}</strong>
          <span>{connection !== "Live" && connection + " · "}{score.battingTeam} · {score.overs} ov</span>
        </div>
        <Insight {...{ kind, score, balls }}/>
      </> : "Loading match data…"}
    </section>
    <div className="ask-compose">
      <Sparkles size={18} aria-hidden="true"/>
      <input id="question" aria-label="Ask the Match" maxLength={300} value={draft}
        disabled={busy || listening} placeholder={listening ? "Listening…" : "Ask about this innings…"}
        onChange={e => setDraft(e.target.value)} />
      {Voice && <button type="button" aria-label={listening ? "Stop dictation" : "Dictate question"}
        aria-pressed={listening} onClick={dictate} disabled={busy}>
        {listening ? <Square size={16}/> : <Mic size={18}/>}
      </button>}
      <button className="ask-send" aria-label="Ask" disabled={busy || listening || !draft.trim()}><ArrowUp size={20}/></button>
    </div>
    {error && <p role="alert">{error}</p>}
  </form>;
}
