
const express = require("express");
const cors = require("cors");
const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ override: true });

const app = express();

app.use(cors());
app.use(express.json({ limit: "20mb" }));

const PORT = process.env.PORT || 3001;
const FRONTEND_PATH = path.join(__dirname, "dist");

app.use(express.static(FRONTEND_PATH));


// START SERVER
async function startServer() {
  try {
    console.log("AURA: Initializing Gemini...");

    if (!process.env.GEMINI_API_KEY) {
      throw new Error("GEMINI_API_KEY is missing.");
    }

    const { GoogleGenAI } = await import("@google/genai");

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY
    });

    const MODEL =
      process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    console.log("AURA: Gemini initialized.");
    console.log("AURA MODEL:", MODEL);


    // AURA INSTRUCTIONS
    const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent School.

Be helpful, polite, friendly and accurate.

Understand Hindi, English and Hinglish.
Reply in the language used by the user.

If the user says "Speak in Hindi", reply in Hindi.
If the user says "Speak in English", reply in English.

For general knowledge, science, education, culture,
tourism and technology, provide useful answers.

Never invent facts or current information.

CAMBRIDGE CONVENT SCHOOL INFORMATION:

Director: Mr Rachit Agrawal
Principal: Mr Rahul Sharma
Vice Principal: Mrs Surekha Dixit
Coordinator: Mrs Kirti Raizada

Address:
Samulia, Powayan, Shahjahanpur Road,
Shahjahanpur, Uttar Pradesh 242401, India.

Phone: 9415510940

AURA was created and developed by Adarsh Verma
for Cambridge Convent School.
`;


    // HEALTH CHECK
    app.get("/api/health", (req, res) => {
      res.json({
        status: "ok",
        message: "Cambridge Convent chatbot is running!",
        model: MODEL
      });
    });


    // CHAT API
    app.post("/api/chat", async (req, res) => {
      const startTime = Date.now();

      try {
        const message = String(
          req.body?.message || ""
        ).trim();

        if (!message) {
          return res.status(400).json({
            error: "Please enter a message."
          });
        }

        console.log("--------------------------------");
        console.log("AURA QUESTION:", message);
        console.log("AURA: Sending request to Gemini...");

        const response = await ai.models.generateContent({
          model: MODEL,
          contents: message,
          config: {
            systemInstruction: SYSTEM_INSTRUCTIONS,
            temperature: 0.7
          }
        });

        console.log("AURA: Gemini response received.");

        const reply = response.text;

        if (!reply || !reply.trim()) {
          throw new Error(
            "Gemini returned an empty response."
          );
        }

        const language =
          /[\u0900-\u097F]/.test(reply)
            ? "hi-IN"
            : "en-IN";

        console.log("AURA: Sending answer to frontend.");
        console.log(
          "AURA RESPONSE TIME:",
          Date.now() - startTime,
          "ms"
        );

        return res.json({
          success: true,
          reply,
          language
        });

      } catch (error) {
        console.error("AURA CHAT ERROR:", error);
        console.error(
          "AURA ERROR MESSAGE:",
          error.message
        );

        return res.status(500).json({
          success: false,
          error: error.message || "Chat failed."
        });
      }
    });


    // UNKNOWN API ROUTES
    app.use("/api", (req, res) => {
      res.status(404).json({
        error: "API endpoint not found."
      });
    });


    // FRONTEND FALLBACK - EXPRESS 5
    app.get("/{*splat}", (req, res) => {
      res.sendFile(
        path.join(FRONTEND_PATH, "index.html"),
        (error) => {
          if (error) {
            console.error("FRONTEND ERROR:", error.message);

            if (!res.headersSent) {
              res.status(404).send(
                "Frontend build not found. Please build the frontend."
              );
            }
          }
        }
      );
    });


    // JSON ERROR HANDLER
    app.use((error, req, res, next) => {
      console.error("SERVER ERROR:", error);

      if (res.headersSent) {
        return next(error);
      }

      res.status(error.status || 500).json({
        success: false,
        error: error.message || "Internal server error."
      });
    });


    // START LISTENING
    app.listen(PORT, () => {
      console.log("--------------------------------");
      console.log("AURA GEMINI SERVER RUNNING");
      console.log("PORT:", PORT);
      console.log("MODEL:", MODEL);
      console.log("--------------------------------");
    });

  } catch (error) {
    console.error("SERVER START ERROR:", error);
    process.exit(1);
  }
}

startServer();
