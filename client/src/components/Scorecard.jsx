import {WicketAlerts} from "./MatchExtras";
import { MapPin, Radio } from "lucide-react";

function Flag({ team }) {
  if (team === "India")
    return (
      <svg viewBox="0 0 60 40" aria-hidden="true">
        <path fill="#ff943b" d="M0 0h60v40H0z" />
        <path fill="#fff" d="M0 13h60v14H0z" />
        <path fill="#16864a" d="M0 27h60v13H0z" />
        <circle cx="30" cy="20" r="5.8" fill="none" stroke="#19317b" />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d="M30 14v12"
            transform={`rotate(${i * 15} 30 20)`}
            stroke="#19317b"
            strokeWidth=".4"
          />
        ))}
      </svg>
    );
  if (team === "Australia")
    return (
      <svg viewBox="0 0 60 40" aria-hidden="true">
        <path fill="#143480" d="M0 0h60v40H0z" />
        <path stroke="#fff" strokeWidth="4" d="M0 0l28 18M28 0L0 18" />
        <path stroke="#e33546" strokeWidth="1.5" d="M0 0l28 18M28 0L0 18" />
        <path stroke="#fff" strokeWidth="6" d="M0 9h29M14 0v19" />
        <path stroke="#da2339" strokeWidth="3" d="M0 9h29M14 0v19" />
        {[
          [14, 29, 1],
          [44, 6, 0.57],
          [36, 17, 0.57],
          [53, 14, 0.57],
          [45, 33, 0.57],
          [48, 21, 0.35],
        ].map(([x, y, s]) => (
          <path
            key={x}
            transform={`translate(${x} ${y}) scale(${s})`}
            fill="white"
            d="M0 -7 1 -2 6 -4 3 0 7 2 2 2 3 7 0 4 -3 7 -2 2 -7 2 -3 0 -6 -4 -1 -2Z"
          />
        ))}
      </svg>
    );
  return <span>{team.slice(0, 3)}</span>;
}

export function Outcome({ ball: b }) {
  const label = b.isWicket
    ? "W"
    : b.extraType
      ? { wide: "Wd", "no-ball": "Nb", bye: "B", "leg-bye": "Lb" }[b.extraType]
      : b.runs;
  return (
    <b
      className={
        "outcome " + (b.isWicket ? "wicket" : b.runs >= 4 ? "boundary" : "")
      }
    >
      {label}
    </b>
  );
}

export default function Scorecard({ match, score: s, balls, connection, token }) {
  const first = s.first;
  const recent = balls.filter((b) => b.innings === s.innings && (b.cycle||1)===(s.cycle||1)).slice(-6);
  const done = s.status === "completed";
  const [overs, ballsInOver] = s.overs.split(".").map(Number);
  const left = Math.max(0, 120 - overs * 6 - ballsInOver);
  return (
    <>
      <div className="row mb-4 flex-wrap gap-2">
        <h1>Match centre</h1>
        <div className="flex items-center flex-wrap gap-3"><WicketAlerts matchId={match.matchId} token={token}/><span className="connection" data-state={connection} role="status">
          <Radio size={16} />
          {connection === "Live" ? "Connected" : connection === "Syncing" ? "Syncing deliveries…" : connection}
        </span></div>
      </div>
      {connection === "Reconnecting" && <p className="network-note">Reconnecting… Missed deliveries will replay automatically.</p>}
      {connection === "Offline" && <p className="network-note">Offline · Showing the last saved score.</p>}
      <section className="hero card" aria-label="Scoreboard">
        <div className="meta">
          <strong className={s.status}>{connection==="Offline"?"Offline":s.status}</strong> T20 · Simulated · Game {s.cycle||1}{" "}
          <span className="venue">
            <MapPin size={14} />
            {match.venue}
          </span>
        </div>
        <div className="scoregrid">
          <div>
            {[s.battingTeam, s.bowlingTeam].map((team, i) => (
              <div className="team" key={team}>
                <Flag team={team} />
                <h2>{team}</h2>
                {!i ? (
                  <div>
                    <b>
                      {s.runs}/{s.wickets}
                    </b>{" "}
                    <small>({s.overs})</small>
                  </div>
                ) : first ? (
                  <div>
                    <b>
                      {first.totalRuns}/{first.wickets}
                    </b>{" "}
                    <small>
                      ({Math.floor(first.legalBalls / 6)}.{first.legalBalls % 6}
                      )
                    </small>
                  </div>
                ) : (
                  <small>Yet to bat</small>
                )}
              </div>
            ))}
          </div>
          <div className="telemetry">
            <div className="row">
              Run rate <b>{s.runRate.toFixed(2)}</b>
            </div>
            <div className="row">
              {s.target ? "Target" : "Overs left"}{" "}
              <b>{s.target || Math.floor(left / 6) + "." + (left % 6)}</b>
            </div>
            <p className="mb-2 mt-4">Last six deliveries</p>
            <div className="flex gap-2">
              {recent.map((b) => (
                <Outcome key={b.seq} ball={b} />
              ))}
              {!recent.length && "Waiting for play"}
            </div>
          </div>
        </div>
        <p className="accent font-semibold" role="status">
          {done
            ? s.winner
              ? s.winner + " won the match"
              : "Match tied"
            : s.status === "upcoming"
              ? "Match scheduled"
              : s.target
                ? s.battingTeam +
                  " need " +
                  Math.max(0, s.target - s.runs) +
                  " runs to win"
                : "1st innings · " + s.battingTeam + " batting"}
        </p>
      {s.previousResult && <p>{s.previousResult}</p>}
      </section>
    </>
  );
}
