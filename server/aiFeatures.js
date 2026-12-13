/**
 * Server-side AI feature registry (ai-intelligence module).
 *
 * Each capability (refine / packing / budget / dayof) owns its system
 * instruction, output schema, input validation, and prompt builder HERE on the
 * server - the client sends structured trip context and never sees a prompt or
 * the Gemini key. The route in ai.js dispatches to these, calls the Vercel AI
 * SDK via the shared generate(), parses the JSON, and returns `{ data, model }`.
 *
 * Prompts are written conservatively: they demand a single JSON object, forbid
 * destructive behavior, and constrain output shape so the client can trust it.
 */
'use strict';

const ACTIVITY_CATEGORIES = [
  'Food',
  'Transport',
  'Sightseeing',
  'Shopping',
  'Accommodation',
  'Other',
];

/** Strip markdown code fences and parse. Throws on garbage. */
function parseAIJSON(text) {
  let raw = String(text == null ? '' : text).trim();
  // Tolerate ```json ... ``` or ``` ... ``` wrappers the model sometimes adds.
  const fence = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) raw = fence[1].trim();
  // Tolerate a leading prose sentence before the first brace.
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    raw = raw.slice(firstBrace, lastBrace + 1);
  }
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('AI output was not a JSON object');
  }
  return parsed;
}

/** Lean trip fields for prompts (no ids, no updatedAt, no PII). */
function compactTrip(trip) {
  const out = {};
  if (trip.name) out.name = trip.name;
  if (trip.destination) out.destination = trip.destination;
  if (trip.startDate) out.startDate = trip.startDate;
  if (trip.endDate) out.endDate = trip.endDate;
  if (typeof trip.budget === 'number') out.budget = trip.budget;
  if (trip.currency) out.currency = trip.currency;
  return out;
}

/** Lean activity fields for prompts (no notes/coords/internal status). */
function compactActivity(a) {
  const out = {};
  // id is included so the budget feature can reference activities reliably
  // (its prompt copies activityId back). It is a random UUID, not PII.
  if (a.id) out.id = a.id;
  if (a.title) out.title = a.title;
  if (a.date) out.date = a.date;
  if (a.time) out.time = a.time;
  if (a.location) out.location = a.location;
  if (a.category) out.category = a.category;
  if (typeof a.cost === 'number') out.cost = a.cost;
  if (typeof a.duration === 'number') out.duration = a.duration;
  return out;
}

function serializeContext(input) {
  const trip = compactTrip(input.trip || {});
  const activities = Array.isArray(input.activities)
    ? input.activities.map(compactActivity)
    : [];
  return `Trip: ${JSON.stringify(trip)}\nActivities: ${JSON.stringify(activities)}`;
}

/** Shared input guard: a trip object is required; activities must be an array. */
function baseValidate(input) {
  if (!input || typeof input !== 'object') return 'Missing request body.';
  if (!input.trip || typeof input.trip !== 'object') return 'Missing trip.';
  if (input.activities !== undefined && !Array.isArray(input.activities)) {
    return 'activities must be an array.';
  }
  return null;
}

