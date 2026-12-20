export interface SampleActivity {
  title: string;
  date: string;
  category: string;
  cost: number;
  notes: string;
  location?: string;
  lat?: number;
  lng?: number;
  time?: string;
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
        { "title": "Shibuya Crossing", "date": "2026-10-01", "category": "Sightseeing", "cost": 0, "notes": "The world's busiest intersection.", "location": "Shibuya, Tokyo", "lat": 35.6595, "lng": 139.7004, "time": "18:00" },
        { "title": "teamLab Borderless", "date": "2026-10-02", "category": "Sightseeing", "cost": 30, "notes": "Immersive digital art museum.", "location": "Azabudai Hills, Tokyo", "lat": 35.6606, "lng": 139.7408, "time": "11:00" },
        { "title": "Tsukiji Outer Market", "date": "2026-10-03", "category": "Food", "cost": 50, "notes": "Fresh sushi breakfast.", "location": "Chuo City, Tokyo", "lat": 35.6655, "lng": 139.7707, "time": "08:30" },
        { "title": "Akihabara Electric Town", "date": "2026-10-04", "category": "Shopping", "cost": 100, "notes": "Anime and electronics.", "location": "Chiyoda City, Tokyo", "lat": 35.6984, "lng": 139.7731, "time": "14:00" }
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
        { "title": "Blue Lagoon", "date": "2026-06-16", "category": "Sightseeing", "cost": 80, "notes": "Geothermal spa.", "location": "Grindavik", "lat": 63.8804, "lng": -22.4495, "time": "10:00" },
        { "title": "Golden Circle Tour", "date": "2026-06-18", "category": "Sightseeing", "cost": 120, "notes": "Gulfoss and Geysir.", "location": "Gullfoss & Geysir", "lat": 64.3271, "lng": -20.1199, "time": "09:00" },
        { "title": "Skógafoss Waterfall", "date": "2026-06-20", "category": "Sightseeing", "cost": 0, "notes": "Massive waterfall.", "location": "Skógar", "lat": 63.5321, "lng": -19.5114, "time": "11:00" },
        { "title": "Sólheimajökull Glacier Hike", "date": "2026-06-22", "category": "Other", "cost": 150, "notes": "Guided crampon hike.", "location": "Sólheimajökull", "lat": 63.5305, "lng": -19.3702, "time": "13:00" }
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
        { "title": "Bangkok Street Food Tour", "date": "2026-01-12", "category": "Food", "cost": 15, "notes": "Yaowarat Road.", "location": "Yaowarat Rd, Bangkok", "lat": 13.7411, "lng": 100.5085, "time": "19:00" },
        { "title": "Luang Prabang Alms Giving", "date": "2026-01-16", "category": "Other", "cost": 0, "notes": "Early morning tradition.", "location": "Sakkaline Rd, Luang Prabang", "lat": 19.8913, "lng": 102.1386, "time": "06:00" },
        { "title": "Ha Long Bay Overnight", "date": "2026-01-20", "category": "Other", "cost": 70, "notes": "Cruising limestone karsts.", "location": "Ha Long Bay, Vietnam", "lat": 20.9101, "lng": 107.1839, "time": "12:00" },
        { "title": "Hoi An Tailoring", "date": "2026-01-25", "category": "Shopping", "cost": 50, "notes": "Custom made suit.", "location": "Ancient Town, Hoi An", "lat": 15.8774, "lng": 108.3276, "time": "10:00" }
      ],
      "documents": []
    }
  }
];
