import { db } from '../db';
import type { Activity } from '../db';

export interface AIPlanningPrompt {
  destination: string;
  duration: number;
  vibe: string;
  mustSee: string[];
  existingActivities?: Activity[];
}

export interface AIPlanningResponse {
  activities: (Omit<Activity, 'id' | 'tripId' | 'status' | 'source'>)[];
  reasoning: string;
}

/**
 * AI Bridge for Trip Planner
 * Handles communication with the LLM for itinerary generation.
 */
export async function generateItineraryAI(prompt: AIPlanningPrompt): Promise<AIPlanningResponse> {
  // In a production environment, this would call a Vercel Edge Function or Cloudflare Worker
  // to hide the API key and handle prompt templating.
  
  const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
  
  if (!API_KEY) {
    throw new Error('AI API Key not configured. Please add VITE_GEMINI_API_KEY to your environment.');
  }

  const systemInstruction = `
    You are a professional travel architect. Your goal is to generate a detailed, high-quality itinerary in JSON format.
    
    JSON Schema:
    {
      "activities": [
        {
          "title": "Activity Name",
          "date": "YYYY-MM-DD",
          "time": "HH:mm",
          "location": "Specific Place Name",
          "notes": "Why this is great and tips for visiting",
          "cost": 50,
          "duration": 120,
          "category": "Sightseeing | Food | Transport | Shopping | Accommodation | Other"
        }
      ],
      "reasoning": "Explain why you chose these activities based on the user's vibe and destination."
    }

    Constraints:
    1. Ensure activities are logically sequenced by time and location.
    2. Suggest a mix of 'must-see' and 'hidden gems'.
    3. The cost should be a realistic estimate in the local currency.
    4. Use the provided 'mustSee' list as core anchors for the trip.
  `;

  const userPrompt = `
    Destination: ${prompt.destination}
    Duration: ${prompt.duration} days
    Vibe: ${prompt.vibe}
    Must-see spots: ${prompt.mustSee.join(', ')}
    ${prompt.existingActivities ? `Existing activities to consider: ${JSON.stringify(prompt.existingActivities)}` : ''}
  `;

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{ text: `${systemInstruction}\n\nUser Request:\n${userPrompt}` }]
        }],
        generationConfig: {
          responseMimeType: 'application/json',
        }
      })
    });

    if (!response.ok) {
      const err = await response.text();
      throw new Error(`AI API Error: ${err}`);
    }

    const result = await response.json();
    const text = result.candidates[0].content.parts[0].text;
    return JSON.parse(text) as AIPlanningResponse;
  } catch (error) {
    console.error('AI Bridge Error:', error);
    throw error;
  }
}

/**
 * Imports AI suggestions into the local database as 'suggested' status.
 */
export async function importAISuggestions(tripId: number, aiResponse: AIPlanningResponse) {
  const activitiesWithMeta = aiResponse.activities.map(act => ({
    ...act,
    tripId,
    status: 'suggested' as const,
    source: 'ai' as const,
    aiMetadata: {
      reasoning: aiResponse.reasoning,
      generatedAt: new Date().toISOString()
    }
  }));

  await db.activities.bulkAdd(activitiesWithMeta);
  return activitiesWithMeta;
}
