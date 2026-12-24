const { WebSocketServer, WebSocket } = require("ws");
const Ball = require("../models/Ball");

const clients = new Map();

const sendBall = (ws, ball) => {
  if (ws.readyState !== WebSocket.OPEN) return;

  ws.send(
    JSON.stringify({
      type: "ball",
      ball,
    }),
  );

  ws.lastSentSeq = ball.seq;
};

const broadcastBall = (ball) => {
  const matchClients = clients.get(ball.matchId);

  if (!matchClients) return;

  for (const ws of matchClients) {
    // Queue new balls while old balls are being fetched.
    if (ws.catchingUp) {
      ws.pendingBalls.push(ball);
      continue;
    }

    if (ball.seq > ws.lastSentSeq) {
      sendBall(ws, ball);
    }
  }
};

const handleConnection = async (ws, matchId, since) => {
  ws.matchId = matchId;
  ws.lastSentSeq = since;
  ws.catchingUp = true;
  ws.pendingBalls = [];

  // Create a Set for this match if it doesn't exist.
  if (!clients.has(matchId)) {
    clients.set(matchId, new Set());
  }

  // Register this connected user.
  clients.get(matchId).add(ws);

  // Remove user when connection closes.
  ws.on("close", () => {
    const matchClients = clients.get(matchId);

    if (!matchClients) return;

    matchClients.delete(ws);

    if (matchClients.size === 0) {
      clients.delete(matchId);
    }
  });

  ws.on("error", (error) => {
    console.error("WebSocket error:", error.message);
  });

  try {
    // Fetch missed deliveries.
    const missedBalls = await Ball.find({
      matchId,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean();

    // Send missed deliveries in order.
    for (const ball of missedBalls) {
      if (ball.seq > ws.lastSentSeq) {
        sendBall(ws, ball);
      }
    }

    // Send deliveries that arrived during catch-up.
    ws.pendingBalls.sort((a, b) => a.seq - b.seq);

    for (const ball of ws.pendingBalls) {
      if (ball.seq > ws.lastSentSeq) {
        sendBall(ws, ball);
      }
    }

    ws.pendingBalls = [];
    ws.catchingUp = false;

    console.log(`WebSocket connected: ${matchId}, since ${since}`);
  } catch (error) {
    console.error("WebSocket catch-up error:", error.message);
    ws.close(1011, "Unable to load missed balls");
  }
};

const initializeWebSocket = (server) => {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    const url = new URL(request.url, "http://localhost");

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    const matchId = url.searchParams.get("matchId");
    const sinceValue = url.searchParams.get("since") || "0";
    const since = Number(sinceValue);

    if (!matchId || !Number.isSafeInteger(since) || since < 0) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      handleConnection(ws, matchId, since);
    });
  });

  console.log("WebSocket service initialized");
};

module.exports = {
  initializeWebSocket,
  broadcastBall,
};
