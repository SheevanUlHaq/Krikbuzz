import {Mic} from "lucide-react";
import { useState } from "react";
import { apiOrigin } from "../services/liveMatchService";

export default function AskMatch({ path }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);

  const Voice=window.SpeechRecognition || window.webkitSpeechRecognition;
  const [listening,setListening]=useState(false);
  function dictate(){
    const recognition=new Voice();
    recognition.lang="en-IN";
    recognition.onresult=e=>setQuestion(e.results[0][0].transcript.slice(0,300));
    recognition.onerror=()=>setAnswer("Voice input unavailable. Type your question instead.");
    recognition.onend=()=>setListening(false);
    try{recognition.start();setListening(true);}catch{setAnswer("Microphone unavailable.");}
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || !question.trim()) return;
    setBusy(true);
    try {
      const response = await fetch(`${apiOrigin}/api/${path}ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      setAnswer(response.ok ? data.answer : data.message);
    } catch {
      setAnswer("Could not reach the match server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="panel">
      <label htmlFor="question" className="font-semibold">
        Ask the Match
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="question"
          className="min-w-0 flex-1 rounded-lg bg-[#111413] px-3 py-2"
          maxLength={300}
          value={question}
          disabled={busy}
          placeholder="What happened in the last five balls?"
          onChange={(event) => setQuestion(event.target.value)}
        />
        {Voice && <button type="button" className="accent" aria-label="Dictate question" aria-pressed={listening} onClick={dictate} disabled={listening||busy}><Mic size={20}/></button>}
        <button
          disabled={busy || !question.trim()}
          className="primary"
        >
          Ask
        </button>
      </div>
      <p role="status" className="mt-2 text-sm text-gray-300">
        {listening ? "Listening…" : busy ? "Checking match data…" : answer}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {[
          "Who is the top scorer?", "Current run rate?",
          "Last five balls?",
          "Runs in the previous over?",
        ].map((q) => (
          <button
            type="button"
            className="chip"
            disabled={busy}
            key={q}
            onClick={() => setQuestion(q)}
          >
            {q}
          </button>
        ))}
      </div>
    </form>
  );
}
