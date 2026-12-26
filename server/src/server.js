require("dotenv").config();
const missing = require("./config/runtime").missingSettings(process.env);
if (missing.length) {
  console.error("Missing required settings:", missing.join(", "));
  process.exit(1);
}

const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");

const { startMatchSimulator } = require("./services/matchSimulator");
const { initializeWebSocket } = require("./services/websocketService");

const PORT = process.env.PORT || 5000;

// Create an HTTP server using our Express app.
const replica=process.env.WS_REPLICA==="true";
const server = http.createServer(replica ? (req,res)=>{
 if(req.url==="/api/health"){res.setHeader("Content-Type","application/json");res.end('{"status":"ok"}');}
 else {res.writeHead(404);res.end();}
}:app);

const startServer = async () => {
  try {
    await connectDB();
    if(!replica)await require("./services/demo").prepareDemo();
    const {receive,disconnect}=require("./services/websocketService");
    await require("./services/relay").startRelay(replica,receive,disconnect);

    // Attach WebSocket to our HTTP server.
    initializeWebSocket(server);

    server.listen(PORT, () => {
      console.log(`Krikbuzz server running on port ${PORT}`);

      if(!replica)startMatchSimulator();
    });
  } catch (error) {
    console.error("Server startup failed:", error.name);
    process.exit(1);
  }
};

startServer();
