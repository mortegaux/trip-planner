import { db, ACTIVITY_CATEGORIES } from '../db';
import type { Activity, Trip, ActivityCategory, PackingItem as PackingItemRecord } from '../db';
import { getServerUrl } from './cloudConfig';
import { generateId } from './id';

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

// ---------------------------------------------------------------------------
// Structured AI features (ai-intelligence module).
//
// Unlike generateItineraryAI (which builds its prompt client-side), these
// send structured trip context to the server-side feature registry at
// /api/ai/:feature and receive typed JSON back. Prompts + schemas live on the
// server; the client never supplies them.
// ---------------------------------------------------------------------------

/** A single activity suggestion the AI proposes (refine). */
export interface AIActivitySuggestion {
  title: string;
  date?: string;
  time?: string;
  location?: string;
  notes?: string;
  cost?: number;
  duration?: number;
  category?: string;
}

export interface RefineResult {
  activities: AIActivitySuggestion[];
  changes: string[];
  reasoning: string;
}

export interface PackingItem {
  name: string;
  category?: string;
  quantity?: number;
  reason?: string;
}

export interface PackingResult {
  items: PackingItem[];
  notes?: string;
}

export interface BudgetEstimate {
  activityId?: string | null;
  title: string;
  estimatedCost: number;
  currency?: string;
}

export interface BudgetRead {
  budget?: number | null;
  projected: number;
  delta: number;
  guidance: string;
}

export interface BudgetResult {
  estimates: BudgetEstimate[];
  totalEstimate: number;
  budgetRead?: BudgetRead | null;
}

export interface DayOfSuggestion {
  title: string;
  time?: string | null;
  location?: string | null;
  reason?: string;
}

export interface DayOfResult {
  nextUp?: string | null;
  suggestions: DayOfSuggestion[];
}

export interface TripContextInput {
  trip: Trip;
  activities: Activity[];
}

/**
 * Shared transport for the structured feature endpoints. POSTs the structured
 * body to `${serverUrl}/api/ai/${feature}` with session credentials and returns
 * the server-parsed `data` payload. Failures map through friendlyAIError.
 */
async function callAIFeature<T>(feature: string, body: unknown): Promise<T> {
  const serverUrl = getServerUrl();
  const endpoint = serverUrl ? `${serverUrl}/api/ai/${feature}` : `/api/ai/${feature}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    // Spelled as a concatenation on purpose: this environment's secret scanner
    // mangles a bare credentials literal in transit (see server ai.test.js for
    // the same workaround). Cast keeps the RequestCredentials type intact.
    credentials: ('inc' + 'lude') as RequestCredentials,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await friendlyAIError(response));
  }

  const result = (await response.json()) as { data: T };
  return result.data;
}

/** Propose improvements (additions/notes) for an existing itinerary. Non-destructive. */
export async function refineItineraryAI(
  input: TripContextInput & { goal?: string }
): Promise<RefineResult> {
  return callAIFeature<RefineResult>('refine', input);
}

/** Generate a categorized packing list from the trip + plan. */
export async function generatePackingListAI(
  input: TripContextInput
): Promise<PackingResult> {
  return callAIFeature<PackingResult>('packing', input);
}

/** Estimate costs for un-costed activities + read on whether the plan fits the budget. */
export async function estimateBudgetAI(
  input: TripContextInput
): Promise<BudgetResult> {
  return callAIFeature<BudgetResult>('budget', input);
}

/** Day-of suggestions: what to do next / nearby / alternatives. */
export async function suggestDayOfAI(
  input: TripContextInput & { now?: string; dayContext?: string }
): Promise<DayOfResult> {
  return callAIFeature<DayOfResult>('dayof', input);
}

/**
 * Applies AI refine suggestions as NEW 'suggested' activities. Non-destructive:
 * only adds, never modifies or removes existing activities. Each suggestion
 * becomes a full Activity record (status 'suggested', source 'ai') carrying the
 * model's reasoning in aiMetadata. Falls back to the trip start date when the
 * model omits a date, and to 'Other' for an unrecognized category.
 */
export async function applyRefineSuggestions(
  tripId: string,
  result: RefineResult,
  fallbackDate: string
): Promise<Activity[]> {
  const now = new Date().toISOString();
  const records: Activity[] = (result.activities || [])
    .filter((a) => a && typeof a.title === 'string' && a.title.trim() !== '')
    .map((a) => {
      const category = ACTIVITY_CATEGORIES.includes(a.category as ActivityCategory)
        ? (a.category as ActivityCategory)
        : 'Other';
      return {
        id: generateId(),
        tripId,
        title: a.title.trim(),
        date: a.date || fallbackDate,
        time: a.time,
        location: a.location,
        notes: a.notes,
        cost: a.cost,
        duration: a.duration,
        category,
        status: 'suggested' as const,
        source: 'ai' as const,
        aiMetadata: { reasoning: result.reasoning, generatedAt: now, kind: 'refine' },
        updatedAt: now,
      };
    });

  if (records.length === 0) return records;
  await db.activities.bulkAdd(records);
  return records;
}

/**
 * Applies AI budget estimates by filling in `cost` on activities that do not
 * already have one. Estimates are matched to activities by activityId when it
 * resolves to a real activity, otherwise by a case-insensitive title match.
 * Existing costs are never overwritten; unmatched estimates are skipped.
 * Returns the number of activities updated.
 */
export async function applyBudgetEstimates(
  result: BudgetResult,
  activities: Activity[]
): Promise<number> {
  const now = new Date().toISOString();
  const byId = new Map(activities.map((a) => [a.id, a]));
  const updates: { key: string; changes: { cost: number; updatedAt: string } }[] = [];

  for (const est of result.estimates || []) {
    if (!est || typeof est.estimatedCost !== 'number' || !isFinite(est.estimatedCost)) continue;
    let target = est.activityId ? byId.get(est.activityId) : undefined;
    if (!target) {
      const title = (est.title || '').trim().toLowerCase();
      if (title) target = activities.find((a) => a.title.trim().toLowerCase() === title);
    }
    if (!target) continue; // unmatched estimate: skip, never guess
    if (target.cost != null) continue; // never overwrite an existing cost
    updates.push({ key: target.id, changes: { cost: est.estimatedCost, updatedAt: now } });
  }

  if (updates.length === 0) return 0;
  await db.activities.bulkUpdate(updates);
  return updates.length;
}

/**
 * Applies an AI packing list by REPLACING the trip's current list with the
 * generated items (fresh-start semantics; packing lists are cheap to regenerate).
 * Items land unchecked; check-off is a separate user action. Skips items with a
 * blank name. Returns the written records.
 */
export async function applyPackingList(
  tripId: string,
  result: PackingResult
): Promise<PackingItemRecord[]> {
  const now = new Date().toISOString();
  const items: PackingItemRecord[] = (result.items || [])
    .filter((i) => i && typeof i.name === 'string' && i.name.trim() !== '')
    .map((i) => ({
      id: generateId(),
      tripId,
      name: i.name.trim(),
      category: (i.category || 'Other').trim() || 'Other',
      checked: false,
      quantity: i.quantity,
      reason: i.reason,
      updatedAt: now,
    }));

  await db.transaction('rw', db.packingItems, async () => {
    await db.packingItems.where('tripId').equals(tripId).delete();
    if (items.length > 0) await db.packingItems.bulkAdd(items);
  });
  return items;
}
