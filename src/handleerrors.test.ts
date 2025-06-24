import { Browser, BrowserContext, Page } from "@playwright/test";
import { handleError, handleLoopError } from "./handleerrors";
import { setupBrowser } from "./browser";
import logger from "./logger";
import { RunContext } from "./interfaces";

// Mock dependencies
jest.mock("./logger", () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    info: jest.fn(),
  },
}));

jest.mock("./browser", () => ({
  setupBrowser: jest.fn(),
}));

jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe("handleError", () => {
  jest.setTimeout(15000);
  let mockBrowser: jest.Mocked<Browser>;
  let mockContext: jest.Mocked<BrowserContext>;
  let mockMainPage: jest.Mocked<Page>;
  let mockRacePage: jest.Mocked<Page>;
  let openPages: Record<string, { page: Page; raceTime: Date; lastSaveTime: number }>;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();

    // Reset all mocks
    jest.resetAllMocks();

    // Create mock browser and context
    mockBrowser = {
      newContext: jest.fn().mockResolvedValue(undefined),
      isConnected: jest.fn().mockReturnValue(true),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Browser>;

    mockContext = {
      close: jest.fn().mockResolvedValue(undefined),
      newPage: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<BrowserContext>;

    mockMainPage = {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    mockRacePage = {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    // Setup open pages
    openPages = {
      race1: {
        page: mockRacePage,
        raceTime: new Date(),
        lastSaveTime: Date.now(),
      },
    };

    // Setup mock implementations
    mockBrowser.newContext.mockImplementation(() => Promise.resolve(mockContext));
    mockContext.newPage.mockImplementation(() => Promise.resolve(mockMainPage));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("closes all pages and creates new context on error", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    const error = new Error("Test error");

    const resultPromise = handleError(error, openPages, mockContext, mockBrowser, mockMainPage);
    await jest.advanceTimersByTimeAsync(10000);
    const result = await resultPromise;

    // Verify error was logged
    expect(logger.error).toHaveBeenCalledWith("Error occurred:", error);

    // Verify cleanup
    expect(mockRacePage.close).toHaveBeenCalled();
    expect(mockContext.close).toHaveBeenCalled();

    // Verify new context creation
    expect(mockBrowser.newContext).toHaveBeenCalled();
    expect(mockContext.newPage).toHaveBeenCalled();

    // Verify return value
    expect(result).toEqual({
      openPages: {},
      context: mockContext,
      mainPage: mockMainPage,
      browser: mockBrowser,
    });

    // Verify 10 second delay
    await jest.advanceTimersByTimeAsync(10000);
    jest.useRealTimers();
  });

  it("handles errors during cleanup gracefully", async () => {
    jest.useFakeTimers({ advanceTimers: true });
    const error = new Error("Test error");
    mockRacePage.close.mockRejectedValue(new Error("Close failed"));
    mockContext.close.mockRejectedValue(new Error("Context close failed"));

    const resultPromise = handleError(error, openPages, mockContext, mockBrowser, mockMainPage);
    await jest.advanceTimersByTimeAsync(10000);
    await resultPromise;

    // Verify error logging
    expect(logger.error).toHaveBeenCalledWith("Error closing race page race1:", expect.any(Error));
    expect(logger.error).toHaveBeenCalledWith("Error during cleanup:", expect.any(Error));

    // Verify new context was still created
    expect(mockBrowser.newContext).toHaveBeenCalled();
    expect(mockContext.newPage).toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(10000);
    jest.useRealTimers();
  });
});

describe("handleLoopError", () => {
  jest.setTimeout(15000);
  let mockRunContext: RunContext;
  let mockBrowser: jest.Mocked<Browser>;
  let mockContext: jest.Mocked<BrowserContext>;
  let mockMainPage: jest.Mocked<Page>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockBrowser = {
      isConnected: jest.fn().mockReturnValue(true),
      close: jest.fn().mockResolvedValue(undefined),
      newContext: jest.fn().mockResolvedValue(mockContext),
    } as unknown as jest.Mocked<Browser>;

    mockContext = {
      close: jest.fn().mockResolvedValue(undefined),
      newPage: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<BrowserContext>;

    mockMainPage = {
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as jest.Mocked<Page>;

    mockRunContext = {
      browser: mockBrowser,
      context: mockContext,
      mainPage: mockMainPage,
      openPages: {},
      upcomingRaces: [],
    };

    (setupBrowser as jest.Mock).mockResolvedValue(undefined);
  });

  it("uses handleError when browser context exists", async () => {
    const error = new Error("Test loop error");
    mockBrowser.newContext.mockResolvedValue(mockContext);
    mockContext.newPage.mockResolvedValue(mockMainPage);

    await handleLoopError(error, mockRunContext);

    expect(logger.error).toHaveBeenCalledWith("Error in main loop:", error);
    expect(logger.info).toHaveBeenCalledWith("Recovered from error using handleError.");
  });

  it("performs full restart when browser context is missing", async () => {
    const error = new Error("Test loop error");
    mockRunContext.context = null;
    mockBrowser.isConnected.mockReturnValue(true);

    await handleLoopError(error, mockRunContext);

    expect(logger.error).toHaveBeenCalledWith(
      "Cannot recover with handleError, attempting full restart...",
    );
    expect(mockBrowser.close).toHaveBeenCalled();
    expect(setupBrowser).toHaveBeenCalledWith(mockRunContext);
    expect(logger.info).toHaveBeenCalledWith("Full browser setup restart complete.");
  });

  it("handles errors during browser close in full restart", async () => {
    const error = new Error("Test loop error");
    mockRunContext.context = null;
    mockBrowser.isConnected.mockReturnValue(true);
    mockBrowser.close.mockRejectedValue(new Error("Close failed"));

    await handleLoopError(error, mockRunContext);

    expect(logger.error).toHaveBeenCalledWith(
      "Error closing browser during full recovery:",
      expect.any(Error),
    );
    expect(setupBrowser).toHaveBeenCalledWith(mockRunContext);
  });
});
