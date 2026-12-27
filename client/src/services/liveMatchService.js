export const apiOrigin =
  (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? location.origin : "http://localhost:5000")).replace(/\/$/,"");

export async function request(path, body, token) {
  const res = await fetch(apiOrigin + "/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body && { "Content-Type": "application/json" }),
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(new Error(data.message || "Request failed"), {
      status: res.status,
    });
  return data;
}

const connectToLiveMatch = (
  matchId,
  since,
  onBall,
  onStatus,
  onCommentary,
  onChat,
  onSummary,
) => {
  const ws = new WebSocket(
    `${import.meta.env.VITE_WS_URL || apiOrigin.replace(/^http/, "ws")}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}&ready=1`,
  );

  ws.onopen = () => {
    onStatus("Syncing");
  };

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);

    if(message.type==="ready")onStatus("Live");
    else if (message.type === "ball") {
      onBall(message.ball);
    } else if (message.type === "summary") {
      onSummary?.();
    } else if (message.type === "chat") {
      onChat(message.message);
    } else if (message.type === "commentary") {
      onCommentary?.(message);
    }
  };

  ws.onerror = (error) => {
    console.error("WebSocket error:", error);
  };

  return ws;
};

export default connectToLiveMatch;
