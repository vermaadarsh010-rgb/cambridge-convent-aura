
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
  try {
    const { GoogleGenAI } = await import("@google/genai");

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });

    const MODEL =
      process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent School.

Be helpful, polite, friendly and accurate.

Understand Hindi, English and Hinglish.
Reply in the language used by the user.

If the user says "Speak in Hindi", speak Hindi.
If the user says "Speak in English", speak English.

Do not invent facts or information.

CAMBRIDGE CONVENT SCHOOL:

Director: Mr Rachit Agrawal
Principal: Mr Rahul Sharma
Vice Principal: Mrs Surekha Dixit
Coordinator: Mrs Kirti Raizada

Address: Samulia, Powayan, Shahjahanpur Road,
Shahjahanpur, Uttar Pradesh 242401, India.

Phone: 9415510940

AURA was created and developed by Adarsh Verma
for Cambridge Convent School.
`;

    // HEALTH CHECK
    app.get("/api/health", (req, res) => {
      res.json({
        status: "ok",
        message: "Cambridge Convent chatbot is running!"
      });
    });

    // GEMINI CHAT
    app.post("/api/chat", async (req, res) => {
      try {
        const message = String(
          req.body.message || ""
        ).trim();

        if (!message) {
          return res.status(400).json({
            error: "Please enter a message."
          });
        }

        console.log("AURA QUESTION:", message);

        const response = await ai.models.generateContent({
          model: MODEL,
          contents: message,
          config: {
            systemInstruction: SYSTEM_INSTRUCTIONS,
            temperature: 0.7
          }
        });

        const reply = response.text;

        if (!reply) {
          throw new Error("Gemini returned an empty answer.");
        }

        res.json({
          reply,
          language: /[\u0900-\u097F]/.test(reply)
            ? "hi-IN"
            : "en-IN"
        });

      } catch (error) {
        console.error("CHAT ERROR:", error);

        res.status(500).json({
          error: error.message || "Chat failed."
        });
      }
    });

    // FRONTEND
    app.get("*", (req, res) => {
      res.sendFile(
        path.join(frontendPath, "index.html")
      );
    });

    const PORT = process.env.PORT || 3001;

    app.listen(PORT, () => {
      console.log(
        `AURA Gemini server running on port ${PORT}`
      );
    });

  } catch (error) {
    console.error("SERVER START ERROR:", error);
    process.exit(1);
  }
}

startServer();
