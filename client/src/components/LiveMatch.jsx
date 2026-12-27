import {notifyWicket} from "../services/wickets";
import {Stats, Highlights, Simulator} from "./MatchExtras";
import { useEffect, useState } from "react";
import { RefreshCw, Send, Trophy, Crosshair, ShieldCheck, Sparkles } from "lucide-react";
import connect, { request } from "../services/liveMatchService";
import AskMatch from "./AskMatch";
import Scorecard, { Outcome } from "./Scorecard";

function mergeMessages(rows, incoming) {
  return Array.from(
    new Map([...rows, ...incoming].map((m) => [m.id, m])).values(),
  )
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    .slice(-50);
}

function Chat({ session, signIn, expire, path, messages, add }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const { message } = await request(path + "chat", { text }, session.token);
      add((rows) => mergeMessages(rows, [message]));
      setText("");
    } catch (err) {
      if (err.status === 401) expire();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="panel">
      <div className="moderation"><ShieldCheck size={16}/> AI-moderated chat</div>
      {session ? (
        <form onSubmit={submit} className="flex gap-2">
          <input
            aria-label="Chat message"
            placeholder="Share your take…"
            value={text}
            disabled={busy}
            maxLength={500}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            className="primary"
            disabled={busy || !text.trim()}
            aria-label="Send message"
          >
            {busy ? "Checking…" : <Send size={18} />}
          </button>
        </form>
      ) : (
        <button className="primary" onClick={signIn}>
          Sign in to chat
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      <div aria-live="polite" className="max-h-96 overflow-auto">
        {!messages.length && (
          <p className="py-5">No messages yet. Start the conversation.</p>
        )}
        {messages
          .slice()
          .reverse()
          .map((m) => (
            <div key={m.id} className="entry break-words">
              <b className="accent">{m.userName}</b>
              <p>{m.text}</p>
            </div>
          ))}
      </div>
    </div>
  );
}

function Predictions({ session, signIn, expire, path, score, refresh }) {
  const [choice, choose] = useState(null);
  const [mine, save] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const over = score?.nextOver;
  const innings = score?.innings;
  const bucket =
    choice?.over === over && choice?.innings === innings ? choice?.bucket : "";
  const token = session?.token;
  useEffect(() => {
    let active = true;
    if (token)
      request(path + "predictions/me", null, token)
        .then((data) => {
          if (active) save(data.predictions);
        })
        .catch(() => {
          if (active) setError("Could not refresh your picks.");
        });
    return () => {
      active = false;
    };
  }, [path, token, refresh]);
  const pick = mine.find((p) => p.innings === innings && p.over === over);
  async function send() {
    if (!session) return signIn();
    setBusy(true);
    setError("");
    try {
      const { prediction } = await request(
        path + "predictions",
        { innings, over, bucket,cycle:score.cycle },
        token,
      );
      save((rows) => [
        prediction,
        ...rows.filter((p) => p._id !== prediction._id),
      ]);
    } catch (err) {
      if (err.status === 401) expire();
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card panel" id="predict">
      <h2>
        <Crosshair />
        Predict the over
      </h2>
      {over == null ? (
        <p className="mt-3">
          {score?.status === "completed"
            ? "Match complete. Predictions are closed."
            : "No upcoming over available."}
        </p>
      ) : (
        <>
          <p className="mt-3">
            How many runs in over <b className="accent">{over + 1}</b>?
          </p>
          <div className="ranges">
            {["0-5", "6-10", "11+"].map((b) => (
              <button
                key={b}
                aria-pressed={(pick?.bucket || bucket) === b}
                disabled={!!pick || busy}
                onClick={() => choose({ bucket: b, over, innings })}
              >
                {b.replace("-", "–")}
              </button>
            ))}
          </div>
          <button
            className="primary w-full"
            onClick={send}
            disabled={busy || !!pick || (!!session && !bucket)}
          >
            {busy
              ? "Saving…"
              : pick
                ? "Prediction saved"
                : session
                  ? "Lock prediction"
                  : "Sign in to predict"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <p className="hint">Exact +10 pts · Adjacent +3 pts</p>
      {session && (
        <section className="my-picks">
          <div className="row">
            <h3>Your picks ({mine.length})</h3>
            <b className="accent">{mine.reduce((sum,p) => sum + (p.scored ? p.points : 0), 0)} pts</b>
          </div>
          {!mine.length && <p>Your picks for this game will appear here.</p>}
          <div className="pick-list">
          {mine.map((p) => (
            <p key={p._id} className="row py-1">
              Inn {p.innings} · Over {p.over + 1} · {p.bucket}
              <b className={p.scored ? "accent" : ""}>
                {p.scored
                  ? "+" + p.points
                  : p.innings < innings || score.status === "completed"
                    ? "Unscored"
                    : "Pending"}
              </b>
            </p>
          ))}
          </div>
        </section>
      )}
    </section>
  );
}

export default function LiveMatch({
  match,
  section,
  navigate,
  session,
  signIn,
  expire,
}) {
  const path = "matches/" + encodeURIComponent(match.matchId) + "/";
  const [balls, setBalls] = useState([]);
  const [score, setScore] = useState(null);
  const [messages, setMessages] = useState([]);
  const [board, setBoard] = useState(null);
  const [connection, status] = useState("Connecting");
  const [error, setError] = useState("");
  const [refresh, reload] = useState(0);
  const [rankingRefresh, refreshRankings] = useState(0);
  const tab = ["ask", "chat"].includes(section) ? section : "feed";
  useEffect(() => {
    let active = true,
      seq = 0,
      ws,
      retry,
      debounce,
      version = 0;
    function remember(data){
      setScore(data);
      try{localStorage.setItem("lastScore",JSON.stringify({score:data, match, time:Date.now()}));}catch{ /* Storage disabled */ }
    }
    async function sync() {
      const id = ++version;
      try {
        const data = await request(path + "scoreboard");
        if (active && id === version) {
          remember(data);
          setError("");
        }
      } catch {
        if (active && id === version) setError("Scoreboard unavailable.");
      }
    }
    function start() {
      if (ws && ws.readyState !== WebSocket.CLOSED) return;
      if (!navigator.onLine) { status("Offline"); return; }
      status(seq ? "Reconnecting" : "Connecting");
      let live=false;
      ws = connect(
        match.matchId,
        seq,
        (ball) => {
          if (!active || ball.seq <= seq) return;
          if(live && ball.seq>seq+1){ws.close();return;}
          seq = ball.seq;
          if(live)notifyWicket(ball);
          setBalls((rows) => [...(rows.at(-1)?.cycle===ball.cycle ? rows.slice(-14):[]), ball]);
          clearTimeout(debounce);
          debounce = setTimeout(sync, 120);
        },
        (state) => {
          if (!active) return;
          live=state==="Live";status(state);
          if (state === "Live") {
            if (seq) sync();
            request(path + "chat")
              .then((data) => {
                if (active)
                  setMessages((rows) => mergeMessages(rows, data.messages));
              })
              .catch(() => {
                if (active) setError("Chat history unavailable.");
              });
          }
        },
        (event) => {
          if (active)
            setBalls((rows) =>
              rows.map((b) =>
                b.seq === event.seq
                  ? { ...b, commentary: event.commentary, aiCommentary: event.aiCommentary }
                  : b,
              ),
            );
        },
        (message) => {
          if (active) setMessages((rows) => mergeMessages(rows, [message]));
        },
        () => { if (active) sync(); },
      );
      ws.onclose = () => {
        if (active) {
          status(navigator.onLine?"Reconnecting":"Offline");
          if (navigator.onLine) retry = setTimeout(start, 2000);
        }
      };
    }
    // Only the first visit needs a recent window. Reconnects always replay every gap.
    request(path+"scoreboard").then(data=>{
      if(!active)return;
      remember(data);
      seq=Math.max(0,(data.latestSeq || 0)-15);
    }).catch(()=>{if(active)sync();}).finally(()=>{if(active)start();});
    function offline(){clearTimeout(retry);status("Offline");ws?.close();}
    function online(){
      clearTimeout(retry);
      start();
    }
    window.addEventListener("offline",offline);
    window.addEventListener("online",online);
    const fallback = setInterval(() => {
      if (ws?.readyState !== WebSocket.OPEN) sync();
    }, 10000);
    return () => {
      active = false;
      window.removeEventListener("offline",offline);
      window.removeEventListener("online",online);
      clearTimeout(retry);
      clearTimeout(debounce);
      clearInterval(fallback);
      ws?.close();
    };
  }, [path, match, refresh]);
  const round = [
    score?.cycle,
    score?.innings,
    score?.nextOver,
    score?.status,
    score?.overs.split(".")[0],
    refresh,
    rankingRefresh,
  ].join("-");
  useEffect(() => {
    let active = true;
    request(path + "leaderboard")
      .then((data) => {
        if (active) setBoard(data.leaderboard);
      })
      .catch(() => {
        if (active) setBoard(false);
      });
    return () => {
      active = false;
    };
  }, [path, round]);
  return (
    <>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setBalls([]);
              reload((n) => n + 1);
            }}
          >
            Retry
          </button>
        </p>
      )}
      {score ? (
        <Scorecard token={session?.token} {...{ match, score, balls, connection }} />
      ) : (
        <p role="status">Loading scoreboard…</p>
      )}
      <div className="columns">
        <div className="grid min-w-0 gap-5"><section className="card" id="activity">
          <div className="tabs">
            {[
              ["feed", "Ball by ball"],
              ["chat", "Fan chat"],
              ["ask", "Ask the Match"],
            ].map(([id, label]) => (
              <button
                key={id}
                aria-pressed={id === tab}
                onClick={() => navigate(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div hidden={tab !== "ask"}>
            <AskMatch key={score?.cycle} path={path} active={tab==="ask"} score={score} balls={balls} connection={connection} />
          </div>
          <div hidden={tab !== "chat"}>
            <Chat
              {...{ session, signIn, expire, path, messages }}
              add={setMessages}
            />
          </div>
          {tab === "feed" && (
            <div className="panel feed" tabIndex={0} aria-label="Latest deliveries">
              {!balls.length && <p className="py-5">Waiting for deliveries…</p>}
              {balls
                .slice()
                .reverse()
                .map((b) => (
                  <div key={b.seq} className="delivery entry">
                    <span>
                      {b.over}.{b.ballInOver}
                    </span>
                    <Outcome ball={b} />
                    <div>
                      <h3>
                        {b.bowler} to {b.batter} <span>· Inn {b.innings}</span>
                      </h3>
                      {b.aiCommentary && <small className="ai-label"><Sparkles size={13}/> AI commentary</small>}
                      <p>
                        {b.commentary ||
                          (b.isWicket ? "Wicket" : b.runs + b.extras + " runs")}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
        {score?.summary?.length > 0 && <Highlights score={score}/>}
        {score && <Stats score={score}/>}</div>
        <div className="grid gap-5">
          {session?.user.role === "admin" ?
            <Simulator {...{session, path, expire, score, connection}}/> :
          <Predictions
            key={(session?.user.id || "guest")+":"+score?.cycle}
            {...{ session, signIn, expire, path, score }}
            refresh={round}
          />}
          <section className="card panel" id="ranking">
            <div className="row">
              <h2>
                <Trophy />
                Leaderboard
              </h2>
              <button
                aria-label="Refresh leaderboard"
                onClick={() => refreshRankings((n) => n + 1)}
              >
                <RefreshCw size={16} />
              </button>
            </div>
            {!board?.length ? (
              <p className="mt-4">
                {board === false
                  ? "Unable to load rankings."
                  : board
                    ? "Rankings appear after the first predicted over finishes."
                    : "Loading rankings…"}
              </p>
            ) : (
              <ol>
                {board.map((user, i) => (
                  <li key={user.userId} className="row entry">
                    <span className="truncate">
                      {i + 1}. {user.name}
                    </span>
                    <b className="accent shrink-0">{user.points} pts</b>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
