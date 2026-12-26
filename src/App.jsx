
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = "https://aura-backend-x3uv.onrender.com/api/chat";
const VOICE_URL = "https://aura-backend-x3uv.onrender.com/api/voice";

function speakText(text, language = "en-IN", onChange = () => {}) {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) {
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

    window.speechSynthesis.cancel();

    const speech = new SpeechSynthesisUtterance(cleanText);
    speech.lang = language;
    speech.rate = language === "hi-IN" ? 0.88 : 0.95;
    speech.pitch = 1;
    speech.volume = 1;

    const voices = window.speechSynthesis.getVoices();

    const preferredVoice = language === "hi-IN"
      ? voices.find(v => /Microsoft Hemant/i.test(v.name) && v.lang.toLowerCase().startsWith("hi")) ||
        voices.find(v => /Google हिन्दी|Google Hindi/i.test(v.name)) ||
        voices.find(v => /Microsoft Kalpana/i.test(v.name)) ||
        voices.find(v => v.lang.toLowerCase().startsWith("hi"))
      : voices.find(v => /Microsoft Ravi/i.test(v.name) && v.lang.toLowerCase() === "en-in") ||
        voices.find(v => /Microsoft Heera/i.test(v.name) && v.lang.toLowerCase() === "en-in") ||
        voices.find(v => v.lang.toLowerCase().startsWith("en-in")) ||
        voices.find(v => v.lang.toLowerCase().startsWith("en"));

    if (preferredVoice) speech.voice = preferredVoice;

    speech.onstart = () => onChange(true);

    speech.onend = () => {
      onChange(false);
      resolve();
    };

    speech.onerror = (event) => {
      console.error("Speech error:", event.error);
      onChange(false);
      resolve();
    };

    window.speechSynthesis.speak(speech);
  });
}


