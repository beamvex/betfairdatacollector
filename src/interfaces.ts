import { Browser, BrowserContext, Page } from "playwright";

import { ProcessedRaceLink } from "./types";

export interface RunContext {
  browser: Browser | null;
  context: BrowserContext | null;
  mainPage: Page | null;
  openPages: Record<
    string,
    { page: Page; raceTime: Date; lastSaveTime: number }
  >;
  upcomingRaces: ProcessedRaceLink[];
}
