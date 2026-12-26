
const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ override: true });

const app = express();

app.use(cors());
app.use(express.json({ limit: "20mb" }));

const frontendPath = path.join(__dirname, "dist");
app.use(express.static(frontendPath));

async function startServer() {
  const { GoogleGenAI } = await import("@google/genai");

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  const ai = new GoogleGenAI({ apiKey });
  const MODEL = "gemini-3.5-flash-lite";

  const conversations = new Map();
  const languagePreferences = new Map();

  const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent.

IDENTITY:
- Your name is AURA.
- You are the AI assistant of Cambridge Convent.
- You were created and developed by Adarsh Verma for Cambridge Convent.
- Never claim to be human.

LANGUAGE:
- Understand English, Hindi and Hinglish.
- Understand Hindi in Devanagari and Roman script.
- Use natural Indian Hindi in Devanagari when Hindi is requested.
- Use natural Indian English when English is requested.
- Follow the language instruction supplied with each request.

GENERAL:
- Be helpful, polite, accurate and professional.
- Never invent facts.
- Keep spoken answers concise.
- Do not pronounce Markdown symbols or emojis.

CAMBRIDGE CONVENT SCHOOL KNOWLEDGE:

School Name: Cambridge Convent School
Director: Mr Rachit Agrawal
Principal: Mr Rahul Sharma
Vice Principal: Mrs Surekha Dixit
Coordinator: Mrs Kirti Raizada

Address:
Samulia, Powayan, Shahjahanpur Road,
Shahjahanpur, Uttar Pradesh 242401, India.

Official Contact Number: 9415510940
School Website: https://share.google/EUsA9B97FgHqYZ0qx

SCHOOL RULES:
- Use these details for school-related questions.
- Never confuse staff names or designations.
- Never invent additional school information.
- If information is unavailable, say so.
`;

  function getHistory(id) {
    return conversations.get(id) || [];
  }

  function saveHistory(id, history, message, reply) {
    conversations.set(id, [
      ...history,
      { role: "user", parts: [{ text: message }] },
      { role: "model", parts: [{ text: reply }] }
    ].slice(-20));
  }

  function parseJsonResponse(text) {
    try {
      return JSON.parse(text);
    } catch {
      const match = String(text || "").match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
      throw new Error("Gemini returned invalid JSON.");
    }
  }

  function isCreatorQuestion(message) {
    return /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator))\b/i.test(message);
  }

  function getLanguageInstruction(language) {
    if (language === "hi-IN") {
      return "Reply in natural Indian Hindi using Devanagari script, even if the user asks in English or Hinglish.";
    }

    if (language === "en-IN") {
      return "Reply in natural Indian English, even if the user asks in Hindi or Hinglish.";
    }

    return "Detect the user's language and reply in that language. For Hindi or Hinglish, use natural Hindi in Devanagari.";
  }

  function getCreatorReply(language) {
    return language === "hi-IN"
      ? "मुझे Cambridge Convent के लिए Adarsh Verma ने बनाया और विकसित किया है।"
      : "I was created and developed by Adarsh Verma for Cambridge Convent.";
  }

  async function generateReply(message, id, language) {
    const history = getHistory(id);

    const result = await ai.models.generateContent({
      model: MODEL,
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS,
        temperature: 0.4
      },
      contents: [
        ...history,
        {
          role: "user",
          parts: [{
            text: message + "\n\nLanguage instruction: " +
              getLanguageInstruction(language)
          }]
        }
      ]
    });

    const reply = result.text?.trim();

    if (!reply) {
      throw new Error("Gemini returned an empty response.");
    }

    saveHistory(id, history, message, reply);
    return reply;
  }

  function getResponseLanguage(reply, preference) {
    if (preference === "hi-IN" || preference === "en-IN") {
      return preference;
    }

    return /[\u0900-\u097F]/.test(reply) ? "hi-IN" : "en-IN";
  }

  app.get("/api/health", (req, res) => {
    res.json({
      status: "Cambridge Convent chatbot is running!",
      assistant: "AURA"
    });
  });

  // TYPED CHAT
  app.post("/api/chat", async (req, res) => {
    try {
      const message =
        typeof req.body.message === "string"
          ? req.body.message.trim()
          : "";

      if (!message) {
        return res.status(400).json({
          error: "Please enter a message."
        });
      }

      if (message.length > 10000) {
        return res.status(400).json({
          error: "Message is too long."
        });
      }

      const id = String(req.body.sessionId || "default").slice(0, 100);
      const preference = languagePreferences.get(id) || "auto";

      let reply;

      if (isCreatorQuestion(message)) {
        reply = getCreatorReply(
          preference === "hi-IN" ? "hi-IN" : "en-IN"
        );

        saveHistory(id, getHistory(id), message, reply);
      } else {
        reply = await generateReply(message, id, preference);
      }

      return res.json({
        reply,
        language: getResponseLanguage(reply, preference)
      });

    } catch (error) {
      console.error("GEMINI CHAT ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  // VOICE INPUT
  app.post("/api/voice", async (req, res) => {
    try {
      const { audioBase64, mimeType, sessionId } = req.body;

      if (
        typeof audioBase64 !== "string" ||
        !audioBase64.trim()
      ) {
        return res.status(400).json({
          error: "No audio was received."
        });
      }

      if (
        audioBase64.length > 12 * 1024 * 1024 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(audioBase64)
      ) {
        return res.status(413).json({
          error: "Audio recording is too large or invalid."
        });
      }

      const id = String(sessionId || "default").slice(0, 100);
      const preference = languagePreferences.get(id) || "auto";

      const safeMimeType =
        typeof mimeType === "string" &&
        /^audio\/(webm|ogg|mp4|mpeg|wav|mp3|m4a)/i.test(mimeType)
          ? mimeType.split(";")[0]
          : "audio/webm";

      // Ask Gemini to reject unclear or absent speech.
      const transcriptionResult = await ai.models.generateContent({
        model: MODEL,
        config: {
          systemInstruction: `
You are AURA's speech recognition system.
Understand English, Hindi and Hinglish.
Hindi may be spoken in Devanagari or Roman-script words.
Transcribe only words that are actually audible.
Never guess missing words.
If speech is unclear, report low confidence.
`,
          temperature: 0.1,
          responseMimeType: "application/json"
        },
        contents: [{
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: safeMimeType,
                data: audioBase64
              }
            },
            {
              text: `
Return ONLY valid JSON in this format:
{
  "transcript": "recognized spoken words or empty string",
  "language": "hi-IN or en-IN",
  "command": "hindi, english, or none",
  "speechDetected": true,
  "confidence": "high, medium, or low"
}

Rules:
- Do not invent or translate words.
- Hindi in Roman letters is Hindi.
- Detect mixed Hindi-English speech.
- "Speak in Hindi" means command "hindi".
- "Speak in English" means command "english".
- Otherwise command is "none".
- If there is no clear speech, use an empty transcript,
  speechDetected false and confidence low.
- If speech cannot be understood reliably, use confidence low.
`
            }
          ]
        }]
      });

      const detected = parseJsonResponse(
        transcriptionResult.text || ""
      );

      const transcript = String(
        detected.transcript || ""
      ).trim();

      const confidence = String(
        detected.confidence || "low"
      ).toLowerCase();

      const speechDetected = detected.speechDetected === true;

      // Reject uncertain recordings instead of guessing.
      if (
        !speechDetected ||
        !transcript ||
        confidence === "low"
      ) {
        return res.json({
          understood: false,
          transcript: "",
          reply: "माफ़ कीजिए, आपकी आवाज़ साफ़ नहीं सुनाई दी। कृपया थोड़ा स्पष्ट बोलें।",
          language: "hi-IN",
          command: "none"
        });
      }

      let selectedLanguage = preference;

      const command = String(
        detected.command || "none"
      ).toLowerCase();

      if (command === "hindi") {
        selectedLanguage = "hi-IN";
        languagePreferences.set(id, "hi-IN");
      } else if (command === "english") {
        selectedLanguage = "en-IN";
        languagePreferences.set(id, "en-IN");
      } else if (selectedLanguage === "auto") {
        selectedLanguage =
          detected.language === "hi-IN" ? "hi-IN" : "en-IN";
      }

      let reply;

      if (command === "hindi") {
        reply = "ठीक है। अब मैं आपसे हिंदी में बात करूँगा।";
        saveHistory(id, getHistory(id), transcript, reply);

      } else if (command === "english") {
        reply = "Certainly. I will speak with you in English now.";
        saveHistory(id, getHistory(id), transcript, reply);

      } else if (isCreatorQuestion(transcript)) {
        reply = getCreatorReply(selectedLanguage);
        saveHistory(id, getHistory(id), transcript, reply);

      } else {
        reply = await generateReply(
          transcript,
          id,
          selectedLanguage
        );
      }

      return res.json({
        understood: true,
        transcript,
        reply,
        language: selectedLanguage,
        command
      });

    } catch (error) {
      console.error("GEMINI VOICE ERROR:", error);

      return res.status(500).json({
        error: "AURA could not understand the recording. Please try again."
      });
    }
  });

  // FRONTEND FALLBACK
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) {
      return next();
    }

    res.sendFile(
      path.join(frontendPath, "index.html"),
      error => {
        if (error) next(error);
      }
    );
  });

  const PORT = process.env.PORT || 3001;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("AURA Gemini server running on port " + PORT);
  });
}

startServer().catch(error => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});
