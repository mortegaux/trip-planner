import { db } from '../db';
import type { Activity } from '../db';
import { getServerUrl } from './cloudConfig';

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
 * Turn a failed AI response into one friendly sentence. The server reports
 * `{ error: string }` for every failure mode (401, 400, 503, provider errors).
 */
async function friendlyAIError(response: Response): Promise<string> {
  let serverMessage = '';
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === 'string') serverMessage = body.error;
  } catch {
    // Non-JSON body (proxy error page, empty response).
  }

  if (response.status === 401) {
    return 'Your session expired. Sign in again to use AI features.';
  }
  if (response.status === 429) {
    return 'The AI service is busy right now. Please try again in a moment.';
  }
  if (serverMessage.includes('not configured')) {
    return 'AI features are not configured on this server yet.';
  }
  if (response.status >= 500) {
    return 'The AI service ran into a problem. Please try again.';
  }
  return serverMessage || `AI request failed (${response.status}).`;
}

/**
 * AI Bridge for Trip Planner
 * Handles communication with the self-hosted AI Proxy.
 */
export async function generateItineraryAI(prompt: AIPlanningPrompt): Promise<AIPlanningResponse> {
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
    // The AI proxy lives on the configured sync server; identity rides on the
    // session cookie. Without a configured server, fall back to same-origin.
    const serverUrl = getServerUrl();
    const endpoint = serverUrl ? `${serverUrl}/api/generate` : '/api/generate';
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        prompt: userPrompt,
        systemInstruction: systemInstruction
      })
    });

    if (!response.ok) {
      throw new Error(await friendlyAIError(response));
    }

    const result = await response.json();
    
    // The proxy returns normalized AI SDK output: { text, model }
    const text = result.text;
    return JSON.parse(text) as AIPlanningResponse;
  } catch (error) {
    console.error('AI Bridge Error:', error);
    throw error;
  }
}

/**
 * Imports AI suggestions into the local database as 'suggested' status.
 */
export async function importAISuggestions(tripId: string, aiResponse: AIPlanningResponse) {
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
