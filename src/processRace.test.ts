import { Page, BrowserContext } from "@playwright/test";
import { ProcessedRaceLink } from "./types";
import { saveRaceHtml } from "./savehtml";
import logger from "./logger";
import { processRace } from "./processRace";

// Mock dependencies
jest.mock("./savehtml");
jest.mock("./logger");
jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe("processRace", () => {
  let mockPage: jest.Mocked<Page>;
  let mockContext: jest.Mocked<BrowserContext>;
  let mockNewPage: jest.Mocked<Page>;
  let openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>;
  let raceLink: ProcessedRaceLink;
  const baseTime = new Date("2025-06-12T07:55:58+01:00");

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(baseTime);
    jest.clearAllMocks();

    // Setup mock pages
    mockPage = {
      goto: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    mockNewPage = {
      goto: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    // Setup mock context
    mockContext = {
      newPage: jest.fn().mockResolvedValue(mockNewPage),
    } as unknown as jest.Mocked<BrowserContext>;

    // Setup openPages
    openPages = {};

    // Setup race link
    raceLink = {
      href: "/race/123",
      text: "Race 1",
      timestamp: new Date(baseTime.getTime() + 60000).toISOString(), // 1 minute in future
    };

    // Setup mock implementations
    (saveRaceHtml as jest.Mock).mockResolvedValue(undefined);
  });

  it("opens page 2 minutes before race", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now + 119000).toISOString(); // 119 seconds in future

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(mockContext.newPage).toHaveBeenCalled();
    expect(mockNewPage.goto).toHaveBeenCalledWith(
      "https://www.betfair.com/exchange/plus//race/123",
    );
    expect(openPages[raceLink.text]).toBeDefined();
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining("Opening race at Race 1"));
  });

  it("does not open page if more than 2 minutes before race", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now + 121000).toISOString(); // 121 seconds in future

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(mockContext.newPage).not.toHaveBeenCalled();
    expect(openPages[raceLink.text]).toBeUndefined();
  });

  it("does not open page if more than 5 minutes after race", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now - 301000).toISOString(); // 301 seconds in past

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(mockContext.newPage).not.toHaveBeenCalled();
    expect(openPages[raceLink.text]).toBeUndefined();
  });

  it("does not open page if already open", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now + 60000).toISOString(); // 1 minute in future
    openPages[raceLink.text] = {
      page: mockPage,
      raceTime: new Date(raceLink.timestamp),
      lastSaveTime: 0,
    };

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(mockContext.newPage).not.toHaveBeenCalled();
  });

  it("saves HTML content every second for open races", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now - 60000).toISOString(); // 1 minute in past
    openPages[raceLink.text] = {
      page: mockPage,
      raceTime: new Date(raceLink.timestamp),
      lastSaveTime: now - 1001, // Last save was more than 1 second ago
    };

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(saveRaceHtml).toHaveBeenCalledWith(mockPage, expect.any(Date), raceLink.text);
    expect(openPages[raceLink.text].lastSaveTime).toBeGreaterThan(0);
  });

  it("does not save HTML if less than 1 second since last save", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now - 60000).toISOString(); // 1 minute in past
    openPages[raceLink.text] = {
      page: mockPage,
      raceTime: new Date(raceLink.timestamp),
      lastSaveTime: now - 500, // Last save was less than 1 second ago
    };

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(saveRaceHtml).not.toHaveBeenCalled();
  });

  it("handles error during HTML save", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now - 60000).toISOString(); // 1 minute in past
    openPages[raceLink.text] = {
      page: mockPage,
      raceTime: new Date(raceLink.timestamp),
      lastSaveTime: now - 1001,
    };

    const error = new Error("Failed to save HTML");
    (saveRaceHtml as jest.Mock).mockRejectedValue(error);

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(logger.error).toHaveBeenCalledWith(
      `Error saving HTML for race ${raceLink.text}:`,
      error,
    );
  });

  it("does not save HTML if more than 5 minutes after race", async () => {
    const now = baseTime.getTime();
    raceLink.timestamp = new Date(now - 301000).toISOString(); // 301 seconds in past
    openPages[raceLink.text] = {
      page: mockPage,
      raceTime: new Date(raceLink.timestamp),
      lastSaveTime: now - 1001,
    };

    await processRace(raceLink, baseTime, openPages, mockContext);

    expect(saveRaceHtml).not.toHaveBeenCalled();
  });
});
