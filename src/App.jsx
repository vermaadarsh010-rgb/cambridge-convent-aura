import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = "https://aura-backend-x3uv.onrender.com/api/chat";

function speakText(text) {
  if (!("speechSynthesis" in window)) {
    alert("Your browser does not support voice.");
    return;
  }


function startListening(onResult, onError) {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("Speech recognition is not supported. Please use Google Chrome.");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  recognition.onstart = () => {
    console.log("AURA is listening...");
  };

  recognition.onresult = (event) => {
    let transcript = "";

    for (let i = 0; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    console.log("Recognized text:", transcript);
    onResult(transcript);
  };

  recognition.onerror = (event) => {
    console.log("Speech error:", event.error);
    onError?.(event.error);
  };

  recognition.onend = () => {
    console.log("Listening stopped.");
  };

  recognition.start();

  return recognition;
}


  window.speechSynthesis.cancel();

  const speech = new SpeechSynthesisUtterance(text);
  speech.lang = "en-IN";
  speech.rate = 1;
  speech.pitch = 0.9;
  speech.volume = 1;

  const voices = window.speechSynthesis.getVoices();

  const preferredVoice = voices.find(
    (voice) =>
      voice.lang === "en-IN" &&
      /male|david|ravi|arjun/i.test(voice.name)
  );

  if (preferredVoice) {
    speech.voice = preferredVoice;
  }

  window.speechSynthesis.speak(speech);
}


function Robot({ expression }) {
  return (
    <div className={`robot-stage ${expression}`}>
      <div className="holo-ring ring-one" />
      <div className="holo-ring ring-two" />
      <div className="holo-ring ring-three" />

      <div className="robot">
        <div className="antenna"><span /></div>

        <div className="robot-head">
          <div className="head-shine" />
          <div className="robot-ear left-ear" />
          <div className="robot-ear right-ear" />

          <div className="eyes">
            <div className="eye"><span /></div>
            <div className="eye"><span /></div>
          </div>

          <div className="robot-mouth" />
          <div className="cheek left-cheek" />
          <div className="cheek right-cheek" />
        </div>

        <div className="robot-neck" />
        <div className="robot-body">
          <div className="body-core" />
          <div className="body-line" />
        </div>
      </div>

      <div className="holo-base" />
      <div className="scan-line" />
    </div>
  );
}
function startListening(onResult, onError) {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("Speech recognition is not supported. Please use Google Chrome.");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = false;

  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    console.log("Recognized:", transcript);
    onResult(transcript);
  };

  recognition.onerror = (event) => {
    console.log("Speech error:", event.error);
    onError?.(event.error);
  };

  recognition.start();
}
function App() {
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "bot",
      text: "Hello! Welcome to Cambridge Convent. I am your AI assistant. How can I help you today?"
    }
  ]);
  const [isListening, setIsListening] = useState(false);
  const [input, setInput] = useState("");
  const [expression, setExpression] = useState("happy");
  const [loading, setLoading] = useState(false);
  const [statusError, setStatusError] = useState("");

  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

