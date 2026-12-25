import { useEffect, useRef, useState } from "react";
import connectToLiveMatch from "../services/liveMatchService";

const LiveMatch = () => {
  const [balls, setBalls] = useState([]);
  const [connection, setConnection] = useState("Connecting");

  const lastSeqRef = useRef(0);

  useEffect(() => {
    let ws;
    let reconnectTimer;
    let isActive = true;

    const connect = () => {
      if (!isActive) return;

      setConnection("Connecting");

      ws = connectToLiveMatch(
        "demo",
        lastSeqRef.current,
        (newBall) => {
          if (newBall.seq <= lastSeqRef.current) return;

          lastSeqRef.current = newBall.seq;
          setBalls((prev) => [...prev, newBall]);
        },
        setConnection,
      );

      ws.onclose = () => {
        if (!isActive) return;

        setConnection("Reconnecting");

        reconnectTimer = setTimeout(connect, 2000);
      };
    };

    connect();

    return () => {
      isActive = false;
      clearTimeout(reconnectTimer);

      if (ws) ws.close();
    };
  }, []);

  return (
    <section className="rounded-xl border border-[#292E2B] bg-[#191C1B] p-5 text-white">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Live Match Feed</h2>
          <p className="mt-1 text-sm text-gray-400">
            India vs Australia · Demo Match
          </p>
        </div>

        <span className="rounded-full bg-[#163C2D] px-3 py-1 text-xs text-[#4EDEA3]">
          ● {connection}
        </span>
      </div>

      <div className="space-y-2">
        {balls.length === 0 ? (
          <p className="py-6 text-center text-sm text-gray-400">
            Waiting for live deliveries...
          </p>
        ) : (
          balls
            .slice(-15)
            .reverse()
            .map((ball) => (
              <div
                key={ball.seq}
                className="flex items-center justify-between rounded-lg bg-[#1D201F] px-4 py-3"
              >
                <div>
                  <p className="text-sm font-medium">
                    Over {ball.over}.{ball.ballInOver}
                  </p>
                  <p className="text-xs text-gray-400">Ball #{ball.seq}</p>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-300">
                    {ball.isWicket
                      ? "Wicket"
                      : `${ball.runs + ball.extras} runs`}
                  </span>

                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${
                      ball.isWicket
                        ? "bg-red-500/20 text-red-400"
                        : [4, 6].includes(ball.runs)
                          ? "bg-[#163C2D] text-[#4EDEA3]"
                          : "bg-[#292E2B] text-white"
                    }`}
                  >
                    {ball.isWicket ? "W" : ball.runs + ball.extras}
                  </span>
                </div>
              </div>
            ))
        )}
      </div>
    </section>
  );
};

export default LiveMatch;
