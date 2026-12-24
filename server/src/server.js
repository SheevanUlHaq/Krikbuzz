require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");
const { startMatchSimulator } = require("./services/matchSimulator");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Connect to MongoDB first
    await connectDB();

    // Start Express server
    app.listen(PORT, () => {
      console.log(`Krikbuzz server running on port ${PORT}`);

      // Start automatic ball simulation
      startMatchSimulator();
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
