import { Pool } from "pg";
import { config } from "dotenv";

config({ path: ".env", override: true }); // Load environment variables

const dbconfig = {
  user: process.env.POSTGRES_USER,
  host: process.env.POSTGRES_HOST,
  database: process.env.POSTGRES_DB,
  password: process.env.POSTGRES_PASSWORD,
  port: parseInt(process.env.POSTGRES_PORT || "5432"),
};

console.log(dbconfig);

// Create a connection pool
const pool = new Pool(dbconfig);

export interface Race {
  venue: string;
  race_date: Date;
  race_time: string;
  race_name: string;
  race_type: string;
}

export async function saveProcessedRaceLinks(links: any[]): Promise<void> {
  console.log(dbconfig);

  // Insert or update races
  for (const link of links) {
    const race: Race = {
      venue: "betfair",
      race_date: new Date(link.timestamp),
      race_time: new Date(link.timestamp).toTimeString().split(" ")[0],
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
        INSERT INTO races (venue, race_date, race_time, race_name, race_type)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (venue, race_date, race_time)
        DO UPDATE SET
          race_name = EXCLUDED.race_name,
          race_type = EXCLUDED.race_type
        RETURNING race_id
    `;
  const values = [
    race.venue,
    race.race_date,
    race.race_time,
    race.race_name,
    race.race_type,
  ];

  const result = await pool.query(query, values);
  return result.rows[0].race_id;
}

export async function insertRaceData(raceData: RaceData): Promise<void> {
  const query = `
        INSERT INTO race_data (race_id, raw_data)
        VALUES ($1, $2)
    `;
  const values = [raceData.race_id, raceData.raw_data];
  await pool.query(query, values);
}

// Function to check if a race already exists
export async function findRace(
  venue: string,
  race_date: Date,
  race_time: string,
): Promise<number | null> {
  const query = `
        SELECT race_id FROM races 
        WHERE venue = $1 AND race_date = $2 AND race_time = $3
    `;
  const values = [venue, race_date, race_time];
  const result = await pool.query(query, values);
  return result.rows.length > 0 ? result.rows[0].race_id : null;
}

// Clean up pool on application shutdown
process.on("SIGTERM", () => {
  pool.end();
});

process.on("SIGINT", () => {
  pool.end();
});
