-- Trip Planner Vision 2.0 Database Schema

-- User accounts are handled by better-auth (created automatically)

CREATE TABLE IF NOT EXISTS trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    destination TEXT,
    budget NUMERIC,
    currency TEXT,
    home_currency TEXT,
    exchange_rate NUMERIC,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    time TEXT,
    location TEXT,
    notes TEXT,
    date DATE NOT NULL,
    cost NUMERIC,
    currency TEXT,
    lat NUMERIC,
    lng NUMERIC,
    sort_order INTEGER DEFAULT 0,
    duration INTEGER,
    category TEXT,
    status TEXT NOT NULL, -- 'suggested' | 'confirmed' | 'rejected'
    source TEXT NOT NULL,  -- 'ai' | 'user'
    ai_metadata JSONB,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_trip FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_act FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trip_id UUID NOT NULL,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    type TEXT,
    data BYTEA,
    category TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_trip_doc FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE,
    CONSTRAINT fk_user_doc FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_trips_user ON trips (user_id);
CREATE INDEX IF NOT EXISTS idx_activities_trip ON activities (trip_id);
CREATE INDEX IF NOT EXISTS idx_activities_user ON activities (user_id);
CREATE INDEX IF NOT EXISTS idx_docs_trip ON documents (trip_id);
CREATE INDEX IF NOT EXISTS idx_docs_user ON documents (user_id);
