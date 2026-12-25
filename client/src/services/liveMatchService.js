const connectToLiveMatch = (matchId, since, onBall, onStatus) => {
  const ws = new WebSocket(
    `ws://localhost:5000/ws?matchId=${matchId}&since=${since}`,
  );

  ws.onopen = () => {
    console.log("Connected to live match!");
    onStatus("Live");
  };

  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);

    if (message.type === "ball") {
      onBall(message.ball);
    }
  };

  ws.onerror = (error) => {
    console.error("WebSocket error:", error);
  };

  ws.onclose = () => {
    console.log("Disconnected from live match.");
    onStatus("Disconnected");
  };

  return ws;
};

export default connectToLiveMatch;
