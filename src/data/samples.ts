export interface SampleActivity {
  title: string;
  date: string;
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
        { "title": "Shibuya Crossing", "date": "2026-10-01", "category": "Sightseeing", "cost": 0, "notes": "The world's busiest intersection." },
        { "title": "teamLab Borderless", "date": "2026-10-02", "category": "Sightseeing", "cost": 30, "notes": "Immersive digital art museum." },
        { "title": "Tsukiji Outer Market", "date": "2026-10-03", "category": "Food", "cost": 50, "notes": "Fresh sushi breakfast." },
        { "title": "Akihabara Electric Town", "date": "2026-10-04", "category": "Shopping", "cost": 100, "notes": "Anime and electronics." }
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
        { "title": "Blue Lagoon", "date": "2026-06-16", "category": "Sightseeing", "cost": 80, "notes": "Geothermal spa." },
        { "title": "Golden Circle Tour", "date": "2026-06-18", "category": "Sightseeing", "cost": 120, "notes": "Gulfoss and Geysir." },
        { "title": "Skógafoss Waterfall", "date": "2026-06-20", "category": "Sightseeing", "cost": 0, "notes": "Massive waterfall." },
        { "title": "Sólheimajökull Glacier Hike", "date": "2026-06-22", "category": "Other", "cost": 150, "notes": "Guided crampon hike." }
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
        { "title": "Bangkok Street Food Tour", "date": "2026-01-12", "category": "Food", "cost": 15, "notes": "Yaowarat Road." },
        { "title": "Luang Prabang Alms Giving", "date": "2026-01-16", "category": "Other", "cost": 0, "notes": "Early morning tradition." },
        { "title": "Ha Long Bay Overnight", "date": "2026-01-20", "category": "Other", "cost": 70, "notes": "Cruising limestone karsts." },
        { "title": "Hoi An Tailoring", "date": "2026-01-25", "category": "Shopping", "cost": 50, "notes": "Custom made suit." }
      ],
      "documents": []
    }
  }
];
