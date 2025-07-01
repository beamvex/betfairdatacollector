import { Page } from "playwright";
import { acceptCookieConsent } from "./cookies";
import logger from "./logger";
jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

// Mock the logger to avoid actual logging during tests
jest.mock("./logger", () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    error: jest.fn(),
  },
}));

describe("acceptCookieConsent", () => {
  let mockPage: jest.Mocked<Page>;

  beforeEach(() => {
    // Reset logger mocks
    jest.clearAllMocks();

    // Create a mock Page object with typed methods
    mockPage = {
      waitForLoadState: jest.fn().mockResolvedValue(undefined),
      locator: jest.fn(),
      waitForSelector: jest.fn(),
    } as unknown as jest.Mocked<Page>;

    // Create a strongly typed mock locator
    const mockLocator = {
      isVisible: jest.fn().mockResolvedValue(false),
      click: jest.fn().mockResolvedValue(undefined),
    };
    (mockPage.locator as jest.Mock).mockReturnValue(mockLocator);

    const mockElement = {
      click: jest.fn().mockResolvedValue(undefined),
    };

    (mockPage.waitForSelector as jest.Mock).mockResolvedValue(mockElement);
  });

  it("accepts cookie consent when banner is visible", async () => {
    // Setup mocks to simulate visible cookie banner
    const mockElement = await mockPage.waitForSelector("#onetrust-accept-btn-handler", {
      timeout: 5000,
    });

    (mockPage.waitForLoadState as jest.Mock).mockResolvedValue(undefined);

    await acceptCookieConsent(mockPage);

    // Verify the correct sequence of actions
    expect(mockPage.waitForLoadState).toHaveBeenCalledWith("domcontentloaded", { timeout: 10000 });
    expect(mockElement.click).toHaveBeenCalled();
    expect(mockPage.waitForLoadState).toHaveBeenCalledWith("networkidle", { timeout: 15000 });

    // Verify logging
    expect(logger.info).toHaveBeenCalledWith("Checking for cookie consent banner...");
    expect(logger.info).toHaveBeenCalledWith("Cookie consent button found. Clicking...");
    expect(logger.info).toHaveBeenCalledWith("Accepted cookie consent.");
  });

  it("handles errors gracefully", async () => {
    const error = new Error("Network timeout");
    // Setup mocks to simulate an error
    (mockPage.waitForLoadState as jest.Mock).mockRejectedValue(error);

    await acceptCookieConsent(mockPage);

    // Verify error was logged
    expect(logger.error).toHaveBeenCalledWith(
      error,
      "Could not accept cookie consent (this might be okay if no banner appeared):",
    );
  });
});