// HOLOGRAPHIC ROBOT
function Robot({ expression, speaking }) {
  return (
    <div className={`robot-stage ${expression} ${speaking ? "speaking" : ""}`}>
      <div className="holo-ring ring-one" />
      <div className="holo-ring ring-two" />
      <div className="holo-ring ring-three" />

      <div className="robot">
        <div className="antenna"><span /></div>

        <div className="robot-head">
          <div className="head-shine" />
          <div className="robot-ear left-ear" />
          <div className="robot-ear right-ear" />

          <div className="robot-face">
            <div className="eyes">
              <div className="eye"><span /></div>
              <div className="eye"><span /></div>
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


// MAIN APP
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
  const [voiceStatus, setVoiceStatus] = useState("Voice is off.");
  const [statusError, setStatusError] = useState("");

  const messagesEndRef = useRef(null);

  const streamRef = useRef(null);
  const recorderRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const animationRef = useRef(null);

  const listeningRef = useRef(false);
  const processingRef = useRef(false);
  const speakingRef = useRef(false);
  const loadingRef = useRef(false);

  const sessionIdRef = useRef(
    globalThis.crypto?.randomUUID?.() || `aura-${Date.now()}`
  );

  const silenceStartRef = useRef(null);
  const recordingStartRef = useRef(null);
  const audioChunksRef = useRef([]);
  const speechStartRef = useRef(null);

  const speechSeenRef = useRef(false);
  const noiseFloorRef = useRef(0.003);
  const lastVoiceStatusRef = useRef(0);

  const languageRef = useRef("auto");

  const MIN_SPEECH_TIME = 500;
  const SILENCE_DURATION = 1400;
  const MAX_RECORDING_TIME = 12000;
  const MIN_AUDIO_SIZE = 1500;
  const VOICE_THRESHOLD = 0.012;


  function handleSpeakingChange(value) {
    speakingRef.current = value;
    setSpeaking(value);
  }


  function addMessage(role, text) {
    setMessages(previous => [
      ...previous,
      {
        id: `${Date.now()}-${Math.random()}`,
        role,
        text
      }
    ]);
  }


  function getLanguageStatus(language) {
    return language === "hi-IN"
      ? "हिंदी में सुन रहा हूँ..."
      : language === "en-IN"
        ? "Listening in English..."
        : "Listening for Hindi, English and Hinglish...";
  }


  function updateVoiceStatus(message) {
    const now = Date.now();

    if (now - lastVoiceStatusRef.current > 500) {
      lastVoiceStatusRef.current = now;
      setVoiceStatus(message);
    }
  }


  async function speakReply(reply, language) {
    languageRef.current = language;

    setExpression("happy");

    setVoiceStatus(
      language === "hi-IN"
        ? "AURA बोल रही है..."
        : "AURA is speaking..."
    );

    await speakText(reply, language, handleSpeakingChange);

    if (listeningRef.current) {
      setVoiceStatus(getLanguageStatus(languageRef.current));
    }
  }


  // SEND AUDIO TO GEMINI
  async function processAudio(blob) {
    if (
      !blob ||
      blob.size < MIN_AUDIO_SIZE ||
      processingRef.current
    ) {
      return;
    }

    processingRef.current = true;

    try {
      updateVoiceStatus("Understanding your speech...");
      setExpression("thinking");

      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onloadend = () => {
          const result = String(reader.result);
          resolve(result.split(",")[1]);
        };

        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const response = await fetch(VOICE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: blob.type || "audio/webm",
          sessionId: sessionIdRef.current
        })
      });

      const data = await response.json();

      console.log("AURA VOICE RESPONSE:", data);

      if (!response.ok) {
        throw new Error(data.error || "Voice request failed.");
      }

      // Reject unclear recordings.
      if (data.understood === false) {
        setExpression("thinking");

        await speakReply(
          data.reply || "माफ़ कीजिए, कृपया दोबारा बोलें।",
          data.language === "en-IN" ? "en-IN" : "hi-IN"
        );

        return;
      }

      if (data.transcript) {
        addMessage("user", data.transcript);
      }

      if (data.reply) {
        addMessage("bot", data.reply);

        const language =
          data.language === "hi-IN" ? "hi-IN" : "en-IN";

        languageRef.current = language;

        await speakReply(data.reply, language);
      }

      setStatusError("");

    } catch (error) {
      console.error("AURA voice error:", error);

      setStatusError(error.message);
      setVoiceStatus("Voice error: " + error.message);
      setExpression("error");

    } finally {
      processingRef.current = false;

      if (listeningRef.current && !speakingRef.current) {
        setVoiceStatus(getLanguageStatus(languageRef.current));
      }
    }
  }


  // START RECORDING
  function startRecording() {
    const stream = streamRef.current;

    if (
      !stream ||
      recorderRef.current ||
      processingRef.current ||
      speakingRef.current ||
      loadingRef.current
    ) {
      return;
    }

    try {
      const options = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? { mimeType: "audio/webm;codecs=opus" }
        : {};

      const recorder = new MediaRecorder(stream, options);

      audioChunksRef.current = [];
      recorderRef.current = recorder;

      recordingStartRef.current = Date.now();
      speechStartRef.current = Date.now();
      speechSeenRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm"
        });

        recorderRef.current = null;
        audioChunksRef.current = [];

        if (
          listeningRef.current &&
          !speakingRef.current &&
          !loadingRef.current &&
          !processingRef.current &&
          speechSeenRef.current &&
          blob.size >= MIN_AUDIO_SIZE
        ) {
          processAudio(blob);
        } else if (listeningRef.current) {
          updateVoiceStatus(getLanguageStatus(languageRef.current));
        }
      };

      recorder.start();

      updateVoiceStatus("Listening to your voice...");

    } catch (error) {
      console.error("Recording error:", error);
      setVoiceStatus("Recording error: " + error.message);
    }
  }


  // STOP RECORDING
  function stopRecording() {
    const recorder = recorderRef.current;

    if (recorder && recorder.state === "recording") {
      try {
        recorder.stop();
      } catch (error) {
        console.log("Recorder stop:", error.message);
      }
    }
  }


  // AUTOMATIC VOICE DETECTION
  function monitorMicrophone() {
    const analyser = analyserRef.current;

    if (!analyser || !listeningRef.current) return;

    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);

    let sum = 0;

    for (const sample of samples) {
      sum += sample * sample;
    }

    const volume = Math.sqrt(sum / samples.length);
    const now = Date.now();

    // Never record AURA's own speech or process overlapping requests.
    if (
      speakingRef.current ||
      loadingRef.current ||
      processingRef.current
    ) {
      if (recorderRef.current) stopRecording();

      silenceStartRef.current = null;

      animationRef.current =
        requestAnimationFrame(monitorMicrophone);

      return;
    }

    // Estimate a quiet-room noise floor when not recording.
    if (!recorderRef.current && volume < 0.02) {
      noiseFloorRef.current =
        noiseFloorRef.current * 0.98 + volume * 0.02;
    }

    const threshold = Math.max(
      VOICE_THRESHOLD,
      noiseFloorRef.current * 3.5
    );

    if (volume > threshold) {
      silenceStartRef.current = null;

      if (!recorderRef.current) {
        startRecording();
      }

      if (recorderRef.current) {
        speechSeenRef.current = true;
      }

    } else if (recorderRef.current) {
      if (!silenceStartRef.current) {
        silenceStartRef.current = now;
      }

      const silentFor = now - silenceStartRef.current;
      const recordingFor = now - recordingStartRef.current;

      if (
        silentFor > SILENCE_DURATION &&
        recordingFor > MIN_SPEECH_TIME
      ) {
        stopRecording();
        silenceStartRef.current = null;

      } else if (recordingFor > MAX_RECORDING_TIME) {
        stopRecording();
        silenceStartRef.current = null;
      }
    }

    animationRef.current =
      requestAnimationFrame(monitorMicrophone);
  }


  // ENABLE VOICE
  async function enableVoice() {
    if (listeningRef.current) return;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone requires HTTPS or localhost.");
      }

      if (!window.MediaRecorder) {
        throw new Error("Audio recording is not supported.");
      }

      setVoiceStatus("Requesting microphone permission...");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        }
      });

      streamRef.current = stream;

      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      const audioContext = new AudioContextClass();

      await audioContext.resume();

      const source =
        audioContext.createMediaStreamSource(stream);

      const analyser = audioContext.createAnalyser();

      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.3;

      source.connect(analyser);

      sourceRef.current = source;
      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      noiseFloorRef.current = 0.003;
      silenceStartRef.current = null;

      listeningRef.current = true;

      setIsListening(true);
      setStatusError("");

      setVoiceStatus(
        "Listening for Hindi, English and Hinglish..."
      );

      monitorMicrophone();

    } catch (error) {
      console.error("Microphone error:", error);

      setStatusError(error.message);
      setVoiceStatus("Microphone error: " + error.message);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
    }
  }


  // DISABLE VOICE
  function disableVoice() {
    listeningRef.current = false;

    cancelAnimationFrame(animationRef.current);

    stopRecording();

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }

    sourceRef.current = null;
    analyserRef.current = null;

    setIsListening(false);
    setVoiceStatus("Voice listening stopped.");
  }


  // SEND TYPED MESSAGE
  async function sendText(text) {
    const cleanText = text.trim();

    if (!cleanText || loadingRef.current) return;

    loadingRef.current = true;

    setLoading(true);
    setInput("");
    setExpression("thinking");
    setStatusError("");
    setVoiceStatus("AURA is thinking...");

    addMessage("user", cleanText);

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
        throw new Error(data.error || "Chat request failed.");
      }

      addMessage("bot", data.reply);

      const language =
        data.language === "hi-IN" ? "hi-IN" : "en-IN";

      await speakReply(data.reply, language);

      setStatusError("");

    } catch (error) {
      console.error("AURA chat error:", error);

      setStatusError(error.message);
      setVoiceStatus("Server error: " + error.message);
      setExpression("error");

    } finally {
      loadingRef.current = false;
      setLoading(false);

      if (listeningRef.current && !speakingRef.current) {
        setVoiceStatus(getLanguageStatus(languageRef.current));
      }
    }
  }


  function sendMessage(event) {
    event.preventDefault();
    sendText(input);
  }


  // AUTO SCROLL
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, loading]);


  // CLEANUP
  useEffect(() => {
    return () => {
      listeningRef.current = false;

      cancelAnimationFrame(animationRef.current);

      if (recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }

      window.speechSynthesis?.cancel();
    };
  }, []);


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


      <section className={`main-layout ${robotMode ? "robot-only" : ""}`}>

        <section className="robot-panel">

          <div className="section-tag">
            <span /> HOLOGRAPHIC AI
          </div>

          <Robot expression={expression} speaking={speaking} />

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
                if (!input.trim()) return;

                window.open(
                  "https://www.google.com/search?q=" +
                  encodeURIComponent(input.trim()),
                  "_blank"
                );
              }}
            >
              ✦
            </button>
          </div>


          <div className="messages">

            {messages.map(message => (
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


          <div className="voice-controls" style={{ padding: "12px", textAlign: "center" }}>

            <p>{voiceStatus}</p>

            <p style={{ fontSize: "12px", opacity: 0.7 }}>
              Smart Listening Mode: Hindi, English and Hinglish.
              AURA resumes listening automatically after each reply.
            </p>

            {!isListening ? (
              <button
                type="button"
                onClick={enableVoice}
                style={{ margin: "8px", padding: "8px 14px" }}
              >
                Enable AURA Voice
              </button>
            ) : (
              <button
                type="button"
                onClick={disableVoice}
                style={{ margin: "8px", padding: "8px 14px" }}
              >
                Stop Listening
              </button>
            )}

          </div>


          <form className="chat-input-area" onSubmit={sendMessage}>

            <input
              value={input}
              onChange={event => setInput(event.target.value)}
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
