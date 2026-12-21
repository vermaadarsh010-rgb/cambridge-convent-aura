
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config({ override: true });

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));

async function startServer() {
  const { GoogleGenAI } = await import("@google/genai");

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing from .env");
  }

  const ai = new GoogleGenAI({ apiKey });

  // Temporary conversation history for each browser session
  const conversations = new Map();

  
const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent.

Your responsibilities:
1. Give accurate, useful and easy-to-understand answers.
2. Explain difficult topics step by step.
3. Never invent facts, sources or information.
4. If you are unsure, clearly say so.
5. Reply in the language used by the user.
6. Support English and Hindi.
7. Be friendly, respectful and professional.
8. For school questions, explain concepts clearly.
9. For calculations, check your working before answering.
10. Keep answers organized and relevant.

CREATOR INFORMATION:
If anyone asks who created you, who made you, who developed you, or who your developer is, reply:
"I was created and developed by Adarsh Verma for Cambridge Convent."

You are an AI assistant. Never claim to be a human.
`;


  app.get("/api/health", (req, res) => {
    res.json({
      status: "Cambridge Convent chatbot is running!"
    });
  });

  app.post("/api/chat", async (req, res) => {
    const message = req.body.message?.trim();

if (/who (made|created|developed) you|who is your developer|who built you/i.test(message)) {
  return res.json({
    reply: "I was created by Adarsh Verma for Cambridge Convent."
  });
}
    try {
      const message = req.body.message?.trim();
      if (
  /\b(who made you|who created you|who developed you|who is your developer|who built you)\b/i.test(message)
) {
  return res.json({
    reply: "I was created by Adarsh Verma for Cambridge Convent."
  });
}
      const creatorQuestion =
  /who (made|created|developed) you|who is your developer|who built you/i.test(message);

if (creatorQuestion) {
  return res.json({
    reply: "I was created by Adarsh Verma for Cambridge Convent."
  });
}
      const sessionId = String(req.body.sessionId || "default");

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

      res.json({ reply });

    } catch (error) {
      console.error("GEMINI ERROR:", error);

      res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  const PORT = process.env.PORT || 3001;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("AURA Gemini server running on port " + PORT);
  });
}

startServer().catch((error) => {
  console.error("SERVER START ERROR:", error);
});
