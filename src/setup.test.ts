import { Browser, BrowserContext, Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import logger from "./logger";
import { setup, acceptCookieConsent } from "./setup";

// Mock dependencies
jest.mock("fs");
jest.mock("path");
jest.mock("./logger");
jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe("setup", () => {
  let mockBrowser: jest.Mocked<Browser>;
  let mockContext: jest.Mocked<BrowserContext>;
  let mockUse: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock browser and context
    mockContext = {
      addCookies: jest.fn(),
    } as unknown as jest.Mocked<BrowserContext>;

    mockBrowser = {
      newContext: jest.fn().mockResolvedValue(mockContext),
    } as unknown as jest.Mocked<Browser>;

    mockUse = jest.fn().mockResolvedValue(undefined);

    // Setup fs mocks
    (path.join as jest.Mock).mockReturnValue("/path/to/cookies.json");
  });

  it("creates browser context with correct user agent", async () => {
    await setup(mockBrowser, mockUse);

    expect(mockBrowser.newContext).toHaveBeenCalledWith({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/113.0.0.0 Safari/537.36",
    });
  });

  it("loads and adds cookies if they exist", async () => {
    const mockCookies = [{ name: "test", value: "value" }];
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify(mockCookies));

    await setup(mockBrowser, mockUse);

    expect(path.join).toHaveBeenCalledWith(expect.any(String), "cookies.json");
    expect(fs.existsSync).toHaveBeenCalledWith("/path/to/cookies.json");
    expect(fs.readFileSync).toHaveBeenCalledWith("/path/to/cookies.json", "utf8");
    expect(mockContext.addCookies).toHaveBeenCalledWith(mockCookies);
  });

  it("handles missing cookies file", async () => {
    (fs.existsSync as jest.Mock).mockReturnValue(false);

    await setup(mockBrowser, mockUse);

    expect(fs.readFileSync).not.toHaveBeenCalled();
    expect(mockContext.addCookies).not.toHaveBeenCalled();
  });

  it("handles error reading cookies file", async () => {
    const error = new Error("Failed to read file");
    (fs.existsSync as jest.Mock).mockReturnValue(true);
    (fs.readFileSync as jest.Mock).mockImplementation(() => {
      throw error;
    });

    await setup(mockBrowser, mockUse);

    expect(logger.error).toHaveBeenCalledWith("Error loading cookies:", error);
    expect(mockContext.addCookies).not.toHaveBeenCalled();
  });

  it("calls use function with context and returns context", async () => {
    const result = await setup(mockBrowser, mockUse);

    expect(mockUse).toHaveBeenCalledWith(mockContext);
    expect(result).toBe(mockContext);
  });
});

describe("acceptCookieConsent", () => {
  let mockPage: jest.Mocked<Page>;
  let mockButton: { isVisible: jest.Mock; click: jest.Mock };

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock button and page
    mockButton = {
      isVisible: jest.fn(),
      click: jest.fn(),
    };

    mockPage = {
      locator: jest.fn().mockReturnValue(mockButton),
    } as unknown as jest.Mocked<Page>;
  });

  it("clicks cookie consent button if visible", async () => {
    mockButton.isVisible.mockResolvedValue(true);

    await acceptCookieConsent(mockPage);

    expect(mockPage.locator).toHaveBeenCalledWith("#onetrust-accept-btn-handler");
    expect(mockButton.isVisible).toHaveBeenCalledWith({ timeout: 5000 });
    expect(mockButton.click).toHaveBeenCalled();
  });

  it("does not click if button is not visible", async () => {
    mockButton.isVisible.mockResolvedValue(false);

    await acceptCookieConsent(mockPage);

    expect(mockButton.click).not.toHaveBeenCalled();
  });

  it("handles error checking button visibility", async () => {
    const error = new Error("Failed to check visibility");
    mockButton.isVisible.mockRejectedValue(error);

    await acceptCookieConsent(mockPage);

    expect(logger.debug).toHaveBeenCalledWith("Error accepting cookie consent:", error);
    expect(mockButton.click).not.toHaveBeenCalled();
  });

  it("handles error clicking button", async () => {
    const error = new Error("Failed to click");
    mockButton.isVisible.mockResolvedValue(true);
    mockButton.click.mockRejectedValue(error);

    await acceptCookieConsent(mockPage);

    expect(logger.debug).toHaveBeenCalledWith("Error accepting cookie consent:", error);
  });
});
