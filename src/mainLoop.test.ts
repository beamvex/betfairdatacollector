import { Page } from "@playwright/test";
import { RaceLink, ProcessedRaceLink } from "./types";
import { getRaces } from "./getraces";
import { processDatesToLocalTZ } from "./processDatesToLocalTZ";
import { saveProcessedRaceLinks } from "./db/database";
import logger from "./logger";
import { getUpcomingRaces } from "./mainLoop";

// Mock dependencies
jest.mock("./getraces");
jest.mock("./processDatesToLocalTZ");
jest.mock("./db/database");
jest.mock("./logger");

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
