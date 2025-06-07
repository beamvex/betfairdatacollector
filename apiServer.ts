import express, { Request, Response, RequestHandler } from "express";
import { MainLoopHandles } from "./mainLoop";
import { ProcessedRaceLink } from "./types";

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