function handleVoiceCommand() {
  setIsListening(true);

  startListening(
    (transcript) => {
      setIsListening(false);
      setInput(transcript);
    },
    (error) => {
      setIsListening(false);
      console.log("Voice error:", error);
      alert("Microphone error: " + error);
    }
  );
function testAuraVoice(voiceName, language, message) {
  window.speechSynthesis.cancel();

  const voices = window.speechSynthesis.getVoices();

  const voice = voices.find(v => v.name.includes(voiceName));

  const speech = new SpeechSynthesisUtterance(message);

  if (voice) {
    speech.voice = voice;
  }

  speech.lang = language;
  speech.rate = 0.95;
  speech.pitch = 0.95;

  window.speechSynthesis.speak(speech);
}}

  async function sendMessage(e) {
    e.preventDefault();

    const text = input.trim();
    if (!text || loading) return;

    const userMsg = {
      id: crypto.randomUUID?.() ?? `${Date.now()}-u`,
      role: "user",
      text
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setStatusError("");
    setExpression("thinking");
    setLoading(true);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: nextHistory.map(({ role, text: content }) => ({ role, text: content }))
        })
      });

      const rawText = await response.text();
      let data = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: rawText || "Invalid JSON response from server" };
      }

      if (!response.ok) {
        throw new Error(data.error || `Server error (${response.status})`);
      }

      const replyText = data.reply ?? data.message ?? "";
      if (!replyText) {
        throw new Error("Server returned an empty reply.");
      }
      speakText(replyText);

      setMessages((previous) => [
        ...previous,
        {
          id: crypto.randomUUID?.() ?? `${Date.now()}-b`,
          role: "bot",
          text: replyText
        }
      ]);
      setExpression("happy");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown error";
      setStatusError(detail);

      setMessages((previous) => [
        ...previous,
        {
          id: crypto.randomUUID?.() ?? `${Date.now()}-e`,
          role: "bot",
          text: `Sorry! I hit a server error (${detail}). Check your port 3001 backend logs.`
        }
      ]);
      setExpression("error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="app">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">✦</div>
          <div>
            <h1>CAMBRIDGE CONVENT</h1>
            <span>INTELLIGENT AI ASSISTANT</span>
          </div>
        </div>

        <div className="online-status">
          <span className="status-dot" />
          {statusError ? "SERVER ERROR" : "SYSTEM READY"}
        </div>
      </header>

      <section className="main-layout">
        <section className="robot-panel">
          <div className="section-tag">
            <span /> HOLOGRAPHIC AI
          </div>

          <Robot expression={expression} />

          <h2 className="robot-name">AURA</h2>

          <p className="robot-description">
            Your intelligent digital companion
          </p>

          <div className="expression-status">
            <span className="status-dot" />
            {loading ? "THINKING..." : statusError ? "CHECK BACKEND" : "READY TO ASSIST"}
          </div>

          <div className="feature-pills">
            <span>AI ASSISTANT</span>
            <span>VOICE READY</span>
            <span>HOLOGRAM</span>
          </div>
        </section>

        <section className="chat-panel">
          
<div className="chat-header">
  <div>
    <h2>AI CONVERSATION</h2>
    <p>Talk with your intelligent assistant</p>
  </div>

  <button
    type="button"
    className="search-button"
    title="Search Google"
    aria-label="Search Google"
    onClick={() => {
      const query = input.trim();

      if (!query) {
        alert("Please type something to search.");
        return;
      }

      window.open(
        "https://www.google.com/search?q=" +
          encodeURIComponent(query),
        "_blank"
      );
    }}
  >
    ✦
  </button>
</div>


          <div className="messages">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`message-row ${message.role}`}
              >
                {message.role === "bot" && (
                  <div className="mini-avatar">✦</div>
                )}

                <div className="message-bubble">
                  <span className="message-author">
                    {message.role === "bot" ? "AURA" : "YOU"}
                  </span>
                  <p>{message.text}</p>
                </div>
              </div>
            ))}

            {loading && (
              <div className="message-row bot">
                <div className="mini-avatar">✦</div>
                <div className="message-bubble">
                  <span className="message-author">AURA</span>
                  <p>Thinking...</p>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form className="chat-input-area" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask me anything..."
              aria-label="Write your message"
              disabled={loading}
            />

<button
  type="button"
  className="mic-button"
  onClick={handleVoiceCommand}
  disabled={loading}
  aria-label="Start voice command"
>
  {isListening ? "🔴 Listening..." : "🎤"}
</button>

            <button
              className="send-button"
              type="submit"
              disabled={loading}
              aria-label="Send message"
            >
              ➤
            </button>
          </form>

          <p className="chat-footer">
            CAMBRIDGE CONVENT AI • YOUR DIGITAL ASSISTANT
          </p>
        </section>
      </section>

      <footer className="footer">
        <span>© CAMBRIDGE CONVENT</span>
        <span>POWERED BY AI TECHNOLOGY</span>
      </footer>
    </main>
  );
}

export default App;
