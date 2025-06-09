import { Pool } from "pg";
import { config } from "dotenv";
import { formatInTimeZone } from "date-fns-tz";
import logger from "../logger";
import { ProcessedRaceLink } from "../types";

config({ path: ".env", override: true }); // Load environment variables

const dbconfig = {
  user: process.env.POSTGRES_USER,
  host: process.env.POSTGRES_HOST,
  database: process.env.POSTGRES_DB,
  password: process.env.POSTGRES_PASSWORD,
  port: parseInt(process.env.POSTGRES_PORT || "5432"),
};

logger.info(dbconfig);

// Create a connection pool
const pool = new Pool(dbconfig);

export interface Race {
  venue: string;
  race_date: Date;
  race_day: string;
  race_time: string;
  race_name: string;
  race_type: string;
  race_id?: number;
}

export async function saveProcessedRaceLinks(links: ProcessedRaceLink[]): Promise<void> {
  logger.info(dbconfig);

  // Insert or update races
  for (const link of links) {
    const race: Race = {
      venue: "betfair",
      race_date: new Date(link.timestamp),
      race_time: new Date(link.timestamp).toTimeString().split(" ")[0],
      race_day: formatInTimeZone(link.timestamp, "Europe/London", "yyyy-MM-dd"),
      race_name: link.text,
      race_type: "greyhound",
    };
    await insertRace(race);
  }
}

export interface RaceData {
  race_id: number;
  raw_data: string;
}

export async function insertRace(race: Race): Promise<number> {
  const query = `
        INSERT INTO races (venue, race_date, race_time, race_day, race_name, race_type)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT (venue, race_day, race_name)
        DO UPDATE SET
          race_name = EXCLUDED.race_name,
          race_type = EXCLUDED.race_type
        RETURNING race_id
    `;
  const values = [
    race.venue,
    race.race_date,
    race.race_time,
    race.race_day,
    race.race_name,
    race.race_type,
  ];

  const result = await pool.query(query, values);
  return result.rows[0].race_id;
}

export async function insertRaceData(raceData: RaceData): Promise<number> {
  const query = `
        INSERT INTO race_data (race_id, raw_data)
        VALUES ($1, $2)
        RETURNING data_id
    `;
  const values = [raceData.race_id, raceData.raw_data];
  const result = await pool.query(query, values);
  return result.rows[0].data_id;
}

// Function to check if a race already exists
export async function findRace(
  venue: string,
  race_time: string,
  race_day: string,
): Promise<number | null> {
  const query = `
        SELECT race_id FROM races 
        WHERE venue = $1 AND race_time = $2 AND race_day = $3
    `;
  const values = [venue, race_time, race_day];
  const result = await pool.query(query, values);
  return result.rows.length > 0 ? result.rows[0].race_id : null;
}

export async function getRaceData(
  data_id: number,
): Promise<{ html: string; timestamp: Date } | null> {
  const query = `
        SELECT raw_data as html, created_at as timestamp 
        FROM race_data 
        WHERE data_id = $1
    `;
  const values = [data_id];
  const result = await pool.query(query, values);

  if (result.rows.length === 0) {
    return null;
  }

  return {
    html: result.rows[0].html,
    timestamp: result.rows[0].timestamp,
  };
}

export interface RaceDataSummary {
  data_id: number;
  timestamp: Date;
  race_id: number;
}

export async function getRaceDataByRaceId(race_id: number): Promise<RaceDataSummary[]> {
  const query = `
        SELECT data_id, created_at as timestamp, race_id
        FROM race_data 
        WHERE race_id = $1
        ORDER BY created_at ASC
    `;
  const values = [race_id];
  const result = await pool.query(query, values);
  return result.rows;
}

export async function getRacesByDay(raceDay: string): Promise<Race[]> {
  const query = `
        SELECT venue, race_date, race_day, race_time, race_name, race_type, race_id
        FROM races 
        WHERE race_day = $1
        ORDER BY race_time ASC
    `;
  const values = [raceDay];
  const result = await pool.query(query, values);
  return result.rows;
}

// Clean up pool on application shutdown
process.on("SIGTERM", () => {
  pool.end();
});

process.on("SIGINT", () => {
  pool.end();
});
