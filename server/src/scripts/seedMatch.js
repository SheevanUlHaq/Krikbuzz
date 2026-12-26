require("dotenv").config();

const mongoose = require("mongoose");
const Match = require("../models/Match");

const seedMatch = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log("MongoDB connected");

    const match = await Match.findOneAndUpdate(
      { matchId: "demo" },
      {
        $setOnInsert: {
          matchId: "demo",
          teamA: "India",
          teamB: "Australia",
          venue: "Demo Stadium",
          status: "live",
          currentInnings: 1,
          battingTeam: "India",
          bowlingTeam: "Australia",
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
      },
    );

    console.log("Demo match ready:");
    console.log(match);
  } catch (error) {
    console.error("Error creating demo match:", error.name);
  } finally {
    await mongoose.disconnect();
  }
};

seedMatch();
