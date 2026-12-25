
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = "https://aura-backend-x3uv.onrender.com/api/chat";

// AURA TEXT-TO-SPEECH
function speakText(text, language = "auto", onSpeakingChange = () => {}) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
      console.warn("Speech synthesis is not supported.");
      resolve();
      return;
    }

    const cleanText = String(text)
      .replace(/```[\s\S]*?```/g, "")
      .replace(/\*\*/g, "")
      .replace(/[*_`#]/g, "")
      .replace(/^\s*[-•]\s+/gm, "")
      .replace(/\s+/g, " ")
      .trim();

    if (!cleanText) {
      resolve();
      return;
    }

    const containsHindi = /[\u0900-\u097F]/.test(cleanText);

    const voiceLanguage =
      language === "auto"
        ? containsHindi
          ? "hi-IN"
          : "en-IN"
        : language;

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(cleanText);

    utterance.lang = voiceLanguage;
    utterance.rate = voiceLanguage === "hi-IN" ? 0.88 : 0.95;
    utterance.pitch = 1;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();

    let selectedVoice = null;

    if (voiceLanguage === "hi-IN") {
      selectedVoice =
        voices.find(
          (v) =>
            /Microsoft Hemant/i.test(v.name) &&
            v.lang.toLowerCase().startsWith("hi")
        ) ||
        voices.find(
          (v) =>
            /Google हिन्दी|Google Hindi/i.test(v.name) &&
            v.lang.toLowerCase().startsWith("hi")
        ) ||
        voices.find(
          (v) =>
            /Microsoft Kalpana/i.test(v.name) &&
            v.lang.toLowerCase().startsWith("hi")
        ) ||
        voices.find((v) =>
          v.lang.toLowerCase().startsWith("hi")
        );
    } else {
      selectedVoice =
        voices.find(
          (v) =>
            /Microsoft Ravi/i.test(v.name) &&
            v.lang.toLowerCase() === "en-in"
        ) ||
        voices.find(
          (v) =>
            /Microsoft Heera/i.test(v.name) &&
            v.lang.toLowerCase() === "en-in"
        ) ||
        voices.find(
          (v) => v.lang.toLowerCase() === "en-in"
        );
    }

    if (selectedVoice) {
      utterance.voice = selectedVoice;
    }

    utterance.onstart = () => {
      onSpeakingChange(true);
    };

    utterance.onend = () => {
      onSpeakingChange(false);
      resolve();
    };

    utterance.onerror = (event) => {
      console.error("AURA speech error:", event.error);
      onSpeakingChange(false);
      resolve();
    };

    window.speechSynthesis.speak(utterance);
  });
}


// AURA HOLOGRAPHIC ROBOT
function Robot({ expression, speaking }) {
  return (
    <div
      className={`robot-stage ${expression} ${
        speaking ? "speaking" : ""
      }`}
    >
      <div className="holo-ring ring-one" />
      <div className="holo-ring ring-two" />
      <div className="holo-ring ring-three" />

      <div className="robot">
        <div className="antenna">
          <span />
        </div>

        <div className="robot-head">
          <div className="head-shine" />

          <div className="robot-ear left-ear" />
          <div className="robot-ear right-ear" />

          <div className="robot-face">
            <div className="eyes">
              <div className="eye">
                <span />
              </div>

              <div className="eye">
                <span />
              </div>
            </div>

            <div className="robot-mouth" />
          </div>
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


// MAIN APPLICATION
function App() {
  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "bot",
      text: "Hello! Welcome to Cambridge Convent. I am AURA, your AI assistant. Ask me anything."
    }
  ]);

  const [robotMode, setRobotMode] = useState(false);
  const [input, setInput] = useState("");
  const [expression, setExpression] = useState("happy");
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState("Starting voice...");
  const [statusError, setStatusError] = useState("");
  const [voiceLanguage, setVoiceLanguage] = useState("en-IN");

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const shouldListenRef = useRef(true);
  const listeningRef = useRef(false);
  const loadingRef = useRef(false);

  const sessionIdRef = useRef(
    globalThis.crypto?.randomUUID?.() || `aura-${Date.now()}`
  );


  // START MICROPHONE RECOGNITION
  function startRecognition() {
    const recognition = recognitionRef.current;

    if (
      !recognition ||
      listeningRef.current ||
      loadingRef.current ||
      !shouldListenRef.current
    ) {
      return;
    }

    try {
      recognition.start();
    } catch (error) {
      console.log("Recognition start:", error.message);
    }
  }


  // SEND MESSAGE TO GEMINI BACKEND
  async function sendText(text) {
    const cleanText = text.trim();

    if (!cleanText || loadingRef.current) return;

    loadingRef.current = true;

    setLoading(true);
    setInput("");
    setStatusError("");
    setExpression("thinking");
    setVoiceStatus("AURA is thinking...");

    if (recognitionRef.current && listeningRef.current) {
      recognitionRef.current.stop();
    }

    setMessages((previous) => [
      ...previous,
      {
        id: `${Date.now()}-user`,
        role: "user",
        text: cleanText
      }
    ]);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: cleanText,
          sessionId: sessionIdRef.current
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || `Server error ${response.status}`
        );
      }

      // CORRECT RESPONSE VARIABLE
      const replyText = data.reply || data.message;

      if (!replyText) {
        throw new Error("AURA returned an empty response.");
      }

      // DISPLAY AURA RESPONSE
      setMessages((previous) => [
        ...previous,
        {
          id: `${Date.now()}-bot`,
          role: "bot",
          text: replyText
        }
      ]);

      setExpression("happy");
      setVoiceStatus("AURA is speaking...");

      // CLEAN TEXT BEFORE SPEAKING
      const cleanReply = String(replyText)
        .replace(/```[\s\S]*?```/g, "")
        .replace(/\*\*/g, "")
        .replace(/[*_`#]/g, "")
        .replace(/^\s*[-•]\s+/gm, "")
        .replace(/\s+/g, " ")
        .trim();

      // SPEAK USING HINDI OR ENGLISH VOICE
      await speakText(cleanReply, "auto", setSpeaking);

    } catch (error) {
      console.error("AURA ERROR:", error);

      setStatusError(error.message);

      setMessages((previous) => [
        ...previous,
        {
          id: `${Date.now()}-error`,
          role: "bot",
          text: `Sorry! I could not answer. ${error.message}`
        }
      ]);

      setExpression("error");

    } finally {
      setSpeaking(false);

      loadingRef.current = false;
      setLoading(false);

      if (shouldListenRef.current) {
        setVoiceStatus("Listening for your question...");
        startRecognition();
      }
    }
  }


  // ENABLE VOICE
  function enableVoice() {
    shouldListenRef.current = true;
    startRecognition();
  }


  // SEND BUTTON
  function sendMessage(event) {
    event.preventDefault();
    sendText(input);
  }


  // AUTOMATIC SCROLL
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, loading]);


  // SPEECH RECOGNITION SETUP
  useEffect(() => {
    shouldListenRef.current = true;

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceStatus(
        "Voice recognition unavailable. Try Google Chrome."
      );

      shouldListenRef.current = false;
      return;
    }

    const recognition = new SpeechRecognition();

    recognition.lang = voiceLanguage;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognitionRef.current = recognition;

    recognition.onstart = () => {
      listeningRef.current = true;
      setIsListening(true);
      setVoiceStatus("Listening for your question...");
    };

    recognition.onresult = (event) => {
      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        if (!event.results[i].isFinal) continue;

        const transcript =
          event.results[i][0].transcript.trim();

        console.log("AURA heard:", transcript);

        if (transcript && !loadingRef.current) {
          sendText(transcript);
        }
      }
    };

    recognition.onerror = (event) => {
      console.log(
        "Speech recognition error:",
        event.error
      );

      if (
        event.error === "not-allowed" ||
        event.error === "service-not-allowed"
      ) {
        shouldListenRef.current = false;

        setVoiceStatus(
          "Microphone permission needed. Select Enable AURA Voice."
        );
      } else if (event.error === "no-speech") {
        setVoiceStatus("Listening for your question...");
      } else if (event.error !== "aborted") {
        setVoiceStatus(`Voice error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      listeningRef.current = false;
      setIsListening(false);

      if (shouldListenRef.current) {
        setTimeout(() => {
          if (
            shouldListenRef.current &&
            !loadingRef.current
          ) {
            startRecognition();
          }
        }, 1000);
      }
    };

    startRecognition();

    return () => {
      shouldListenRef.current = false;
      recognitionRef.current = null;
      listeningRef.current = false;

      recognition.onend = null;
      recognition.stop();
    };
  }, [voiceLanguage]);


  // APPLICATION UI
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

        <button
          type="button"
          className="robot-mode-button"
          onClick={() => setRobotMode(!robotMode)}
        >
          {robotMode ? "Show Chat" : "Robot Only"}
        </button>

        <div className="online-status">
          <span className="status-dot" />
          {statusError ? "SERVER ERROR" : "SYSTEM READY"}
        </div>
      </header>


      <section
        className={`main-layout ${
          robotMode ? "robot-only" : ""
        }`}
      >

        {/* ROBOT PANEL */}
        <section className="robot-panel">

          <div className="section-tag">
            <span /> HOLOGRAPHIC AI
          </div>

          <Robot
            expression={expression}
            speaking={speaking}
          />

          <h2 className="robot-name">AURA</h2>

          <p className="robot-description">
            Your intelligent digital companion
          </p>

          <div className="expression-status">
            <span className="status-dot" />

            {loading
              ? "THINKING..."
              : speaking
                ? "SPEAKING..."
                : isListening
                  ? "LISTENING..."
                  : "READY TO ASSIST"}
          </div>

          <div className="feature-pills">
            <span>AI ASSISTANT</span>
            <span>VOICE READY</span>
            <span>HOLOGRAM</span>
          </div>

        </section>


        {/* CHAT PANEL */}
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


          {/* MESSAGES */}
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
                    {message.role === "bot"
                      ? "AURA"
                      : "YOU"}
                  </span>

                  <p>{message.text}</p>
                </div>

              </div>
            ))}


            {loading && (
              <div className="message-row bot">
                <div className="mini-avatar">✦</div>

                <div className="message-bubble">
                  <span className="message-author">
                    AURA
                  </span>

                  <p>Thinking...</p>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />

          </div>


          {/* VOICE CONTROLS */}
          <div
            className="voice-controls"
            style={{
              padding: "12px",
              textAlign: "center"
            }}
          >

            <p>{voiceStatus}</p>

            <p
              style={{
                fontSize: "12px",
                opacity: 0.7
              }}
            >
              Ask your question in English or Hindi.
            </p>

            <select
              value={voiceLanguage}
              onChange={(event) => {
                shouldListenRef.current = true;
                setVoiceLanguage(event.target.value);
                setVoiceStatus("Changing voice language...");
              }}
              aria-label="Voice language"
            >
              <option value="en-IN">English</option>
              <option value="hi-IN">Hindi</option>
            </select>


            {!isListening && !loading && (
              <button
                type="button"
                onClick={enableVoice}
                style={{
                  margin: "8px",
                  padding: "8px 14px"
                }}
              >
                Enable AURA Voice
              </button>
            )}

          </div>


          {/* MESSAGE INPUT */}
          <form
            className="chat-input-area"
            onSubmit={sendMessage}
          >

            <input
              value={input}
              onChange={(event) =>
                setInput(event.target.value)
              }
              placeholder="Ask me anything..."
              aria-label="Write your message"
              disabled={loading}
            />

            <button
              className="send-button"
              type="submit"
              disabled={loading || !input.trim()}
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
