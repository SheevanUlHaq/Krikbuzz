const express = require("express");
const { signup, login } = require("../controllers/authController");

const router = express.Router();

function limitAttempts(max) {
  const attempts = new Map();
  return (req, res, next) => {
    const ip = req.ip;
    const now = Date.now();
    let entry = attempts.get(ip);
    if (!entry || now >= entry.until) {
      entry = { count: 0, until: now + 60000 };
      attempts.set(ip, entry);
      setTimeout(() => {
        if (attempts.get(ip) === entry) attempts.delete(ip);
      }, 60000).unref();
    }
    if (++entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.until - now) / 1000)));
      return res.status(429).json({ message: "Too many attempts. Please retry later." });
    }
    next();
  };
}

router.post("/signup", limitAttempts(10), signup);
router.post("/login", limitAttempts(20), login);

module.exports = router;
