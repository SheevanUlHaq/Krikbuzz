import Scorecard from "./components/Scorecard";
import { useEffect, useRef, useState } from "react";
import {
  LayoutDashboard,
  Radio,
  Trophy,
  Crosshair,
  MessagesSquare,
  Sparkles,
  LogOut,
  X,
  ChevronDown,
} from "lucide-react";
import { request } from "./services/liveMatchService";
import LiveMatch from "./components/LiveMatch";

const sections = [
  ["overview", "Dashboard", LayoutDashboard],
  ["feed", "Live feed", Radio],
  ["predict", "Predictions", Crosshair],
  ["ranking", "Leaderboard", Trophy],
  ["chat", "Fan chat", MessagesSquare],
  ["ask", "Ask the Match", Sparkles],
];

function Account({ session, save, dialog }) {
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    try {
      const data = await request(
        "auth/" + (signup ? "signup" : "login"),
        Object.fromEntries(new FormData(form)),
      );
      save(data);
      dialog.current.close();
      form.reset();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {session ? (
        <div className="flex items-center gap-2">
          <span className="max-w-28 truncate">{session.user.name}</span>
          <button aria-label="Sign out" onClick={() => save(null)}>
            <LogOut size={18} />
          </button>
        </div>
      ) : (
        <button className="primary" onClick={() => dialog.current.showModal()}>
          Sign in
        </button>
      )}
      <dialog
        ref={dialog}
        onClose={(event) => {
          event.currentTarget.querySelector("form").reset();
          setError("");
          setSignup(false);
        }}
        aria-labelledby="account-title"
        className="card"
      >
        <form onSubmit={submit} className="grid gap-4">
          <div className="row">
            <h2 id="account-title">{signup ? "Join Krikbuzz" : "Sign in"}</h2>
            <button
              type="button"
              aria-label="Close"
              onClick={() => dialog.current.close()}
            >
              <X />
            </button>
          </div>
          {signup && (
            <label>
              Name
              <input required name="name" autoComplete="name" maxLength={60} />
            </label>
          )}
          <label>
            Email
            <input required name="email" type="email" autoComplete="email" />
          </label>
          <label>
            Password
            <input
              required
              name="password"
              type="password"
              minLength={8}
              autoComplete={signup ? "new-password" : "current-password"}
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
          </button>
          <button
            className="accent"
            type="button"
            onClick={() => {
              setSignup(!signup);
              setError("");
            }}
          >
            {signup
              ? "Already registered? Sign in"
              : "New here? Create account"}
          </button>
        </form>
      </dialog>
    </>
  );
}

export default function App() {
  const dialog = useRef(null);
  const [session, setSession] = useState(() =>
    JSON.parse(sessionStorage.getItem("fan") || "null"),
  );
  const [matches, setMatches] = useState(null);
  const [selected, select] = useState("");
  const [failed, fail] = useState(!navigator.onLine);
  const cached=failed && JSON.parse(localStorage.getItem("lastScore")||"null");
  const [section, setSection] = useState("overview");
  const save = (data) => {
    sessionStorage.setItem("fan", JSON.stringify(data));
    setSession(data);
  };
  useEffect(() => {
    let active = true;
    if(!navigator.onLine)return;
    request("matches")
      .then(({ matches }) => {
        if (active) {
          setMatches(matches);
          select(
            (matches.find((m) => m.status === "live") || matches[0])?.matchId ||
              "",
          );
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, []);
  function navigate(id) {
    setSection(id);
    requestAnimationFrame(() => {
      const target = ["feed", "ask", "chat"].includes(id) ? "activity" : id;
      if (id === "overview") window.scrollTo(0, 0);
      else document.getElementById(target)?.scrollIntoView({ block: "start" });
    });
  }
  const match = matches?.find((m) => m.matchId === selected);
  return (
    <>
      <a href="#overview" className="sr-only focus:not-sr-only">
        Skip to match
      </a>
      <aside>
        <div className="brand">
          <img src="/ball.svg" alt="" width="36" />
          Krikbuzz <small>LIVE</small>
        </div>
        <nav aria-label="Match centre">
          {sections.map(([id, label, Icon]) => (
            <button
              key={id}
              aria-current={id === section ? "page" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={19} />
              <span className="hidden lg:inline">{id==="predict" && session?.user.role==="admin" ? "Simulator" : label}</span>
              <span className="lg:hidden">
                {
                  {
                    overview: "Home",
                    feed: "Feed",
                    predict: session?.user.role==="admin" ? "Admin" : "Predict",
                    ranking: "Ranks",
                    chat: "Chat",
                    ask: "Ask",
                  }[id]
                }
              </span>
            </button>
          ))}
        </nav>
        <div className="rules">
          <Trophy size={20} className="accent" />
          <h3>Prediction points</h3>
          <p className="row">
            Exact range <b>+10</b>
          </p>
          <p className="row">
            Adjacent range <b>+3</b>
          </p>
          <p className="row">
            Other range <b>0</b>
          </p>
        </div>
      </aside>
      <header>
        <img
          className="lg:hidden"
          src="/ball.svg"
          width="34"
          alt="Krikbuzz Live"
        />
        <div className="picker">
          <select
            aria-label="Select match"
            value={selected}
            onChange={(e) => {
              select(e.target.value);
              navigate("overview");
            }}
          >
            {matches?.map((m) => (
              <option key={m.matchId} value={m.matchId}>
                {m.teamA} vs {m.teamB} · {m.matchId}
              </option>
            ))}
          </select>
          <ChevronDown size={16} />
        </div>
        <Account session={session} save={save} dialog={dialog} />
      </header>
      <main id="overview">
        {match ? (
          <LiveMatch
            key={selected}
            {...{ match, section, navigate, session }}
            signIn={() => dialog.current.showModal()}
            expire={() => {
              save(null);
              dialog.current.showModal();
            }}
          />
        ) : cached ? (<><p role="status">Offline snapshot · {new Date(cached.time).toLocaleString()} <button className="accent" onClick={()=>location.reload()}>Reconnect</button></p>
        <Scorecard {...cached} balls={[]} connection="Offline"/></>) : failed || matches ? (
          <p role="status">
            {failed ? "Could not load matches." : "No matches available."}{" "}
            <button className="accent" onClick={() => location.reload()}>
              Retry
            </button>
          </p>
        ) : (
          "Loading matches…"
        )}
      </main>
    </>
  );
}
