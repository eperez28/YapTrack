import type { Express, Request, Response } from "express";
import { createServer, type Server } from "node:http";
import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

const WORKOUT_PARSE_PROMPT = `You are a fitness tracking assistant. Parse the following voice transcript into structured workout data.

For each exercise mentioned, extract:
- name: The exercise name (e.g., "Bench Press", "Squats", "Running")
- type: Either "strength" for weight exercises or "cardio" for running/cycling/etc
- For strength exercises: sets, reps, weight (in lbs unless specified otherwise)
- For cardio exercises: distance (in miles unless specified), duration (in minutes)

Return a JSON object with this exact structure:
{
  "exercises": [
    {
      "name": "Exercise Name",
      "type": "strength" or "cardio",
      "sets": number or null,
      "reps": number or null,
      "weight": number or null,
      "weightUnit": "lbs" or "kg",
      "distance": number or null,
      "distanceUnit": "mi" or "km",
      "duration": number or null,
      "durationUnit": "min" or "sec"
    }
  ],
  "notes": "any additional notes or context"
}

Only include fields that are mentioned. Use null for missing numeric values.
If the transcript is unclear or contains no workout information, return an empty exercises array.

Transcript: `;

export async function registerRoutes(app: Express): Promise<Server> {
  app.post("/api/parse-workout", async (req: Request, res: Response) => {
    try {
      const { transcript } = req.body;

      if (!transcript || typeof transcript !== "string") {
        return res.status(400).json({ error: "Transcript is required" });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: WORKOUT_PARSE_PROMPT + transcript,
        config: {
          responseMimeType: "application/json",
        },
      });

      const text = response.text || "";
      
      try {
        const parsed = JSON.parse(text);
        res.json(parsed);
      } catch (parseError) {
        console.error("Failed to parse Gemini response:", text);
        res.json({ exercises: [], notes: "Could not parse workout from transcript" });
      }
    } catch (error) {
      console.error("Error parsing workout:", error);
      res.status(500).json({ error: "Failed to parse workout" });
    }
  });

  app.post("/api/transcribe-audio", async (req: Request, res: Response) => {
    try {
      const { audioBase64, mimeType } = req.body;

      if (!audioBase64) {
        return res.status(400).json({ error: "Audio data is required" });
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || "audio/wav",
                  data: audioBase64,
                },
              },
              {
                text: "Transcribe this audio recording of someone describing their workout. Return only the transcription text, no additional commentary.",
              },
            ],
          },
        ],
      });

      const transcript = response.text || "";
      res.json({ transcript: transcript.trim() });
    } catch (error) {
      console.error("Error transcribing audio:", error);
      res.status(500).json({ error: "Failed to transcribe audio" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