const FEATURES = {
  refine: {
    systemInstruction: `You are a professional travel architect reviewing an existing itinerary. Improve it: fix pacing, fill gaps, suggest better-sequenced additions, and add practical tips.

Respond with ONLY a single JSON object, no prose, matching this schema:
{
  "activities": [
    {
      "title": "Activity Name",
      "date": "YYYY-MM-DD",
      "time": "HH:mm",
      "location": "Specific Place Name",
      "notes": "Why this fits and tips for visiting",
      "cost": 50,
      "duration": 120,
      "category": "Food | Transport | Sightseeing | Shopping | Accommodation | Other"
    }
  ],
  "changes": ["Short human-readable bullet describing one improvement made"],
  "reasoning": "Explain the pacing, gaps, or sequencing reasoning behind your suggestions."
}

Hard rules:
1. NON-DESTRUCTIVE. Never remove, replace, or rewrite the user's existing activities. Only propose NEW activities to add.
2. Do not duplicate anything already in the itinerary.
3. Every proposed activity must fall within the trip's start and end dates.
4. Keep dates/time logically sequenced and geographically sensible.
5. Propose at most 8 activities; fewer is fine when the itinerary is already solid.
6. If the itinerary needs no changes, return an empty "activities" array and say so in "reasoning".`,
    validate: baseValidate,
    buildPrompt(input) {
      const goal = input.goal && String(input.goal).trim();
      return `${serializeContext(input)}${goal ? `\nRefinement goal: ${goal}` : ''}`;
    },
    validateOutput(data) {
      if (!Array.isArray(data.activities)) return 'missing activities array';
      return null;
    },
  },

  packing: {
    systemInstruction: `You are a practical travel assistant building a packing list. Based on the trip's destination, dates, duration, and planned activities, produce a categorized checklist of what to pack.

Respond with ONLY a single JSON object, no prose, matching this schema:
{
  "items": [
    {
      "name": "Item name (specific, e.g. 'quick-dry hiking socks')",
      "category": "Clothing | Toiletries | Electronics | Documents | Health | Other",
      "quantity": 2,
      "reason": "Why this is needed for this trip"
    }
  ],
  "notes": "One or two sentences of general packing advice for this trip."
}

Hard rules:
1. Between 12 and 30 items. Be specific, never generic (not just "clothes").
2. Account for the season/climate implied by the destination and dates.
3. Account for planned activities (e.g. hiking, beach, formal dinners, cold weather).
4. Include travel documents if the destination implies international travel.
5. quantity is an optional positive integer; omit it when 1.`,
    validate: baseValidate,
    buildPrompt: serializeContext,
    validateOutput(data) {
      if (!Array.isArray(data.items)) return 'missing items array';
      return null;
    },
  },

  budget: {
    systemInstruction: `You are a travel budget analyst. Given a trip and its activities, estimate realistic costs for activities that do not have a cost yet, and assess whether the overall plan fits the trip's budget.

Respond with ONLY a single JSON object, no prose, matching this schema:
{
  "estimates": [
    {
      "activityId": "the id of the activity being estimated, or null for a general item",
      "title": "Activity Name",
      "estimatedCost": 45,
      "currency": "USD"
    }
  ],
  "totalEstimate": 320,
  "budgetRead": {
    "budget": 1500,
    "projected": 1820,
    "delta": -320,
    "guidance": "Honest, actionable sentence(s) on whether the plan fits the budget and what to trim."
  }
}

Hard rules:
1. Estimate in the trip's currency when known, otherwise the most likely local currency. Use realistic current prices.
2. Only estimate activities that do not already have a cost. Do not re-estimate activities that already have one.
3. "activityId" must be copied exactly from an activity in the input, or null if you cannot match one. Never invent ids.
4. "totalEstimate" is the sum of all estimatedCost values.
5. If the trip has a budget, always include "budgetRead": projected = existing costs + totalEstimate, delta = budget - projected (negative means over budget). Give honest guidance. If there is no budget, set "budgetRead" to null.`,
    validate: baseValidate,
    buildPrompt: serializeContext,
    validateOutput(data) {
      if (!Array.isArray(data.estimates)) return 'missing estimates array';
      return null;
    },
  },

  dayof: {
    systemInstruction: `You are a local travel guide helping someone who is currently on a trip. Suggest what to do next, what is nearby, or good alternatives, based on the day's plan and current context.

Respond with ONLY a single JSON object, no prose, matching this schema:
{
  "nextUp": "A short sentence naming what is next on the plan right now, or null if nothing is scheduled.",
  "suggestions": [
    {
      "title": "Suggestion name",
      "time": "HH:mm or null",
      "location": "Where it is, or null",
      "reason": "Why this is a good idea right now"
    }
  ]
}

Hard rules:
1. Give 3 to 6 suggestions. Favor things that are realistically doable in the remaining time.
2. Consider the time of day, the trip's location, and what is already scheduled (do not suggest what is already planned).
3. Mix in a nearby option, a local food/drink option, and a flexible/rainy-day alternative where sensible.
4. Be concrete and useful, not generic. If the day is fully booked, suggest how to make the most of it.`,
    validate(input) {
      const base = baseValidate(input);
      if (base) return base;
      return null;
    },
    buildPrompt(input) {
      const now = input.now ? String(input.now) : null;
      const dayContext = input.dayContext ? String(input.dayContext) : null;
      return `${serializeContext(input)}${now ? `\nCurrent local time: ${now}` : ''}${dayContext ? `\nDay context: ${dayContext}` : ''}`;
    },
    validateOutput(data) {
      if (!Array.isArray(data.suggestions)) return 'missing suggestions array';
      return null;
    },
  },
};

/** @returns {object|null} the feature descriptor, or null if unknown. */
function getFeature(name) {
  return Object.prototype.hasOwnProperty.call(FEATURES, name) ? FEATURES[name] : null;
}

function featureNames() {
  return Object.keys(FEATURES);
}

module.exports = { FEATURES, getFeature, featureNames, parseAIJSON };