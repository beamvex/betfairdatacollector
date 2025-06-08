-- Create races table
CREATE TABLE IF NOT EXISTS races (
    race_id SERIAL PRIMARY KEY,
    venue VARCHAR(100) NOT NULL,
    race_date DATE NOT NULL,
    race_time TIME NOT NULL,
    race_day VARCHAR(10) NOT NULL,
    race_name VARCHAR(200) NOT NULL,
    race_type VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(venue, race_day, race_name)
);

-- Create race_data table
CREATE TABLE IF NOT EXISTS race_data (
    data_id SERIAL PRIMARY KEY,
    race_id INTEGER REFERENCES races(race_id),
    raw_data TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create index for faster lookups
CREATE INDEX idx_race_data_race_id ON race_data(race_id);
CREATE INDEX idx_races_date ON races(race_date);

-- Create trigger to update the updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers to both tables
CREATE TRIGGER update_races_modtime
    BEFORE UPDATE ON races
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_race_data_modtime
    BEFORE UPDATE ON race_data
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
