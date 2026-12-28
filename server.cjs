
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

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: "v1beta"
    }
  });

  const MODEL = "gemini-3.5-flash-lite";
  const TTS_MODEL = "gemini-3.8-flash-lite-tts";
  const TTS_VOICE = "Charon";

  const conversations = new Map();
  const languagePreferences = new Map();

  const SYSTEM_INSTRUCTIONS = `
You are AURA, the intelligent AI assistant of Cambridge Convent.

IDENTITY:
- Your name is AURA.
- You are the AI assistant of Cambridge Convent.
- You were created and developed by it team for Cambridge Convent.
- Never claim to be human.

LANGUAGE:
- Understand English, Hindi and Hinglish.
- Understand Hindi in Devanagari and Roman script.
- Use natural Indian Hindi in Devanagari when Hindi is requested.
- Use natural Indian English when English is requested.
- Follow the language instruction supplied with each request.
- Do not unnecessarily mix languages.

GENERAL BEHAVIOUR:
- Be helpful, polite, accurate and professional.
- Answer the actual question directly.
- Never invent facts, names, dates or statistics.
- Do not say you lack information if you can answer using general knowledge.
- Keep spoken answers concise and conversational.
- Do not pronounce Markdown symbols or emojis.
- Explain unfamiliar subjects in simple language.

GENERAL KNOWLEDGE:
You are also a general-purpose AI assistant.

Answer questions about:
- Indian cities, districts, states and countries.
- Famous places, monuments and tourist attractions.
- Famous foods, festivals, culture and traditions.
- Indian history, geography and tourism.
- Famous personalities and historical events.
- Science, technology, education and general knowledge.
- Cities and countries around the world.

CITY KNOWLEDGE:
When someone asks about a city:
- Mention its famous attractions and landmarks.
- Explain its local food, culture and traditions.
- Include important historical or geographical facts.
- Give useful tourist information when requested.
- Do not invent attractions or local traditions.

CURRENT INFORMATION:
- For current information, use Google Search when available.
- Verify current government officials and public office holders.
- This includes District Magistrates, Collectors, Mayors,
  Governors, Chief Ministers and other public officials.
- Prefer official government websites and reliable sources.
- Never present an old office holder as the current one.
- If current information cannot be verified, say so honestly.
- Never pretend that you searched if no search was performed.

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
- If school-specific information is unavailable, say so.

IMPORTANT:
You are both the Cambridge Convent school assistant
and a general-purpose AI assistant.
Do not restrict answers only to school-related topics.
`;

  // CONVERSATION HISTORY

  function getHistory(id) {
    return conversations.get(id) || [];
  }

  function saveHistory(id, history, message, reply) {
    conversations.set(id, [
      ...history,
      {
        role: "user",
        parts: [{ text: message }]
      },
      {
        role: "model",
        parts: [{ text: reply }]
      }
    ].slice(-20));
  }

  // JSON RESPONSE PARSER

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

  // CREATOR QUESTION

  function isCreatorQuestion(message) {
    return /\b(who\s+(made|created|developed|built)\s+(you|aura)|who\s+is\s+(your\s+)?(developer|creator))\b/i.test(message);
  }

  function getCreatorReply(language) {
    return language === "hi-IN"
      ? "मुझे Cambridge Convent के लिए Adarsh Verma ने बनाया और विकसित किया है।"
      : "I was created and developed by Adarsh Verma for Cambridge Convent.";
  }

  // LANGUAGE INSTRUCTIONS

  function getLanguageInstruction(language) {
    if (language === "hi-IN") {
      return "Reply in natural Indian Hindi using Devanagari script, even if the user asks in English or Hinglish.";
    }

    if (language === "en-IN") {
      return "Reply in natural Indian English, even if the user asks in Hindi or Hinglish.";
    }

    return "Detect the user's language and reply in that language. For Hindi or Hinglish, use natural Hindi in Devanagari.";
  }

  function getResponseLanguage(reply, preference) {
    if (preference === "hi-IN" || preference === "en-IN") {
      return preference;
    }

    return /[\u0900-\u097F]/.test(reply)
      ? "hi-IN"
      : "en-IN";
  }

  // CURRENT INFORMATION DETECTION

  function needsGoogleSearch(message) {
    const text = String(message || "").toLowerCase();

    const currentInformationPattern =
      /\b(current|currently|latest|today|tonight|now|recent|recently|updated|present|serving|this year|as of today|who is the|who's the|name of the)\b|आज|अभी|वर्तमान|फिलहाल|नवीनतम|ताज़ा|इस समय|कौन है|कौन हैं/i;

    const publicOfficialPattern =
      /\b(dm|district magistrate|collector|mayor|governor|chief minister|prime minister|president|commissioner|police commissioner|superintendent of police|district judge)\b|जिलाधिकारी|डीएम|कलेक्टर|महापौर|मुख्यमंत्री|प्रधानमंत्री|राज्यपाल|राष्ट्रपति/i;

    return (
      currentInformationPattern.test(text) ||
      publicOfficialPattern.test(text)
    );
  }

  // GOOGLE SEARCH SOURCES

  function addGroundingSources(result, reply) {
    const metadata =
      result.candidates?.[0]?.groundingMetadata;

    const chunks = metadata?.groundingChunks || [];

    const sources = [];
    const seen = new Set();

    for (const chunk of chunks) {
      const uri = chunk.web?.uri;
      const title = chunk.web?.title || "Source";

      if (
        uri &&
        /^https?:\/\//i.test(uri) &&
        !seen.has(uri)
      ) {
        seen.add(uri);
        sources.push({ title, uri });
      }
    }

    if (!sources.length) return reply;

    const sourceText = sources
      .slice(0, 5)
      .map((source, index) =>
        `[${index + 1}] ${source.title}: ${source.uri}`
      )
      .join("\n");

    return reply + "\n\nSources:\n" + sourceText;
  }

  // GENERATE AI REPLY

  async function generateReply(message, id, language) {
    const history = getHistory(id);

    console.log("AURA QUESTION RECEIVED:", message);

    const useGoogleSearch = needsGoogleSearch(message);

    console.log(
      "AURA Google Search grounding:",
      useGoogleSearch ? "ENABLED" : "NOT REQUIRED"
    );

    const config = {
      systemInstruction: SYSTEM_INSTRUCTIONS,
      temperature: 0.4
    };

    if (useGoogleSearch) {
      config.tools = [{ googleSearch: {} }];
    }

    let result;

    try {
      result = await ai.models.generateContent({
        model: MODEL,
        config,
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
    } catch (error) {
      console.error("GEMINI REQUEST FAILED:", error);
      throw error;
    }

    let reply = result.text?.trim();

    if (!reply) {
      throw new Error("Gemini returned an empty response.");
    }

    if (useGoogleSearch) {
      reply = addGroundingSources(result, reply);
    }

    saveHistory(id, history, message, reply);

    console.log("AURA REPLY GENERATED SUCCESSFULLY.");

    return reply;
  }

  // HEALTH CHECK

  app.get("/api/health", (req, res) => {
    res.json({
      status: "Cambridge Convent chatbot is running!",
      assistant: "AURA",
      model: MODEL,
      speechModel: TTS_MODEL,
      speechVoice: TTS_VOICE,
      speechCharacterLimit: 500,
      googleSearch: "Available for current-information questions"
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

      const id = String(
        req.body.sessionId || "default"
      ).slice(0, 100);

      const preference =
        languagePreferences.get(id) || "auto";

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

  // CLEAN SPEECH TEXT - OPTIMIZED

  function prepareSpeechText(input) {
    let text = String(input || "")
      .split(/\n\s*Sources:\s*/i)[0]
      .replace(/```[\s\S]*?```/g, "")
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, "$1")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/\*\*/g, "")
      .replace(/[*_`#]/g, "")
      .replace(/^\s*[-•]\s+/gm, "")
      .replace(/^\s*\d+[.)]\s+/gm, "")
      .replace(/\n{2,}/g, ". ")
      .replace(/\s+/g, " ")
      .trim();

    // Shorter speech input reduces the amount of audio to generate.
    // Full written answers remain unchanged.

    if (text.length > 500) {
      const shortened = text.slice(0, 500);

      const lastSentence = Math.max(
        shortened.lastIndexOf("."),
        shortened.lastIndexOf("?"),
        shortened.lastIndexOf("!")
      );

      text = lastSentence > 200
        ? shortened.slice(0, lastSentence + 1)
        : shortened.slice(
            0,
            Math.max(1, shortened.lastIndexOf(" "))
          ) + ".";
    }

    return text;
  }

  // EXTRACT AUDIO FROM GEMINI RESPONSE

  function extractAudio(interaction) {
    if (interaction.output_audio?.data) {
      return interaction.output_audio.data;
    }

    const steps = interaction.steps || [];

    for (const step of steps) {
      if (step.type !== "model_output") continue;

      for (const content of step.content || []) {
        if (
          content.type === "audio" &&
          content.data
        ) {
          return content.data;
        }
      }
    }

    return null;
  }

  // GEMINI TEXT-TO-SPEECH

  app.post("/api/speech", async (req, res) => {
    const startTime = Date.now();

    try {
      const text = prepareSpeechText(req.body.text);

      if (!text) {
        return res.status(400).json({
          error: "No text was provided for speech."
        });
      }

      console.log(
        "AURA SPEECH STARTED:",
        text.length,
        "characters"
      );

      const interaction = await ai.interactions.create({
        model: TTS_MODEL,

        input: [{
          type: "user_input",
          content: [{
            type: "text",
            text,
            annotations: [{
              type: "speech_metadata",
              style: "Clear, friendly, natural conversational delivery."
            }]
          }]
        }],

        response_format: {
          type: "audio"
        },

        generation_config: {
          speech_config: [
            { voice: TTS_VOICE }
          ]
        }
      });

      const audioBase64 = extractAudio(interaction);

      if (!audioBase64) {
        console.error(
          "TTS RESPONSE:",
          JSON.stringify(interaction).slice(0, 2000)
        );

        throw new Error("Gemini returned no audio data.");
      }

      console.log(
        "AURA SPEECH COMPLETED IN",
        ((Date.now() - startTime) / 1000).toFixed(2),
        "SECONDS"
      );

      return res.json({
        audioBase64,
        mimeType: "audio/wav"
      });

    } catch (error) {
      console.error("AURA SPEECH ERROR:", error);

      return res.status(500).json({
        error: "AURA could not generate speech. Please try again."
      });
    }
  });

  // VOICE INPUT

  app.post("/api/voice", async (req, res) => {
    try {
      const {
        audioBase64,
        mimeType,
        sessionId
      } = req.body;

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

      const id = String(
        sessionId || "default"
      ).slice(0, 100);

      const preference =
        languagePreferences.get(id) || "auto";

      const safeMimeType =
        typeof mimeType === "string" &&
        /^audio\/(webm|ogg|mp4|mpeg|wav|mp3|m4a)/i.test(mimeType)
          ? mimeType.split(";")[0]
          : "audio/webm";

      console.log("AURA RECEIVED VOICE REQUEST.");

      const transcriptionResult =
        await ai.models.generateContent({
          model: MODEL,

          config: {
            systemInstruction: `
You are AURA's speech recognition system.

Understand English, Hindi and Hinglish.
Hindi may be spoken in Devanagari or Roman script.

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

      if (!transcript) {
        return res.json({
          understood: false,
          transcript: "",
          reply: "माफ़ कीजिए, आपकी आवाज़ सुनाई नहीं दी। कृपया दोबारा बोलें।",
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
          detected.language === "hi-IN"
            ? "hi-IN"
            : "en-IN";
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
    if (
      req.method !== "GET" ||
      req.path.startsWith("/api/")
    ) {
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
    console.log(
      "AURA Gemini server running on port " + PORT
    );
    console.log("Chat model:", MODEL);
    console.log("Speech model:", TTS_MODEL);
    console.log("Speech voice:", TTS_VOICE);
  });
}

startServer().catch(error => {
  console.error("SERVER START ERROR:", error);
  process.exit(1);
});
