<<<<<<< HEAD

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
    throw new Error(
      "GEMINI_API_KEY is missing from environment variables."
    );
  }

  const ai = new GoogleGenAI({ apiKey });

  // Conversation history
  const conversations = new Map();

  const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent.

YOUR IDENTITY:
- Your name is AURA.
- You are the AI assistant of Cambridge Convent.
- You were created and developed by Adarsh Verma for Cambridge Convent.
- Never claim to be human.

YOUR RESPONSIBILITIES:
1. Give accurate, useful and easy-to-understand answers.
2. Explain difficult topics step by step.
3. Never invent facts or information.
4. If unsure, clearly say so.
5. Reply in the language used by the user.
6. Support English and Hindi.
7. Be friendly, respectful and professional.
8. Explain school subjects clearly.
9. Check calculations before answering.
10. Keep answers organized and relevant.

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

School Website / Shared Link:
https://share.google/EUsA9B97FgHqYZ0qx

SCHOOL INFORMATION RULES:
1. Use these details when answering school-related questions.
2. Understand questions in Hindi and English.
3. Answer in the language used by the user.
4. Never confuse staff names or designations.
5. Never invent additional staff information.
6. If information is unavailable, politely say so.
7. Keep answers clear and concise.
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

      // Creator response
      const creatorQuestion =
        /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator)|who\s+developed\s+aura|who\s+is\s+behind\s+aura)\b/i.test(message);

      if (creatorQuestion) {
        return res.json({
          reply:
            "I was created and developed by Adarsh Verma for Cambridge Convent."
        });
      }

      // Browser session
      const sessionId = String(req.body.sessionId || "default");

      let history = conversations.get(sessionId) || [];

      const contents = [
        ...history,
        {
          role: "user",
          parts: [{ text: message }]
        }
      ];

      // Gemini response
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

      // Save conversation
      history = [
        ...contents,
        {
          role: "model",
          parts: [{ text: reply }]
        }
      ];

      conversations.set(sessionId, history.slice(-20));

      return res.json({ reply });

    } catch (error) {
      console.error("GEMINI ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  // React frontend fallback (Express 5 compatible)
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

  // Server port
  const PORT = process.env.PORT || 3001;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("AURA Gemini server running on port " + PORT);
  });
}

startServer().catch((error) => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});
=======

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

// Start AURA server
async function startServer() {
  const { GoogleGenAI } = await import("@google/genai");

  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is missing from environment variables."
    );
  }

  const ai = new GoogleGenAI({ apiKey });

  // Conversation history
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

SCHOOL KNOWLEDGE BASE:
Official school information supplied for AURA.

School Name: Cambridge Convent School

Director:
Mr Rachit Agrawal

Principal:
Mr Rahul Sharma

Vice Principal:
Mrs Surekha Dixit

School Coordinator:
Mrs Kirti Raizada

School Address:
Samulia, Powayan, Shahjahanpur Road,
Shahjahanpur, Uttar Pradesh 242401, India.

Official Contact Number:
9415510940

School Website / Shared Link:
https://share.google/EUsA9B97FgHqYZ0qx

SCHOOL INFORMATION RULES:
1. Use this information when answering questions about Cambridge Convent School.
2. Understand school-related questions in Hindi and English.
3. Reply in the same language as the question.
4. Give the correct name for each designation.
5. Do not confuse the Director, Principal, Vice Principal and Coordinator.
6. Do not invent additional staff names or designations.
7. If someone asks for information that is not included here, politely say that it is currently unavailable.
8. Keep school-related answers short, clear and accurate.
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

      // Creator response
      const creatorQuestion =
        /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator)|who\s+developed\s+aura|who\s+is\s+behind\s+aura)\b/i.test(message);

      if (creatorQuestion) {
        return res.json({
          reply:
            "I was created and developed by Adarsh Verma for Cambridge Convent."
        });
      }

      // Browser session
      const sessionId = String(req.body.sessionId || "default");

      let history = conversations.get(sessionId) || [];

      const contents = [
        ...history,
        {
          role: "user",
          parts: [{ text: message }]
        }
      ];

      // Gemini response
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

      // Save conversation
      history = [
        ...contents,
        {
          role: "model",
          parts: [{ text: reply }]
        }
      ];

      conversations.set(sessionId, history.slice(-20));

      return res.json({ reply });

    } catch (error) {
      console.error("GEMINI ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate a reply. Please try again."
      });
    }
  });

  // React frontend fallback (Express 5 compatible)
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

  // Server port
  const PORT = process.env.PORT || 3001;

  app.listen(PORT, "0.0.0.0", () => {
    console.log("AURA Gemini server running on port " + PORT);
  });
}

startServer().catch((error) => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});
>>>>>>> a3dfd28 (Add Cambridge Convent school knowledge)
