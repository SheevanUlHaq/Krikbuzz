async function generateText(instruction, data) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Gemini not configured");
  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instruction }] },
        contents: [{ role: "user", parts: [{ text: JSON.stringify(data) }] }],
      }),
    },
  );
  if (!response.ok) throw new Error("Gemini unavailable");
  const result = await response.json();
  const candidate = result.candidates?.[0];
  if (result.promptFeedback?.blockReason === "SAFETY" || candidate?.finishReason === "SAFETY") {
    return null;
  }
  if (candidate?.finishReason !== "STOP") throw new Error("Incomplete Gemini response");
  return candidate.content.parts.filter(part => !part.thought)
    .map(part => part.text).join("").trim();
}

module.exports = { generateText };
