import express, { Request, Response, RequestHandler } from "express";
import { ProcessedRaceLink } from "./types";
import { RunContext } from "./interfaces";
import { getRaceData, getRacesByDay, getRaceDataByRaceId } from "./db/database";
import logger from "./logger";

const app = express();
const port = 3000;

let currentState: RunContext | null = null;

app.use(express.json());

interface SanitizedPage {
  id: string;
  raceTime: Date;
  lastSaveTime: number;
  pageValid: boolean;
}

interface SanitizedState {
  browserConnected: boolean;
  contextValid: boolean;
  mainPageValid: boolean;
  openPages: SanitizedPage[];
  upcomingRaces: ProcessedRaceLink[];
}

// Endpoint to get current state
export const getState: RequestHandler = (_req, res) => {
  if (!currentState) {
    res.status(404).json({ error: "State not initialized" });
    return;
  }

  // Create a sanitized version of the state that's safe to serialize
  const sanitizedState: SanitizedState = {
    browserConnected: currentState.browser?.isConnected() ?? false,
    contextValid: currentState.context !== null,
    mainPageValid:
      currentState.mainPage !== null && !currentState.mainPage.isClosed(),
    openPages: Object.entries(currentState.openPages).map(([key, value]) => ({
      id: key,
      raceTime: value.raceTime,
      lastSaveTime: value.lastSaveTime,
      pageValid: !value.page.isClosed(),
    })),
    upcomingRaces: currentState.upcomingRaces,
  };

  res.json(sanitizedState);
};

app.get("/state", getState);

// Endpoint to get race data by ID
export const getRaceDataHandler: RequestHandler = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid ID format" });
      return;
    }

    const data = await getRaceData(id);
    if (!data) {
      res.status(404).json({ error: "Race data not found" });
      return;
    }

    // Check if client wants HTML (either through Accept header or format query param)
    const wantsHtml = req.query.format === "html" || req.accepts("html");

    if (wantsHtml) {
      res.type("html");
      res.send(data.html);
    } else {
      res.json(data);
    }
  } catch (error) {
    logger.error({ err: error }, "Error fetching race data:");
    res.status(500).json({ error: "Internal server error" });
  }
};

app.get("/race-data/:id", getRaceDataHandler);

// Endpoint to get races by race day
export const getRacesByDayHandler: RequestHandler = async (req, res) => {
  try {
    const raceDay = req.params.date;
    if (!raceDay || !/^\d{4}-\d{2}-\d{2}$/.test(raceDay)) {
      res.status(400).json({
        error: "Invalid date format. Use YYYY-MM-DD format.",
      });
      return;
    }

    const races = await getRacesByDay(raceDay);

    // Check if client wants HTML
    const wantsHtml = req.query.format === "html" || req.accepts("html");

    if (wantsHtml) {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Races for ${raceDay}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            tr:hover { background-color: #f5f5f5; }
            .race-link { color: #0066cc; text-decoration: none; }
            .race-link:hover { text-decoration: underline; }
          </style>
        </head>
        <body>
          <h1>Races for ${raceDay}</h1>
          <table>
            <tr>
              <th>Time</th>
              <th>Venue</th>
              <th>Race Name</th>
              <th>Type</th>
              <th>Actions</th>
            </tr>
            ${races
              .map(
                (race) => `
              <tr>
                <td>${race.race_time}</td>
                <td>${race.venue}</td>
                <td>${race.race_name}</td>
                <td>${race.race_type}</td>
                <td>
                  <a class="race-link" href="/race/${race.race_id}/data?format=html" target="_blank">View Race Data</a>
                </td>
              </tr>
            `,
              )
              .join("")}
          </table>
        </body>
        </html>
      `;
      res.type("html").send(htmlContent);
    } else {
      res.json({
        date: raceDay,
        races: races,
      });
    }
  } catch (error) {
    logger.error({ err: error }, "Error fetching races:");
    res.status(500).json({ error: "Internal server error" });
  }
};

app.get("/races/:date", getRacesByDayHandler);

// Endpoint to list race data entries by race ID
export const getRaceDataListHandler: RequestHandler = async (req, res) => {
  try {
    const raceId = parseInt(req.params.raceId);
    if (isNaN(raceId)) {
      res.status(400).json({ error: "Invalid race ID format" });
      return;
    }

    const dataEntries = await getRaceDataByRaceId(raceId);

    // Check if client wants HTML
    const wantsHtml = req.query.format === "html" || req.accepts("html");

    if (wantsHtml) {
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Race Data Entries for Race ${raceId}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            table { border-collapse: collapse; width: 100%; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f2f2f2; }
            tr:nth-child(even) { background-color: #f9f9f9; }
            tr:hover { background-color: #f5f5f5; }
            .data-link { color: #0066cc; text-decoration: none; }
            .data-link:hover { text-decoration: underline; }
          </style>
        </head>
        <body>
          <h1>Race Data Entries for Race ${raceId}</h1>
          <p>Total entries: ${dataEntries.length}</p>
          <table>
            <tr>
              <th>Data ID</th>
              <th>Timestamp</th>
              <th>Actions</th>
            </tr>
            ${dataEntries
              .map(
                (entry) => `
              <tr>
                <td>${entry.data_id}</td>
                <td>${new Date(entry.timestamp).toLocaleString()}</td>
                <td>
                  <a class="data-link" href="/race-data/${entry.data_id}?format=html" target="_blank">View Data</a>
                </td>
              </tr>
            `,
              )
              .join("")}
          </table>
        </body>
        </html>
      `;
      res.type("html").send(htmlContent);
    } else {
      res.json({
        race_id: raceId,
        entries: dataEntries,
      });
    }
  } catch (error) {
    logger.error({ err: error }, "Error fetching race data entries:");
    res.status(500).json({ error: "Internal server error" });
  }
};

app.get("/race/:raceId/data", getRaceDataListHandler);

// Function to update the current state
export function updateApiState(state: RunContext) {
  currentState = state;
}

// Function to start the API server
export function startApiServer() {
  return new Promise<void>((resolve) => {
    app.listen(port, () => {
      logger.info(`API server listening at http://localhost:${port}`);
      resolve();
    });
  });
}
