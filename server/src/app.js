const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/authRoutes");
const matchRoutes = require("./routes/matchRoutes");

const app = express();
app.set("trust proxy", require("./config/runtime").proxyHops(process.env));

// Middleware
const allowOrigin=require("./config/origins");
app.disable("x-powered-by");
app.use(cors({origin:(origin,cb)=>cb(null,allowOrigin(origin))}));
app.use(express.json({limit:"16kb"}));

// Health check route
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/matches", matchRoutes);

if(process.env.SERVE_CLIENT==="true")app.use(express.static(require("node:path").resolve(__dirname,"../../client/dist")));
app.use((error,req,res,next)=>{
 if(res.headersSent)return next(error);
 const status=error.status===400?400:error.status===413?413:500;
 res.status(status).json({message:status===500?"Unexpected server error":"Invalid request body"});
});
module.exports = app;
