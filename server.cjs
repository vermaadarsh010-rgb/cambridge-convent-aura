
const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ override: true });

const app = express();

app.use(cors());
app.use(express.json({ limit: "15mb" }));

const frontendPath = path.join(__dirname, "dist");
app.use(express.static(frontendPath));

async function startServer() {
  const { GoogleGenAI } = await import("@google/genai");

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing.");
  }

  const ai = new GoogleGenAI({ apiKey });

  const conversations = new Map();
  const languagePreferences = new Map();

  const MODEL = "gemini-3.5-flash-lite";

  const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent.

IDENTITY:
- Your name is AURA.
- You are the AI assistant of Cambridge Convent.
- You were created and developed by Adarsh Verma for Cambridge Convent.
- Never claim to be human.

LANGUAGE RULES:
- Understand English, Hindi, and Hinglish.
- Understand Hindi spoken in Devanagari or Roman script.
- Detect the language the user actually speaks.
- Reply in natural Indian Hindi when the user speaks Hindi.
- Use Devanagari script for Hindi answers.
- Reply in natural English when the user speaks English.
- Understand mixed Hindi-English sentences.
- For Hinglish, understand the meaning and reply naturally.
- Follow an explicit request to speak in Hindi or English.
- Do not ask the user to select a language.
- Use simple, grammatically correct Hindi.
- Avoid unnecessary English and Urdu-heavy vocabulary in Hindi answers.
- Make spoken answers clear and easy to understand.
- Never pronounce Markdown symbols or emojis.

VOICE COMMANDS:
- If the user asks you to speak in Hindi, set command to "hindi".
- If the user asks you to speak in English, set command to "english".
- Otherwise set command to "none".
- A language command is an instruction, not an ordinary question.
- Confirm the language change briefly in the requested language.

GENERAL RULES:
- Give accurate and useful answers.
- Never invent facts.
- If unsure, say so.
- Explain difficult topics step by step.
- Be friendly, respectful, and professional.
- Check calculations before answering.

CAMBRIDGE CONVENT SCHOOL KNOWLEDGE BASE:

School Name: Cambridge Convent School

Director: Mr Rachit Agrawal
Principal: Mr Rahul Sharma
Vice Principal: Mrs Surekha Dixit
Coordinator: Mrs Kirti Raizada

School Address:
Samulia, Powayan, Shahjahanpur Road,
Shahjahanpur, Uttar Pradesh 242401, India.

Official Contact Number: 9415510940

School Website:
https://share.google/EUsA9B97FgHqYZ0qx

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
      {
        role: "user",
        parts: [{ text: message }]
      },
      {
        role: "model",
        parts: [{ text: reply }]
      }
    ];

    conversations.set(sessionId, updated.slice(-20));
  }

  function parseJsonResponse(text) {
    try {
      return JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);

      if (match) {
        return JSON.parse(match[0]);
      }

      throw new Error("Gemini returned an invalid response.");
    }
  }

  async function generateTypedReply(message, sessionId) {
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
            text: `
User message: ${message}

Respond in the language used by the user.
If the user explicitly requests a language change, follow it.
`
          }]
        }
      ]
    });

    const reply = result.text;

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

      const sessionId = String(
        req.body.sessionId || "default"
      );

      const creatorQuestion =
        /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator))\b/i.test(message);

      if (creatorQuestion) {
        const reply =
          "I was created and developed by Adarsh Verma for Cambridge Convent.";

        return res.json({
          reply,
          language: "en-IN"
        });
      }

      const reply = await generateTypedReply(
        message,
        sessionId
      );

      return res.json({
        reply,
        language: "auto"
      });

    } catch (error) {
      console.error("GEMINI CHAT ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  // AUTOMATIC AUDIO UNDERSTANDING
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

      const history = getHistory(id);

      const currentPreference =
        languagePreferences.get(id) || "auto";

      const safeMimeType =
        typeof mimeType === "string" &&
        /^audio\/(webm|ogg|mp4|mpeg|wav)/i.test(mimeType)
          ? mimeType.split(";")[0]
          : "audio/webm";

      const prompt = `
Listen carefully to the attached audio.

Identify what the user said, including Hindi, English,
and mixed Hindi-English speech.

Current explicit language preference: ${currentPreference}

Return ONLY valid JSON in this exact structure:

{
  "transcript": "What the user said",
  "language": "hi-IN or en-IN",
  "command": "hindi, english, or none",
  "reply": "Your response to the user"
}

IMPORTANT:
1. Transcribe the actual spoken words.
2. Understand Hindi even when spoken in Roman script.
3. Understand Hinglish.
4. If the user says "Speak in Hindi" or equivalent,
   set command to "hindi".
5. If the user says "Speak in English" or equivalent,
   set command to "english".
6. For other messages, set command to "none".
7. If command is "hindi", reply in natural Indian Hindi
   using Devanagari script.
8. If command is "english", reply in natural English.
9. Otherwise, reply in the language of the spoken question.
10. If the user mixes Hindi and English, understand both.
11. Do not invent school information.
12. Do not return Markdown outside the JSON.
13. Keep your reply suitable for spoken conversation.
`;

      const result = await ai.models.generateContent({
        model: MODEL,
        config: {
          systemInstruction: SYSTEM_INSTRUCTIONS,
          temperature: 0.3,
          responseMimeType: "application/json"
        },
        contents: [
          ...history,
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: safeMimeType,
                  data: audioBase64
                }
              },
              {
                text: prompt
              }
            ]
          }
        ]
      });

      const parsed = parseJsonResponse(result.text || "");

      const transcript =
        String(parsed.transcript || "").trim();

      const reply =
        String(parsed.reply || "").trim();

      let language =
        parsed.language === "hi-IN"
          ? "hi-IN"
          : "en-IN";

      const command = parsed.command;

      if (!transcript || !reply) {
        throw new Error("Gemini could not understand the audio.");
      }

      if (command === "hindi") {
        languagePreferences.set(id, "hi-IN");
        language = "hi-IN";
      } else if (command === "english") {
        languagePreferences.set(id, "en-IN");
        language = "en-IN";
      } else {
        const preference = languagePreferences.get(id);

        if (preference && currentPreference !== "auto") {
          language = preference;
        }
      }

      saveHistory(id, history, transcript, reply);

      return res.json({
        transcript,
        reply,
        language,
        command: command || "none"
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
    if (
      req.method !== "GET" ||
      req.path.startsWith("/api/")
    ) {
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
    console.log(
      "AURA Gemini server running on port " + PORT
    );
  });
}

startServer().catch((error) => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});
