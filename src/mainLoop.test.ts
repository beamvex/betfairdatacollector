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
jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));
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
      content: jest.fn().mockResolvedValue("<html></html>"),
      screenshot: jest.fn().mockResolvedValue(Buffer.from("")),
      waitForSelector: jest.fn().mockResolvedValue(undefined),
      click: jest.fn().mockResolvedValue(undefined),
      locator: jest.fn().mockReturnValue({ count: jest.fn().mockResolvedValue(0) }),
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
  let mockRaceLinks: RaceLink[];

  // Mock implementations
  jest.mock("./browser", () => ({
    reinitializeBrowserIfNeeded: jest.fn(),
  }));
  jest.mock("./cookies", () => ({
    acceptCookieConsent: jest.fn(),
  }));
  jest.mock("./getraces", () => ({
    getRaces: jest.fn(),
  }));
  jest.mock("./processDatesToLocalTZ", () => ({
    processDatesToLocalTZ: jest.fn(),
  }));
  jest.mock("./updateUpcomingRaces", () => ({
    updateUpcomingRaces: jest.fn(),
  }));
  jest.mock("./db/database", () => ({
    saveProcessedRaceLinks: jest.fn(),
  }));

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ advanceTimers: true });

    // Setup mock browser components
    mockBrowser = {
      close: jest.fn(),
      isConnected: jest.fn(),
      newContext: jest.fn(),
    } as unknown as jest.Mocked<Browser>;

    mockContext = {
      close: jest.fn(),
      newPage: jest.fn(),
    } as unknown as jest.Mocked<BrowserContext>;

    mockPage = {
      close: jest.fn(),
      goto: jest.fn().mockResolvedValue(undefined),
      content: jest.fn().mockResolvedValue("<html></html>"),
      screenshot: jest.fn().mockResolvedValue(Buffer.from("")),
      waitForSelector: jest.fn().mockResolvedValue(undefined),
      click: jest.fn().mockResolvedValue(undefined),
      locator: jest.fn().mockReturnValue({ count: jest.fn().mockResolvedValue(0) }),
    } as unknown as jest.Mocked<Page>;

    mockOpenPages = {};

    mockProcessedLinks = [];
    mockRaceLinks = [];

    mockRunContext = {
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: mockProcessedLinks,
    };

    mockBrowser.newContext.mockResolvedValue(mockContext);
    mockContext.newPage.mockResolvedValue(mockPage);
    mockPage.goto.mockResolvedValue(null);

    mockRaceLinks = [
      { href: "/race/123", text: "Race 1" },
      { href: "/race/456", text: "Race 2" },
    ];

    mockProcessedLinks = [
      {
        href: "/race/123",
        text: "Race 1",
        timestamp: new Date().toISOString(),
      },
      {
        href: "/race/456",
        text: "Race 2",
        timestamp: new Date().toISOString(),
      },
    ];

    mockRunContext = {
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: mockProcessedLinks,
    };

    // Mock function calls
    (acceptCookieConsent as jest.Mock).mockResolvedValue(undefined);
    (updateUpcomingRaces as jest.Mock).mockResolvedValue(undefined);
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("successfully completes a full cycle", async () => {
    // Mock getUpcomingRaces behavior
    (getRaces as jest.Mock).mockResolvedValue(mockRaceLinks);
    (processDatesToLocalTZ as jest.Mock).mockReturnValue(mockProcessedLinks);
    (saveProcessedRaceLinks as jest.Mock).mockResolvedValue(undefined);

    // Mock all async operations to resolve immediately
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValueOnce({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
    });
    mockPage.goto.mockResolvedValueOnce(null);
    (acceptCookieConsent as jest.Mock).mockResolvedValueOnce(undefined);
    (updateUpcomingRaces as jest.Mock).mockResolvedValueOnce(undefined);

    // Start the runCycle
    const runCyclePromise = runCycle(mockRunContext);

    // Run all pending timers
    await jest.runAllTimersAsync();

    // Wait for runCycle to complete
    const result = await runCyclePromise;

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

    // Verify return value
    expect(result).toEqual({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: mockProcessedLinks,
    });
  }, 10000);

  it("continues normally when no races found before 10am", async () => {
    // Mock current time to 9am
    jest.useFakeTimers({ now: new Date(2025, 5, 14, 9, 0, 0) });

    // Return empty race list
    (getRaces as jest.Mock).mockResolvedValue([]);
    (processDatesToLocalTZ as jest.Mock).mockReturnValue([]);
    (saveProcessedRaceLinks as jest.Mock).mockResolvedValue(undefined);

    // Mock browser operations
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
    });
    mockPage.goto.mockResolvedValue(null);
    (acceptCookieConsent as jest.Mock).mockResolvedValue(undefined);
    (updateUpcomingRaces as jest.Mock).mockResolvedValue(undefined);

    // Start the runCycle
    const runCyclePromise = runCycle(mockRunContext);

    // Run all timers to trigger the 5-minute wait
    await jest.runAllTimersAsync();

    // Get the result
    const result = await runCyclePromise;

    // Verify the cycle completes normally without waiting
    expect(result).toEqual({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: [],
    });
  }, 10000);

  it("waits until next day at 10am when no races found after 10am", async () => {
    // Mock current time to 11am
    jest.useFakeTimers({ now: new Date(2025, 5, 14, 11, 0, 0) });

    // First call returns no races
    (getRaces as jest.Mock).mockResolvedValueOnce([]);
    // Second call after waiting returns some races
    (getRaces as jest.Mock).mockResolvedValueOnce(mockRaceLinks);

    // First call returns empty processed links
    (processDatesToLocalTZ as jest.Mock).mockReturnValueOnce([]);
    // Second call returns mock processed links
    (processDatesToLocalTZ as jest.Mock).mockReturnValueOnce(mockProcessedLinks);

    (saveProcessedRaceLinks as jest.Mock).mockResolvedValue(undefined);

    // Mock browser operations
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
    });
    mockPage.goto.mockResolvedValue(null);
    (acceptCookieConsent as jest.Mock).mockResolvedValue(undefined);
    (updateUpcomingRaces as jest.Mock).mockResolvedValue(undefined);

    // Start the runCycle
    const runCyclePromise = runCycle(mockRunContext);

    // Run all timers to trigger the wait and second getRaces call
    await jest.runAllTimersAsync();

    // Get the result
    const result = await runCyclePromise;

    // Verify logging
    expect(logger.info).toHaveBeenCalledWith(
      expect.stringContaining("No races found after 10am. Waiting until 10am tomorrow"),
    );

    // Verify return value
    expect(result).toEqual({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: mockProcessedLinks,
    });
  }, 10000);

  it("throws error when mainPage is null after reinitialization", async () => {
    // Mock reinitializeBrowserIfNeeded to return null mainPage
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue({
      browser: mockBrowser,
      context: mockContext,
      mainPage: null,
    });

    await expect(
      runCycle({
        ...mockRunContext,
        mainPage: null,
      }),
    ).rejects.toThrow("mainPage is null after re-initialization check. This should not happen.");
  });

  it("throws error when context is null after reinitialization", async () => {
    // Mock reinitializeBrowserIfNeeded to return null context
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue({
      browser: mockBrowser,
      context: null,
      mainPage: mockPage,
    });

    await expect(
      runCycle({
        ...mockRunContext,
        context: null,
      }),
    ).rejects.toThrow("context is null after re-initialization check. This should not happen.");
  });

  it("throws error when browser is null during upcoming races update", async () => {
    const handles: RunContext = {
      browser: null,
      context: mockContext,
      mainPage: mockPage,
      openPages: mockOpenPages,
      upcomingRaces: [],
    };

    (reinitializeBrowserIfNeeded as jest.Mock).mockRejectedValue(
      new Error("Browser is null when trying to update upcoming races"),
    );

    await expect(runCycle(handles)).rejects.toThrow(
      "Browser is null when trying to update upcoming races",
    );
  });

  it("throws error when browser is null after reinitialization", async () => {
    // Mock reinitializeBrowserIfNeeded to return null browser
    (reinitializeBrowserIfNeeded as jest.Mock).mockResolvedValue({
      browser: null,
      context: mockContext,
      mainPage: mockPage,
    });

    // Mock other operations
    mockPage.goto.mockResolvedValue(null);
    (acceptCookieConsent as jest.Mock).mockResolvedValue(undefined);
    (getRaces as jest.Mock).mockResolvedValue(mockRaceLinks);
    (processDatesToLocalTZ as jest.Mock).mockReturnValue(mockProcessedLinks);
    (saveProcessedRaceLinks as jest.Mock).mockResolvedValue(undefined);
    (updateUpcomingRaces as jest.Mock).mockResolvedValue(undefined);

    const runCyclePromise = runCycle({
      ...mockRunContext,
      browser: null,
    });

    await expect(runCyclePromise).rejects.toThrow(
      "Browser is null when trying to update upcoming races",
    );
  }, 10000);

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
