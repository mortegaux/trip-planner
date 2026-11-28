export interface SampleActivity {
  name: string;
  category: string;
  cost: number;
  notes: string;
}

export interface SampleTripExportData {
  version: number;
  trip: {
    name: string;
    startDate: string;
    endDate: string;
    destination: string;
    budget: number;
  };
  activities: SampleActivity[];
  documents: unknown[];
}

export interface SampleTrip {
  id: string;
  title: string;
  description: string;
  emoji: string;
  data: SampleTripExportData;
}

export const SAMPLE_TRIPS: SampleTrip[] = [
  {
    id: 'tokyo-neon',
    title: 'Tokyo Neon Lights',
    description: 'High activity density, budget tracking, and urban exploration.',
    emoji: '🗼',
    data: {
      "version": 1,
      "trip": {
        "name": "Tokyo Neon Lights",
        "startDate": "2026-10-01",
        "endDate": "2026-10-07",
        "destination": "Tokyo, Japan",
        "budget": 1500
      },
      "activities": [
        { "name": "Shibuya Crossing", "category": "Sightseeing", "cost": 0, "notes": "The world's busiest intersection." },
        { "name": "teamLab Borderless", "category": "Art", "cost": 30, "notes": "Immersive digital art museum." },
        { "name": "Tsukiji Outer Market", "category": "Food", "cost": 50, "notes": "Fresh sushi breakfast." },
        { "name": "Akihabara Electric Town", "category": "Shopping", "cost": 100, "notes": "Anime and electronics." }
      ],
      "documents": []
    }
  },
  {
    id: 'iceland-ring',
    title: 'Icelandic Ring Road',
    description: 'Geographically spread locations and high-cost adventure activities.',
    emoji: '🌋',
    data: {
      "version": 1,
      "trip": {
        "name": "Icelandic Ring Road",
        "startDate": "2026-06-15",
        "endDate": "2026-06-25",
        "destination": "Iceland",
        "budget": 3000
      },
      "activities": [
        { "name": "Blue Lagoon", "category": "Relaxation", "cost": 80, "notes": "Geothermal spa." },
        { "name": "Golden Circle Tour", "category": "Sightseeing", "cost": 120, "notes": "Gulfoss and Geysir." },
        { "name": "Skógafoss Waterfall", "category": "Nature", "cost": 0, "notes": "Massive waterfall." },
        { "name": "Sólheimajökull Glacier Hike", "category": "Adventure", "cost": 150, "notes": "Guided crampon hike." }
      ],
      "documents": []
    }
  },
  {
    id: 'se-asia',
    title: 'SE Asia Drift',
    description: 'Long duration, low budget, and multi-country transit.',
    emoji: '🍜',
    data: {
      "version": 1,
      "trip": {
        "name": "SE Asia Drift",
        "startDate": "2026-01-10",
        "endDate": "2026-02-10",
        "destination": "Thailand, Laos, Vietnam",
        "budget": 1000
      },
      "activities": [
        { "name": "Bangkok Street Food Tour", "category": "Food", "cost": 15, "notes": "Yaowarat Road." },
        { "name": "Luang Prabang Alms Giving", "category": "Culture", "cost": 0, "notes": "Early morning tradition." },
        { "name": "Ha Long Bay Overnight", "category": "Adventure", "cost": 70, "notes": "Cruising limestone karsts." },
        { "name": "Hoi An Tailoring", "category": "Shopping", "cost": 50, "notes": "Custom made suit." }
      ],
      "documents": []
    }
  }
];
