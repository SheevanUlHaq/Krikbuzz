const { WebSocketServer, WebSocket } = require("ws");
const Ball = require("../models/Ball");
const Match = require("../models/Match");

const clients = new Map();
const {forward}=require("./relay");

const broadcastChat = (message) => publish(message.matchId, { type: "chat", message });

const publish = (matchId, event) => {
  forward(matchId,event);
  const payload = JSON.stringify(event);
  for (const ws of clients.get(matchId) || []) {
    if (ws.readyState === WebSocket.OPEN) ws.send(payload);
  }
};

const sendBall = (ws, ball) => {
  if (ws.readyState !== WebSocket.OPEN) return;

  ws.send(
    JSON.stringify({
      type: "ball",
      seq: ball.seq,
      ball,
    }),
  );

  ws.lastSentSeq = ball.seq;
};

const broadcastBall = (ball) => {
  forward(ball.matchId,{type:"ball",ball});
  const matchClients = clients.get(ball.matchId);

  if (!matchClients) return;

  for (const ws of matchClients) {
    // Queue new balls while old balls are being fetched.
    if(ws.bufferedAmount>4*1024*1024){ws.terminate();continue;}
    if (ws.catchingUp) {
      if (ws.pendingBalls.length >= 256) {
        ws.terminate();
        continue;
      }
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
  ws.alive = true;
  ws.on("pong", () => { ws.alive = true; });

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
    console.error("WebSocket error:", error.name);
  });

  try {
    if (!(await Match.exists({ matchId }))) {
      ws.close(1008, "Unknown match");
      return;
    }
    // Fetch missed deliveries.
    const missedBalls = Ball.find({
      matchId,
      seq: { $gt: since },
    })
      .sort({ seq: 1 })
      .lean()
      .cursor();

    // Send missed deliveries in order.
    for await (const ball of missedBalls) {
      if (ws.readyState !== WebSocket.OPEN) return;
      while(ws.bufferedAmount>1024*1024){
        if(ws.readyState!==WebSocket.OPEN)return;
        await new Promise(resolve=>setTimeout(resolve,25));
      }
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

    if(ws.readyState===WebSocket.OPEN && ws.subscribed)ws.send(JSON.stringify({type:"ready",seq:ws.lastSentSeq}));
  } catch (error) {
    console.error("WebSocket catch-up error:", error.name);
    ws.close(1011, "Unable to load missed balls");
  }
};

const initializeWebSocket = (server, heartbeatMs = 15000) => {
  const wss = new WebSocketServer({ noServer: true,maxPayload:16384 });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, heartbeatMs);
  heartbeat.unref();
  server.once("close", () => clearInterval(heartbeat));

  server.on("upgrade", (request, socket, head) => {
    if(!require("../config/origins")(request.headers.origin)){
      socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");return;
    }
    let url;
    try {
      url = new URL(request.url, "http://localhost");
    } catch {
      socket.destroy();
      return;
    }

    if (url.pathname !== "/ws") {
      socket.destroy();
      return;
    }

    const matchId = url.searchParams.get("matchId");
    const sinceValue = url.searchParams.get("since") || "0";
    const since = Number(sinceValue);

    if (!matchId?.trim() || !Number.isSafeInteger(since) || since < 0) {
      socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.subscribed=url.searchParams.get("ready")==="1";
      handleConnection(ws, matchId, since);
    });
  });

  console.log("WebSocket service initialized");
};

const receive=(id,event)=>event.type==="ball"?broadcastBall(event.ball):publish(id,event);
function disconnect(){
 for(const group of clients.values())for(const ws of group)ws.terminate();
}
module.exports = {
 receive,disconnect,
  publish,
  broadcastChat,
  initializeWebSocket,
  broadcastBall,
};
