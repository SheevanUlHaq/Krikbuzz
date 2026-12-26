function missingSettings(env) {
  const required = env.WS_REPLICA === "true"
    ? ["MONGODB_URI", "REDIS_URL"]
    : ["MONGODB_URI", "JWT_SECRET"];
  if (env.WS_REPLICA !== "true" && (env.RENDER === "true" || env.NODE_ENV === "production")) {
    required.push("GEMINI_API_KEY");
  }
  return required.filter(key => !env[key]?.trim());
}

function proxyHops(env) {
  const hops = env.TRUST_PROXY_HOPS ?? (env.RENDER === "true" ? "1" : "0");
  if (!/^[012]$/.test(hops)) throw new Error("Invalid TRUST_PROXY_HOPS");
  return Number(hops);
}

module.exports = { missingSettings, proxyHops };
