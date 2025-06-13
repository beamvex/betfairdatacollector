import { Page, Browser, BrowserContext } from "@playwright/test";
import { RaceLink, ProcessedRaceLink } from "./types";
import { getRaces } from "./getraces";
import { processDatesToLocalTZ } from "./processDatesToLocalTZ";
import { saveProcessedRaceLinks } from "./db/database";
import logger from "./logger";
import { getUpcomingRaces, runCycle } from "./mainLoop";
import { RunContext } from "./interfaces";
import { reinitializeBrowserIfNeeded } from "./browser";
import { acceptCookieConsent } from "./cookies";
import { updateUpcomingRaces } from "./updateUpcomingRaces";

// Mock dependencies
jest.mock("./getraces");
jest.mock("./processDatesToLocalTZ");
jest.mock("./db/database");
jest.mock("./logger");
jest.mock("./browser");
jest.mock("./cookies");
jest.mock("./updateUpcomingRaces");

describe("getUpcomingRaces", () => {
  let mockPage: jest.Mocked<Page>;
  let mockRaceLinks: RaceLink[];
  let mockProcessedLinks: ProcessedRaceLink[];

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock page
    mockPage = {
      goto: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    // Setup mock race links
    mockRaceLinks = [
      { href: "/race/123", text: "Race 1" },
      { href: "/race/456", text: "Race 2" },
    ];

    // Setup mock processed links
    mockProcessedLinks = [
      { href: "/race/123", text: "Race 1", timestamp: new Date().toISOString() },
      { href: "/race/456", text: "Race 2", timestamp: new Date().toISOString() },
    ];

    // Setup mock implementations
    (getRaces as jest.Mock).mockResolvedValue(mockRaceLinks);
    (processDatesToLocalTZ as jest.Mock).mockReturnValue(mockProcessedLinks);
    (saveProcessedRaceLinks as jest.Mock).mockResolvedValue(undefined);
  });

  it("fetches, processes, and saves race links", async () => {
    const result = await getUpcomingRaces(mockPage);

    // Verify getRaces was called with the page
    expect(getRaces).toHaveBeenCalledWith(mockPage);

    // Verify processDatesToLocalTZ was called with race links
    expect(processDatesToLocalTZ).toHaveBeenCalledWith(mockRaceLinks);

    // Verify saveProcessedRaceLinks was called with processed links
    expect(saveProcessedRaceLinks).toHaveBeenCalledWith(mockProcessedLinks);

    // Verify logging
    expect(logger.info).toHaveBeenCalledWith("Found 2 raw race links.");
    expect(logger.info).toHaveBeenCalledWith("Processed 2 race links.");
    expect(logger.info).toHaveBeenCalledWith("Saved 2 race links to database");

    // Verify return value
    expect(result).toEqual(mockProcessedLinks);
  });

  it("handles empty race links", async () => {
    (getRaces as jest.Mock).mockResolvedValue([]);
    (processDatesToLocalTZ as jest.Mock).mockReturnValue([]);

    const result = await getUpcomingRaces(mockPage);

    // Verify logging with zero counts
    expect(logger.info).toHaveBeenCalledWith("Found 0 raw race links.");
    expect(logger.info).toHaveBeenCalledWith("Processed 0 race links.");
    expect(logger.info).toHaveBeenCalledWith("Saved 0 race links to database");

    // Verify empty return value
    expect(result).toEqual([]);
  });

  it("handles errors from getRaces", async () => {
    const error = new Error("Failed to get races");
    (getRaces as jest.Mock).mockRejectedValue(error);

    await expect(getUpcomingRaces(mockPage)).rejects.toThrow("Failed to get races");
  });

  it("handles errors from saveProcessedRaceLinks", async () => {
    const error = new Error("Failed to save races");
    (saveProcessedRaceLinks as jest.Mock).mockRejectedValue(error);

    await expect(getUpcomingRaces(mockPage)).rejects.toThrow("Failed to save races");
  });
});

describe("runCycle", () => {
  let mockBrowser: jest.Mocked<Browser>;
  let mockContext: jest.Mocked<BrowserContext>;
  let mockPage: jest.Mocked<Page>;
  let mockOpenPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>;
  let mockRunContext: RunContext;
  let mockProcessedLinks: ProcessedRaceLink[];

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Setup mock browser components
    mockBrowser = {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Browser>;

    mockContext = {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<BrowserContext>;

    mockPage = {
      goto: jest.fn().mockResolvedValue(undefined),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    mockOpenPages = {
      race1: { page: mockPage, raceTime: new Date(), lastSaveTime: Date.now() },
    };

    mockRunContext = {
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: [],
    };

    mockProcessedLinks = [
      { href: "/race/123", text: "Race 1", timestamp: new Date().toISOString() },
      { href: "/race/456", text: "Race 2", timestamp: new Date().toISOString() },
    ];

    // Mock implementations
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue(undefined);
    (acceptCookieConsent as jest.Mock).mockResolvedValue(undefined);
    (getRaces as jest.Mock).mockResolvedValue([]);
    (processDatesToLocalTZ as jest.Mock).mockReturnValue(mockProcessedLinks);
    (updateUpcomingRaces as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("successfully completes a full cycle", async () => {
    const result = await runCycle(mockRunContext);

    // Verify browser reinitialization
    expect(reinitializeBrowserIfNeeded).toHaveBeenCalledWith(mockRunContext);

    // Verify navigation
    expect(mockPage.goto).toHaveBeenCalledWith(
      "https://www.betfair.com/exchange/plus/en/greyhound-racing-betting-4339",
    );
    expect(acceptCookieConsent).toHaveBeenCalledWith(mockPage);

    // Verify upcoming races update
    expect(updateUpcomingRaces).toHaveBeenCalledWith(
      mockProcessedLinks,
      mockOpenPages,
      mockContext,
      mockPage,
      mockBrowser,
    );

    // Verify timeout was set
    expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 5 * 60 * 1000);

    // Verify return value
    expect(result).toEqual({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: mockProcessedLinks,
    });
  });

  it("throws error when mainPage is null after reinitialization", async () => {
    const contextWithNullPage = {
      ...mockRunContext,
      mainPage: null,
    };

    await expect(runCycle(contextWithNullPage)).rejects.toThrow(
      "mainPage is null after re-initialization check. This should not happen.",
    );
  });

  it("throws error when context is null after reinitialization", async () => {
    const contextWithNullContext = {
      ...mockRunContext,
      context: null,
    };

    await expect(runCycle(contextWithNullContext)).rejects.toThrow(
      "context is null after re-initialization check. This should not happen.",
    );
  });

  it("throws error when browser is null during upcoming races update", async () => {
    const contextWithNullBrowser = {
      ...mockRunContext,
      browser: null,
    };

    await expect(runCycle(contextWithNullBrowser)).rejects.toThrow(
      "Browser is null when trying to update upcoming races",
    );
  });

  it("handles navigation errors", async () => {
    const navigationError = new Error("Failed to navigate");
    mockPage.goto.mockRejectedValue(navigationError);

    await expect(runCycle(mockRunContext)).rejects.toThrow("Failed to navigate");
  });

  it("handles cookie consent errors", async () => {
    const cookieError = new Error("Failed to accept cookies");
    (acceptCookieConsent as jest.Mock).mockRejectedValue(cookieError);

    await expect(runCycle(mockRunContext)).rejects.toThrow("Failed to accept cookies");
  });
});
