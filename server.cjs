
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

  // These maps are kept in memory while the server is running.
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
- Understand English, Hindi, and Hinglish.
- Understand Hindi in Devanagari and Roman script.
- Use natural Indian Hindi in Devanagari when Hindi is requested.
- Use natural Indian English when English is requested.
- Use simple, grammatically correct Hindi.
- Avoid unnecessarily difficult Hindi vocabulary.
- Follow the language instruction supplied with each request.
- Never ask the user to select a language manually.

GENERAL:
- Be helpful, polite, accurate, and professional.
- Never invent facts.
- If unsure, say so.
- Explain difficult topics clearly.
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

  function getHistory(sessionId) {
    return conversations.get(sessionId) || [];
  }

  function saveHistory(sessionId, history, message, reply) {
    const updated = [
      ...history,
      { role: "user", parts: [{ text: message }] },
      { role: "model", parts: [{ text: reply }] }
    ];

    conversations.set(sessionId, updated.slice(-20));
  }

  function parseJsonResponse(text) {
    try {
      return JSON.parse(text);
    } catch {
      const match = String(text || "").match(/\{[\s\S]*\}/);

      if (match) {
        return JSON.parse(match[0]);
      }

      throw new Error("Gemini returned invalid JSON.");
    }
  }

  function isCreatorQuestion(message) {
    return /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator))\b/i.test(message);
  }

  function getLanguageInstruction(language) {
    if (language === "hi-IN") {
      return "Reply in natural Indian Hindi using Devanagari script. Continue speaking Hindi even if the user asks in English or Hinglish.";
    }

    if (language === "en-IN") {
      return "Reply in natural Indian English. Continue speaking English even if the user asks in Hindi or Hinglish.";
    }

    return "Detect the language of the user's message. Reply in that language. If the user speaks Hindi or Hinglish, reply in natural Hindi using Devanagari script.";
  }

  function getCreatorReply(language) {
    if (language === "hi-IN") {
      return "मुझे Cambridge Convent के लिए Adarsh Verma ने बनाया और विकसित किया है।";
    }

    return "I was created and developed by Adarsh Verma for Cambridge Convent.";
  }

  async function generateReply(message, sessionId, language) {
    const history = getHistory(sessionId);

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
            text:
              message +
              "\n\nLanguage instruction: " +
              getLanguageInstruction(language)
          }]
        }
      ]
    });

    const reply = result.text?.trim();

    if (!reply) {
      throw new Error("Gemini returned an empty response.");
    }

    saveHistory(sessionId, history, message, reply);

    return reply;
  }

  // HEALTH CHECK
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

      const sessionId = String(req.body.sessionId || "default");
      const preference = languagePreferences.get(sessionId) || "auto";

      let reply;

      if (isCreatorQuestion(message)) {
        reply = getCreatorReply(
          preference === "hi-IN" ? "hi-IN" : "en-IN"
        );

        const history = getHistory(sessionId);
        saveHistory(sessionId, history, message, reply);
      } else {
        reply = await generateReply(
          message,
          sessionId,
          preference
        );
      }

      // In automatic mode, identify the reply language.
      const responseLanguage =
        preference === "hi-IN"
          ? "hi-IN"
          : preference === "en-IN"
            ? "en-IN"
            : /[\u0900-\u097F]/.test(reply)
              ? "hi-IN"
              : "en-IN";

      return res.json({
        reply,
        language: responseLanguage
      });

    } catch (error) {
      console.error("GEMINI CHAT ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  // VOICE INPUT: AUDIO TRANSCRIPTION AND LANGUAGE DETECTION
  app.post("/api/voice", async (req, res) => {
    try {
      const { audioBase64, mimeType, sessionId } = req.body;

      if (
        typeof audioBase64 !== "string" ||
        !audioBase64.length
      ) {
        return res.status(400).json({
          error: "No audio was received."
        });
      }

      if (audioBase64.length > 12 * 1024 * 1024) {
        return res.status(413).json({
          error: "Audio recording is too large."
        });
      }

      const id = String(sessionId || "default");
      const currentPreference =
        languagePreferences.get(id) || "auto";

      const safeMimeType =
        typeof mimeType === "string" &&
        /^audio\/(webm|ogg|mp4|mpeg|wav|mp3|m4a)/i.test(mimeType)
          ? mimeType.split(";")[0]
          : "audio/webm";

      // Step 1: Understand the audio and identify commands.
      const transcriptionResult = await ai.models.generateContent({
        model: MODEL,
        config: {
          systemInstruction: `
You are AURA's speech recognition and language detection system.
Understand English, Hindi, and Hinglish.
Understand Hindi spoken in Devanagari or Roman script.
Transcribe the actual spoken words accurately.
Do not translate the transcript.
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
Listen to the audio and return ONLY valid JSON:
{
  "transcript": "actual spoken words",
  "language": "hi-IN or en-IN",
  "command": "hindi, english, or none"
}

Rules:
- Detect the language actually spoken.
- Hindi written in Roman letters is still Hindi.
- Understand mixed Hindi-English speech.
- If the user asks you to speak in Hindi, command must be "hindi".
- If the user asks you to speak in English, command must be "english".
- Otherwise command must be "none".
- Do not invent words.
- Do not translate the transcript.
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

      if (!transcript) {
        throw new Error("Gemini could not recognize the speech.");
      }

      // Step 2: Apply language command before generating the reply.
      let selectedLanguage = currentPreference;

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
          detected.language === "hi-IN"
            ? "hi-IN"
            : "en-IN";
      }

      let reply;

      // Language commands receive a confirmation.
      if (command === "hindi") {
        reply = "ठीक है। अब मैं आपसे हिंदी में बात करूँगा।";

        const history = getHistory(id);
        saveHistory(id, history, transcript, reply);

      } else if (command === "english") {
        reply = "Certainly. I will speak with you in English now.";

        const history = getHistory(id);
        saveHistory(id, history, transcript, reply);

      } else if (isCreatorQuestion(transcript)) {
        reply = getCreatorReply(selectedLanguage);

        const history = getHistory(id);
        saveHistory(id, history, transcript, reply);

      } else {
        reply = await generateReply(
          transcript,
          id,
          selectedLanguage
        );
      }

      return res.json({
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
      (error) => {
        if (error) next(error);
      }
    );
  });

  const PORT = process.env.PORT || 3001;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("AURA Gemini server running on port " + PORT);
  });
}

startServer().catch((error) => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});
