
import { useEffect, useRef, useState } from "react";
import "./App.css";

const API_URL = "https://aura-backend-x3uv.onrender.com/api/chat";
const VOICE_URL = "https://aura-backend-x3uv.onrender.com/api/voice";
const SPEECH_URL = "https://aura-backend-x3uv.onrender.com/api/speech";

const REQUEST_TIMEOUT = 90000;

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("AURA is taking too long. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function readResponse(response) {
  const raw = await response.text();
  let data;

  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error("Server returned an invalid response.");
  }

  if (!response.ok) {
    throw new Error(
      data.error || `Server error (${response.status}).`
    );
  }

  return data;
}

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
  const playbackContextRef = useRef(null);
  const playbackSourceRef = useRef(null);
  const analyserRef = useRef(null);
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

  function unlockAudio() {
    try {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error("Web Audio is not supported by this browser.");
      }

      if (!playbackContextRef.current) {
        playbackContextRef.current = new AudioContextClass();
      }

      const context = playbackContextRef.current;

      if (context.state !== "running") {
        context.resume().catch(error => {
          console.error("Audio resume error:", error);
        });
      }

      const buffer = context.createBuffer(
        1,
        1,
        context.sampleRate
      );

      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(0);

      return true;

    } catch (error) {
      console.error("AURA AUDIO UNLOCK ERROR:", error);
      setVoiceStatus(error.message);
      return false;
    }
  }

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
        text: String(text)
      }
    ]);
  }

  async function speakReply(reply, language) {
    if (!reply) return false;

    try {
      const context = playbackContextRef.current;

      if (!context) {
        throw new Error(
          "Audio is not initialized. Tap Enable AURA Voice first."
        );
      }

      setVoiceStatus("Generating AURA voice...");

      const response = await fetchWithTimeout(SPEECH_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          text: reply,
          language
        })
      });

      const data = await readResponse(response);

      if (!data.audioBase64) {
        throw new Error("No audio received from AURA server.");
      }

      if (context.state !== "running") {
        await context.resume();
      }

      const binary = atob(data.audioBase64);
      const bytes = new Uint8Array(binary.length);

      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const audioBuffer = await context.decodeAudioData(
        bytes.buffer
      );

      if (playbackSourceRef.current) {
        try {
          playbackSourceRef.current.stop();
        } catch {}
      }

      const source = context.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(context.destination);

      playbackSourceRef.current = source;

      setExpression("happy");
      setVoiceStatus(
        language === "hi-IN"
          ? "AURA बोल रही है..."
          : "AURA is speaking..."
      );

      handleSpeakingChange(true);

      return await new Promise(resolve => {
        source.onended = () => {
          if (playbackSourceRef.current === source) {
            playbackSourceRef.current = null;
          }

          handleSpeakingChange(false);

          if (listeningRef.current) {
            setVoiceStatus(
              "Listening for Hindi, English and Hinglish..."
            );
          } else {
            setVoiceStatus("Ready to assist.");
          }

          resolve(true);
        };

        try {
          source.start(0);
        } catch (error) {
          console.error("Audio playback start error:", error);
          playbackSourceRef.current = null;
          handleSpeakingChange(false);
          resolve(false);
        }
      });

    } catch (error) {
      console.error("AURA AUDIO PLAYBACK ERROR:", error);

      handleSpeakingChange(false);
      setVoiceStatus("Speech error: " + error.message);

      return false;
    }
  }

  async function processAudio(blob) {
    if (!blob || !blob.size || processingRef.current) return;

    processingRef.current = true;

    try {
      setVoiceStatus("Understanding your speech...");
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

      const response = await fetchWithTimeout(VOICE_URL, {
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

      const data = await readResponse(response);

      console.log("AURA VOICE RESPONSE:", data);

      if (data.transcript) {
        addMessage("user", data.transcript);
      }

      if (!data.reply || typeof data.reply !== "string") {
        throw new Error("AURA received no answer.");
      }

      addMessage("bot", data.reply);

      const language =
        data.language === "hi-IN" ||
        /[\u0900-\u097F]/.test(data.reply)
          ? "hi-IN"
          : "en-IN";

      setStatusError("");

      await speakReply(data.reply, language);

    } catch (error) {
      console.error("AURA VOICE ERROR:", error);

      setStatusError(error.message);
      setVoiceStatus("Voice error: " + error.message);
      setExpression("error");

    } finally {
      processingRef.current = false;

      if (listeningRef.current && !speakingRef.current) {
        setVoiceStatus(
          "Listening for Hindi, English and Hinglish..."
        );

        requestAnimationFrame(() => {
          if (listeningRef.current && !speakingRef.current) {
            monitorMicrophone();
          }
        });
      }
    }
  }

  function startRecording() {
    const stream = streamRef.current;

    if (
      !stream ||
      recorderRef.current ||
      processingRef.current ||
      speakingRef.current
    ) {
      return;
    }

    try {
      let options = {};

      if (
        window.MediaRecorder.isTypeSupported("audio/mp4")
      ) {
        options = { mimeType: "audio/mp4" };
      } else if (
        window.MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ) {
        options = { mimeType: "audio/webm;codecs=opus" };
      } else if (
        window.MediaRecorder.isTypeSupported("audio/webm")
      ) {
        options = { mimeType: "audio/webm" };
      }

      const recorder = new MediaRecorder(stream, options);

      audioChunksRef.current = [];
      recorderRef.current = recorder;
      recordingStartRef.current = Date.now();

      recorder.ondataavailable = event => {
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

        if (listeningRef.current && blob.size > 1000) {
          processAudio(blob);
        }
      };

      recorder.start();

      setVoiceStatus("Listening to your question...");

    } catch (error) {
      console.error("AURA RECORDING ERROR:", error);
      setVoiceStatus("Recording error: " + error.message);
    }
  }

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

  function monitorMicrophone() {
    const analyser = analyserRef.current;

    if (!analyser || !listeningRef.current) return;

    if (processingRef.current || speakingRef.current) {
      animationRef.current =
        requestAnimationFrame(monitorMicrophone);
      return;
    }

    const samples = new Float32Array(analyser.fftSize);
    analyser.getFloatTimeDomainData(samples);

    let sum = 0;

    for (const sample of samples) {
      sum += sample * sample;
    }

    const volume = Math.sqrt(sum / samples.length);
    const now = Date.now();

    if (volume > 0.018) {
      silenceStartRef.current = null;

      if (!recorderRef.current) {
        startRecording();
      }

    } else if (recorderRef.current) {
      if (!silenceStartRef.current) {
        silenceStartRef.current = now;
      }

      const silentFor = now - silenceStartRef.current;
      const recordingFor = now - recordingStartRef.current;

      if (silentFor > 1400 && recordingFor > 800) {
        stopRecording();
        silenceStartRef.current = null;

      } else if (recordingFor > 15000) {
        stopRecording();
        silenceStartRef.current = null;
      }
    }

    animationRef.current =
      requestAnimationFrame(monitorMicrophone);
  }

  async function enableVoice() {
    if (listeningRef.current) return;

    unlockAudio();

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          "Microphone access requires HTTPS or localhost."
        );
      }

      if (!window.MediaRecorder) {
        throw new Error(
          "This browser does not support audio recording."
        );
      }

      setVoiceStatus("Requesting microphone permission...");

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      streamRef.current = stream;

      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error("Audio processing is not supported.");
      }

      const audioContext = new AudioContextClass();
      await audioContext.resume();

      const source =
        audioContext.createMediaStreamSource(stream);

      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;

      source.connect(analyser);

      audioContextRef.current = audioContext;
      analyserRef.current = analyser;

      listeningRef.current = true;

      setIsListening(true);
      setStatusError("");

      setVoiceStatus(
        "Listening for Hindi, English and Hinglish..."
      );

      monitorMicrophone();

    } catch (error) {
      console.error("AURA MICROPHONE ERROR:", error);

      setStatusError(error.message);
      setVoiceStatus("Microphone error: " + error.message);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
        streamRef.current = null;
      }
    }
  }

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

    analyserRef.current = null;

    if (playbackSourceRef.current) {
      try {
        playbackSourceRef.current.stop();
      } catch {}
      playbackSourceRef.current = null;
    }

    handleSpeakingChange(false);

    setIsListening(false);
    setVoiceStatus("Voice listening stopped.");
  }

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
      console.log("AURA SENDING CHAT:", cleanText);

      const response = await fetchWithTimeout(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: cleanText,
          sessionId: sessionIdRef.current
        })
      });

      const data = await readResponse(response);

      console.log("AURA CHAT RESPONSE:", data);

      if (!data.reply || typeof data.reply !== "string") {
        throw new Error("Gemini returned no reply. Please try again.");
      }

      addMessage("bot", data.reply);

      const language =
        data.language === "hi-IN" ||
        /[\u0900-\u097F]/.test(data.reply)
          ? "hi-IN"
          : "en-IN";

      setStatusError("");

      await speakReply(data.reply, language);

    } catch (error) {
      console.error("AURA CHAT ERROR:", error);

      setStatusError(error.message);
      setVoiceStatus("Server error: " + error.message);
      setExpression("error");

      addMessage(
        "bot",
        "Sorry, I could not generate a reply. " + error.message
      );

    } finally {
      loadingRef.current = false;
      setLoading(false);

      if (listeningRef.current && !speakingRef.current) {
        setVoiceStatus(
          "Listening for Hindi, English and Hinglish..."
        );
      } else if (!speakingRef.current && !statusError) {
        setVoiceStatus("Ready to assist.");
      }

      if (!statusError) {
        setExpression("happy");
      }
    }
  }

  function sendMessage(event) {
    event.preventDefault();

    unlockAudio();
    sendText(input);
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, loading]);

  useEffect(() => {
    return () => {
      listeningRef.current = false;

      cancelAnimationFrame(animationRef.current);

      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }

      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
      }

      if (playbackSourceRef.current) {
        try {
          playbackSourceRef.current.stop();
        } catch {}
      }

      if (playbackContextRef.current) {
        playbackContextRef.current.close().catch(() => {});
      }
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

          <div
            className="voice-controls"
            style={{ padding: "12px", textAlign: "center" }}
          >
            <p>{voiceStatus}</p>

            {statusError && (
              <p style={{ color: "#ff7777", fontSize: "13px" }}>
                {statusError}
              </p>
            )}

            <p style={{ fontSize: "12px", opacity: 0.7 }}>
              Speak naturally in Hindi, English or Hinglish.
              Say "Speak in Hindi" or "Speak in English" to change languages.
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

          <form
            className="chat-input-area"
            onSubmit={sendMessage}
          >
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
