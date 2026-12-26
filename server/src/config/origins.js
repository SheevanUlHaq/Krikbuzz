const allowed = new Set((process.env.CLIENT_ORIGINS || "http://localhost:5173,http://127.0.0.1:5173")
.split(",").map(s=>s.trim()).filter(Boolean));
module.exports = origin => !origin || allowed.has(origin) || (process.env.RENDER_EXTERNAL_URL && origin===process.env.RENDER_EXTERNAL_URL) || false;
