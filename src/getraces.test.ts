import { Page } from "@playwright/test";
import { getRaces } from "./getraces";
import logger from "./logger";

// Mock the sleep utility
jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

// Mock the logger
jest.mock("./logger", () => ({
  __esModule: true,
  default: {
    info: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  },
}));

describe("getRaces", () => {
  let mockPage: jest.Mocked<Page>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock page with required methods
    mockPage = {
      waitForSelector: jest.fn().mockResolvedValue(undefined),
      evaluate: jest.fn().mockImplementation((fn: () => unknown) => Promise.resolve(fn())),
    } as unknown as jest.Mocked<Page>;
  });

  it("waits for race links and extracts them correctly", async () => {
    // Mock DOM structure that will be evaluated
    const mockLinks = [
      { href: "/race/123", textContent: "Race 123" },
      { href: "/race/456", textContent: "  Race 456  " }, // With extra spaces to test trim
    ];

    // Mock the evaluate function to simulate DOM operations
    (mockPage.evaluate as jest.Mock).mockImplementation((pageFunction: () => unknown) => {
      // Create mock DOM elements
      const mockElements = mockLinks.map((link) => ({
        getAttribute: (attr: string) => (attr === "href" ? link.href : null),
        textContent: link.textContent,
      }));

      // Mock document.querySelectorAll
      global.document = {
        querySelectorAll: () => mockElements,
      } as unknown as Document;

      // Execute the callback that was passed to evaluate
      return Promise.resolve(pageFunction());
    });

    const result = await getRaces(mockPage);

    // Verify the selector wait
    expect(mockPage.waitForSelector).toHaveBeenCalledWith("a.race-link", { timeout: 30000 });

    // Verify the extracted links
    expect(result).toEqual([
      { href: "/race/123", text: "Race 123" },
      { href: "/race/456", text: "Race 456" },
    ]);

    // Verify logging
    expect(logger.info).toHaveBeenCalledWith("Waiting for race links...");
    expect(logger.info).toHaveBeenCalledWith("Found race links:", 2);
    expect(logger.info).toHaveBeenCalledWith("Race link:", {
      href: "/race/123",
      text: "Race 123",
    });
    expect(logger.info).toHaveBeenCalledWith("Race link:", {
      href: "/race/456",
      text: "Race 456",
    });
  });

  it("handles empty link attributes gracefully", async () => {
    // Mock DOM structure with missing attributes
    const mockLinks = [
      { href: null, textContent: null }, // Missing both href and text
      { href: "/race/789", textContent: "" }, // Empty text
    ];

    (mockPage.evaluate as jest.Mock).mockImplementation((pageFunction: () => unknown) => {
      const mockElements = mockLinks.map((link) => ({
        getAttribute: (attr: string) => (attr === "href" ? link.href : null),
        textContent: link.textContent,
      }));

      global.document = {
        querySelectorAll: () => mockElements,
      } as unknown as Document;

      return Promise.resolve(pageFunction());
    });

    const result = await getRaces(mockPage);

    expect(result).toEqual([
      { href: "", text: "" }, // Should default to empty strings
      { href: "/race/789", text: "" },
    ]);
  });

  it("handles selector wait failure", async () => {
    // Mock waitForSelector to fail
    const error = new Error("Timeout");
    mockPage.waitForSelector.mockRejectedValue(error);

    const result = await getRaces(mockPage);
    expect(result).toEqual([]);
    expect(logger.warn).toHaveBeenCalledWith({ err: error }, "Timeout waiting for race links");
  });

  it("returns empty array when no links found", async () => {
    // Mock evaluate to return empty NodeList
    (mockPage.evaluate as jest.Mock).mockImplementation((pageFunction: () => unknown) => {
      global.document = {
        querySelectorAll: () => [],
      } as unknown as Document;

      return Promise.resolve(pageFunction());
    });

    const result = await getRaces(mockPage);

    expect(result).toEqual([]);
    expect(logger.info).toHaveBeenCalledWith("Found race links:", 0);
  });
});
