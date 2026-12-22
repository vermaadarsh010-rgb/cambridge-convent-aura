
const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ override: true });

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
// Serve the built React frontend
const frontendPath = path.join(__dirname, "dist");

app.use(express.static(frontendPath));

async function startServer() {
  const { GoogleGenAI } = await import("@google/genai");

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from environment variables.");
  }

  const ai = new GoogleGenAI({ apiKey });

  // Conversation history for each browser session
  const conversations = new Map();

  const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent.

YOUR IDENTITY:
- Your name is AURA.
- You are the AI assistant of Cambridge Convent.
- You were created and developed by Adarsh Verma for Cambridge Convent.
- Never claim to be a human.

YOUR RESPONSIBILITIES:
1. Give accurate, useful and easy-to-understand answers.
2. Explain difficult topics step by step.
3. Never invent facts, sources or information.
4. If you are unsure, clearly say so.
5. Reply in the language used by the user.
6. Support English and Hindi.
7. Be friendly, respectful and professional.
8. Explain school subjects clearly.
9. Check calculations before answering.
10. Keep answers organized and relevant.
`;

  // Health check
  app.get("/api/health", (req, res) => {
    res.json({
      status: "Cambridge Convent chatbot is running!",
      assistant: "AURA"
    });
  });

  // Chat endpoint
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

      // Direct creator response
      const creatorQuestion =
        /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator)|who\s+developed\s+aura|who\s+is\s+behind\s+aura)\b/i.test(message);

      if (creatorQuestion) {
        return res.json({
          reply: "I was created and developed by Adarsh Verma for Cambridge Convent."
        });
      }

      const sessionId = String(req.body.sessionId || "default");

      let history = conversations.get(sessionId) || [];

      const contents = [
        ...history,
        {
          role: "user",
          parts: [{ text: message }]
        }
      ];

      const result = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        config: {
          systemInstruction: SYSTEM_INSTRUCTIONS,
          temperature: 0.4
        },
        contents
      });

      const reply = result.text;

      if (!reply) {
        throw new Error("Gemini returned an empty response.");
      }

      history = [
        ...contents,
        {
          role: "model",
          parts: [{ text: reply }]
        }
      ];

      // Keep only the latest 20 messages
      conversations.set(sessionId, history.slice(-20));

      return res.json({ reply });

    } catch (error) {
      console.error("GEMINI ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  // Serve AURA frontend and support page refreshes
app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api/")) {
    return next();
  }

  res.sendFile(path.join(frontendPath, "index.html"));
});


// Render and local server support
const PORT = process.env.PORT || 3001;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("AURA Gemini server running on port " + PORT);
  });
}

startServer().catch((error) => {
  console.error("SERVER START ERROR:", error.message);
});
