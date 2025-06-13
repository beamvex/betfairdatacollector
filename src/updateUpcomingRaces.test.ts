import { Page, BrowserContext, Browser } from "@playwright/test";
import { ProcessedRaceLink } from "./types";
import { updateApiState } from "./apiServer";
import { processRace } from "./processRace";
import { banner } from "./tuitools";
import logger from "./logger";
import { updateUpcomingRaces, processAndSort } from "./updateUpcomingRaces";

// Mock dependencies
jest.mock("./apiServer");
jest.mock("./processRace");
jest.mock("./tuitools");
jest.mock("./logger");

describe("updateUpcomingRaces", () => {
  let mockPage: jest.Mocked<Page>;
  let mockContext: jest.Mocked<BrowserContext>;
  let mockBrowser: jest.Mocked<Browser>;
  let openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>;
  let upcomingRaces: ProcessedRaceLink[];
  const baseTime = new Date("2025-06-12T17:16:30+01:00");

  beforeEach(() => {
    jest.clearAllMocks();

    // Mock Date.now
    jest.useFakeTimers();
    jest.setSystemTime(baseTime);

    // Setup mock page, context, and browser
    mockPage = {
      waitForTimeout: jest.fn().mockImplementation(async () => {
        // Advance time by the timeout duration
        jest.advanceTimersByTime(1000);
      }),
      close: jest.fn(),
    } as unknown as jest.Mocked<Page>;

    mockContext = {} as jest.Mocked<BrowserContext>;
    mockBrowser = {} as jest.Mocked<Browser>;

    // Setup test data
    openPages = {};
    upcomingRaces = [
      {
        href: "race1",
        text: "Race 1",
        timestamp: new Date(baseTime.getTime() + 60000).toISOString(), // 1 minute in future
      },
      {
        href: "race2",
        text: "Race 2",
        timestamp: new Date(baseTime.getTime() + 120000).toISOString(), // 2 minutes in future
      },
      {
        href: "race3",
        text: "Race 3",
        timestamp: new Date(baseTime.getTime() - 360000).toISOString(), // 6 minutes in past
      },
    ];
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("processes and displays upcoming races", async () => {
    // Break infinite loop after 2 iterations
    let iterations = 0;
    mockPage.waitForTimeout.mockImplementation(async () => {
      iterations++;
      if (iterations >= 2) {
        throw new Error("Stop test");
      }
      jest.advanceTimersByTime(1000);
    });

    await expect(
      updateUpcomingRaces(upcomingRaces, openPages, mockContext, mockPage, mockBrowser),
    ).rejects.toThrow("Stop test");

    expect(banner).toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith("Upcoming races:");
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("Race 1"));
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("Race 2"));
    expect(logger.info).not.toHaveBeenCalledWith(expect.stringContaining("Race 3")); // Past race
  });

  it("processes races and updates pages", async () => {
    // Break infinite loop after 1 iteration
    mockPage.waitForTimeout.mockImplementation(async () => {
      throw new Error("Stop test");
    });

    await expect(
      updateUpcomingRaces(upcomingRaces, openPages, mockContext, mockPage, mockBrowser),
    ).rejects.toThrow("Stop test");

    expect(processRace).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Race 1" }),
      expect.any(Date),
      openPages,
      mockContext,
    );
    expect(processRace).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Race 2" }),
      expect.any(Date),
      openPages,
      mockContext,
    );
    expect(processRace).not.toHaveBeenCalledWith(
      expect.objectContaining({ text: "Race 3" }),
      expect.any(Date),
      openPages,
      mockContext,
    );
  });

  it("closes pages for finished races", async () => {
    const oldRaceTime = new Date(baseTime.getTime() - 360000); // 6 minutes ago
    openPages["Old Race"] = {
      page: mockPage,
      raceTime: oldRaceTime,
      lastSaveTime: oldRaceTime.getTime(),
    };

    // Break infinite loop after 1 iteration
    mockPage.waitForTimeout.mockImplementation(async () => {
      throw new Error("Stop test");
    });

    await expect(
      updateUpcomingRaces(upcomingRaces, openPages, mockContext, mockPage, mockBrowser),
    ).rejects.toThrow("Stop test");

    expect(mockPage.close).toHaveBeenCalled();
    expect(openPages["Old Race"]).toBeUndefined();
  });

  it("updates API state after each cycle", async () => {
    let iterations = 0;
    mockPage.waitForTimeout.mockImplementation(async () => {
      // Complete the timeout normally for first iteration
      if (iterations === 0) {
        jest.advanceTimersByTime(1000);
        iterations++;
        return;
      }
      // Throw error on second iteration
      throw new Error("Stop test");
    });

    await expect(
      updateUpcomingRaces(upcomingRaces, openPages, mockContext, mockPage, mockBrowser),
    ).rejects.toThrow("Stop test");

    expect(updateApiState).toHaveBeenCalledWith({
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockPage,
      openPages,
      upcomingRaces: expect.any(Array),
    });
  });

  it("handles empty upcoming races list", async () => {
    // Break infinite loop after 1 iteration
    mockPage.waitForTimeout.mockImplementation(async () => {
      throw new Error("Stop test");
    });

    const result = await updateUpcomingRaces([], openPages, mockContext, mockPage, mockBrowser);
    expect(result).toEqual([]);
    expect(banner).toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith("No upcoming races");

    expect(logger.info).toHaveBeenCalledWith("No upcoming races");
    expect(processRace).not.toHaveBeenCalled();
  });
});

describe("processAndSort", () => {
  const baseTime = new Date("2025-06-12T17:16:30+01:00");
  let upcomingRaces: ProcessedRaceLink[];

  beforeEach(() => {
    upcomingRaces = [
      {
        href: "race1",
        text: "Race 1",
        timestamp: new Date(baseTime.getTime() + 60000).toISOString(), // 1 minute in future
      },
      {
        href: "race2",
        text: "Race 2",
        timestamp: new Date(baseTime.getTime() + 120000).toISOString(), // 2 minutes in future
      },
      {
        href: "race3",
        text: "Race 3",
        timestamp: new Date(baseTime.getTime() - 360000).toISOString(), // 6 minutes in past
      },
      {
        href: "race4",
        text: "Race 4",
        timestamp: new Date(baseTime.getTime() - 240000).toISOString(), // 4 minutes in past
      },
    ];
  });

  it("filters out races more than 5 minutes in the past", () => {
    const { upcomingRaces: filtered } = processAndSort(upcomingRaces, baseTime);

    expect(filtered).toHaveLength(3);
    expect(filtered.map((r: ProcessedRaceLink) => r.text)).toEqual(["Race 4", "Race 1", "Race 2"]);
    expect(filtered.map((r: ProcessedRaceLink) => r.text)).not.toContain("Race 3");
  });

  it("sorts races by timestamp", () => {
    const { upcomingRaces: sorted } = processAndSort(upcomingRaces, baseTime);

    expect(sorted.map((r: ProcessedRaceLink) => r.text)).toEqual(["Race 4", "Race 1", "Race 2"]);
  });

  it("identifies next race and calculates seconds until next", () => {
    const { nextRace, secondsUntilNext } = processAndSort(upcomingRaces, baseTime);

    expect(nextRace?.text).toBe("Race 4");
    expect(secondsUntilNext).toBe(-240); // 4 minutes in past = -240 seconds
  });

  it("handles empty race list", () => {
    const { nextRace, secondsUntilNext, upcomingRaces: filtered } = processAndSort([], baseTime);

    expect(filtered).toHaveLength(0);
    expect(nextRace).toBeUndefined();
    expect(secondsUntilNext).toBe(0);
  });
});
