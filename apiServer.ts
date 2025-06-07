import express, { Request, Response, RequestHandler } from "express";
import { MainLoopHandles } from "./mainLoop";
import { ProcessedRaceLink } from "./types";
import { getRaceData } from "./db/database";

const app = express();
const port = 3000;

let currentState: MainLoopHandles | null = null;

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
const getState: RequestHandler = (_req, res) => {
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
const getRaceDataHandler: RequestHandler = async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: 'Invalid ID format' });
      return;
    }

    const data = await getRaceData(id);
    if (!data) {
      res.status(404).json({ error: 'Race data not found' });
      return;
    }

    res.json(data);
  } catch (error) {
    console.error('Error fetching race data:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

app.get("/race-data/:id", getRaceDataHandler);

// Function to update the current state
export function updateApiState(state: MainLoopHandles) {
  currentState = state;
}

// Function to start the API server
export function startApiServer() {
  return new Promise<void>((resolve) => {
    app.listen(port, () => {
      console.log(`API server listening at http://localhost:${port}`);
      resolve();
    });
  });
}
