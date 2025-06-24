import { Page } from "@playwright/test";
import { insertRace, insertRaceData, findRace } from "./db/database";
import logger from "./logger";
import { saveRaceHtml } from "./savehtml";

// Mock dependencies
jest.mock("./db/database");
jest.mock("./logger");
jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe("saveRaceHtml", () => {
  let mockPage: jest.Mocked<Page>;
  let mockLocator: { innerHTML: jest.Mock };
  const baseTime = new Date("2025-06-12T17:09:15+01:00");
  const testHtml = "<div>Test race data</div>";
  const testRaceName = "Race 1";

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock page and locator
    mockLocator = {
      innerHTML: jest.fn().mockResolvedValue(testHtml),
    };

    mockPage = {
      locator: jest.fn().mockReturnValue(mockLocator),
    } as unknown as jest.Mocked<Page>;

    // Setup mock database functions
    (findRace as jest.Mock).mockResolvedValue(null);
    (insertRace as jest.Mock).mockResolvedValue(123);
    (insertRaceData as jest.Mock).mockResolvedValue(456);
  });

  it("saves new race and race data when race doesn't exist", async () => {
    await saveRaceHtml(mockPage, baseTime, testRaceName);

    // Verify page content was retrieved
    expect(mockPage.locator).toHaveBeenCalledWith(
      "#main-wrapper > div > div.scrollable-panes-height-taker > div > ui-view > div",
    );
    expect(mockLocator.innerHTML).toHaveBeenCalled();

    // Verify race was checked and new race was inserted
    expect(findRace).toHaveBeenCalledWith("betfair", "17:09", "2025-06-12");

    expect(insertRace).toHaveBeenCalledWith({
      venue: "betfair",
      race_date: baseTime,
      race_time: "17:09",
      race_day: "2025-06-12",
      race_name: testRaceName,
      race_type: "greyhound",
    });

    // Verify race data was saved
    expect(insertRaceData).toHaveBeenCalledWith({
      race_id: 123,
      raw_data: testHtml,
    });

    // Verify logging
    expect(logger.info).toHaveBeenCalledWith(
      "Saved Race 1 data to PostgreSQL (Race ID: 123, Data ID: 456)",
    );
  });

  it("uses existing race ID when race exists", async () => {
    (findRace as jest.Mock).mockResolvedValue(789);

    await saveRaceHtml(mockPage, baseTime, testRaceName);

    // Verify race was checked but not inserted
    expect(findRace).toHaveBeenCalledWith("betfair", "17:09", "2025-06-12");
    expect(insertRace).not.toHaveBeenCalled();

    // Verify race data was saved with existing race ID
    expect(insertRaceData).toHaveBeenCalledWith({
      race_id: 789,
      raw_data: testHtml,
    });

    // Verify logging
    expect(logger.info).toHaveBeenCalledWith(
      "Saved Race 1 data to PostgreSQL (Race ID: 789, Data ID: 456)",
    );
  });

  it("handles errors from page.locator", async () => {
    const error = new Error("Failed to get HTML");
    mockLocator.innerHTML.mockRejectedValue(error);

    await expect(saveRaceHtml(mockPage, baseTime, testRaceName)).rejects.toThrow(
      "Failed to get HTML",
    );

    // Verify no database operations were performed
    expect(findRace).not.toHaveBeenCalled();
    expect(insertRace).not.toHaveBeenCalled();
    expect(insertRaceData).not.toHaveBeenCalled();
  });

  it("handles errors from findRace", async () => {
    const error = new Error("Database error");
    (findRace as jest.Mock).mockRejectedValue(error);

    await expect(saveRaceHtml(mockPage, baseTime, testRaceName)).rejects.toThrow("Database error");

    // Verify no race or data was inserted
    expect(insertRace).not.toHaveBeenCalled();
    expect(insertRaceData).not.toHaveBeenCalled();
  });

  it("handles errors from insertRace", async () => {
    const error = new Error("Failed to insert race");
    (insertRace as jest.Mock).mockRejectedValue(error);

    await expect(saveRaceHtml(mockPage, baseTime, testRaceName)).rejects.toThrow(
      "Failed to insert race",
    );

    // Verify no race data was inserted
    expect(insertRaceData).not.toHaveBeenCalled();
  });

  it("handles errors from insertRaceData", async () => {
    const error = new Error("Failed to insert race data");
    (insertRaceData as jest.Mock).mockRejectedValue(error);

    await expect(saveRaceHtml(mockPage, baseTime, testRaceName)).rejects.toThrow(
      "Failed to insert race data",
    );
  });
});
