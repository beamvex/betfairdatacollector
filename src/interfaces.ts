import { Browser, BrowserContext, Page } from "playwright";

export interface RunContext {
  browser: Browser | null;
  context: BrowserContext | null;
  mainPage: Page | null;
  openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>;
}
