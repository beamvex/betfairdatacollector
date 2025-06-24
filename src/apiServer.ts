import express, { RequestHandler } from "express";
import { ProcessedRaceLink } from "./types";
import { RunContext } from "./interfaces";
import { getRaceData, getRacesByDay, getRaceDataByRaceId } from "./db/database";
import logger from "./logger";

import { create } from "express-handlebars";

const app = express();
const port = 3000;

const hbs = create({ extname: ".handlebars" });
app.engine("handlebars", hbs.engine);
app.set("view engine", "handlebars");
app.set("views", "./views");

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
    mainPageValid: currentState.mainPage !== null && !currentState.mainPage.isClosed(),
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
  logger.info(
    { params: req.params, query: req.query, accepts: req.accepts() },
    "Handling getRaceData request",
  );
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      logger.warn({ id: req.params.id }, "Invalid race ID format");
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
  logger.info(
    { params: req.params, query: req.query, accepts: req.accepts() },
    "Handling getRacesByDay request",
  );
  try {
    const raceDay = req.params.date;
    if (!raceDay || !/^\d{4}-\d{2}-\d{2}$/.test(raceDay)) {
      logger.warn({ date: raceDay }, "Invalid date format");
      res.status(400).json({
        error: "Invalid date format. Use YYYY-MM-DD format.",
      });
      return;
    }

    const races = await getRacesByDay(raceDay);

    // Check if client wants HTML
    const wantsHtml = req.query.format === "html" || req.accepts("html");

    if (wantsHtml) {
      logger.info(
        {
          template: "racesByDay",
          viewsPath: app.get("views"),
          date: raceDay,
          raceCount: races.length,
        },
        "Rendering HTML template",
      );
      res.render("racesByDay", {
        title: `Races for ${raceDay}`,
        date: raceDay,
        races,
      });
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
  logger.info(
    { params: req.params, query: req.query, accepts: req.accepts() },
    "Handling getRaceDataList request",
  );
  try {
    const raceId = parseInt(req.params.raceId);
    if (isNaN(raceId)) {
      logger.warn({ raceId: req.params.raceId }, "Invalid race ID format");
      res.status(400).json({ error: "Invalid race ID format" });
      return;
    }

    const dataEntries = await getRaceDataByRaceId(raceId);

    // Check if client wants HTML
    const wantsHtml = req.query.format === "html" || req.accepts("html");

    if (wantsHtml) {
      logger.info(
        {
          template: "raceDataEntries",
          viewsPath: app.get("views"),
          raceId,
          entryCount: dataEntries.length,
        },
        "Rendering HTML template",
      );
      // Format timestamps for display in the template
      const formattedEntries = dataEntries.map((entry) => ({
        ...entry,
        timestamp: new Date(entry.timestamp).toLocaleString(),
      }));
      res.render("raceDataEntries", {
        title: `Race Data Entries for Race ${raceId}`,
        race_id: raceId,
        entries: formattedEntries,
      });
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

let server: ReturnType<typeof app.listen> | null = null;

// Function to start the API server
export function startApiServer() {
  return new Promise<void>((resolve) => {
    logger.info(
      {
        viewEngine: app.get("view engine"),
        viewsPath: app.get("views"),
        handlebarsExtname: hbs.extname,
      },
      "Starting API server with configuration",
    );

    server = app.listen(port, () => {
      logger.info(`API server listening at http://localhost:${port}`);
      resolve();
    });
  });
}

// Function to shutdown the API server
export function shutdownApiServer() {
  return new Promise<void>((resolve, reject) => {
    if (!server) {
      logger.info("API server was not running");
      resolve();
      return;
    }

    server.close((err) => {
      if (err) {
        logger.error({ err }, "Error shutting down API server:");
        reject(err);
        return;
      }
      logger.info("API server shut down successfully");
      server = null;
      resolve();
    });
  });
}
