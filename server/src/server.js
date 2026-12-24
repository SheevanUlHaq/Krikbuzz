require("dotenv").config();

const http = require("http");
const app = require("./app");
const connectDB = require("./config/db");

const { startMatchSimulator } = require("./services/matchSimulator");
const { initializeWebSocket } = require("./services/websocketService");

const PORT = process.env.PORT || 5000;

// Create an HTTP server using our Express app.
const server = http.createServer(app);

const startServer = async () => {
  try {
    await connectDB();

    // Attach WebSocket to our HTTP server.
    initializeWebSocket(server);

    server.listen(PORT, () => {
      console.log(`Krikbuzz server running on port ${PORT}`);

      startMatchSimulator();
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
