import { Locator, Page } from "playwright";
import { login } from "./login";
import logger from "./logger";

jest.mock("./logger");

describe("login", () => {
  let mockPage: jest.Mocked<Page>;
  const originalEnv = process.env;

  beforeEach(() => {
    // Reset environment variables before each test
    process.env = { ...originalEnv };

    // Reset logger mock
    jest.clearAllMocks();

    // Create mock page object with only the methods we need
    mockPage = {
      locator: jest.fn(),
      fill: jest.fn().mockResolvedValue(null),
      waitForSelector: jest.fn().mockResolvedValue(null),
      content: jest.fn().mockResolvedValue("<html></html>"),
      screenshot: jest.fn().mockResolvedValue(Buffer.from("")),
    } as unknown as jest.Mocked<Page>;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("skips login when no credentials provided", async () => {
    // Arrange
    delete process.env.BETFAIR_USERNAME;
    delete process.env.BETFAIR_PASSWORD;

    // Act
    await login(mockPage);

    // Assert
    expect(logger.info).toHaveBeenCalledWith("No login credentials provided, continuing as guest");
    expect(mockPage.locator).not.toHaveBeenCalled();
  });

  it("skips login when already logged in", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";

    // Mock input elements - no login button found
    const mockLocator = {
      all: jest.fn().mockResolvedValue([
        {
          getAttribute: jest.fn().mockImplementation((attr) => {
            if (attr === "type") return "text";
            if (attr === "value") return "";
            return null;
          }),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockLocator;
      return {} as Locator;
    });

    // Act
    await login(mockPage);

    // Assert
    expect(mockPage.locator).toHaveBeenCalledTimes(5);
    expect(logger.info).toHaveBeenCalledWith("Already logged in");
    expect(mockPage.fill).not.toHaveBeenCalled();
  }, 60000);

  it("performs login successfully", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";

    // Mock input elements with login button
    const mockInputLocator = {
      all: jest.fn().mockResolvedValue([
        {
          getAttribute: jest.fn().mockImplementation((attr) => {
            if (attr === "type") return "submit";
            if (attr === "value") return "Log In";
            return null;
          }),
          click: jest.fn().mockResolvedValue(null),
        },
      ]),
    } as unknown as Locator;

    const mockSpanLocator = {
      all: jest.fn().mockResolvedValue([
        {
          innerText: jest.fn().mockResolvedValue("My Account"),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockInputLocator;
      if (selector === "span") return mockSpanLocator;
      return {} as Locator;
    });

    // Act
    await login(mockPage);

    // Assert
    expect(mockPage.fill).toHaveBeenCalledTimes(2);
    expect(mockPage.fill).toHaveBeenCalledWith("input[name='username']", "testuser");
    expect(mockPage.fill).toHaveBeenCalledWith("input[name='password']", "testpass");
    expect(mockPage.waitForSelector).toHaveBeenCalledTimes(1);
    expect(mockPage.waitForSelector).toHaveBeenCalledWith("a.ssc-depb", { timeout: 5000 });
    expect(logger.info).toHaveBeenCalledTimes(2);
    expect(logger.info).toHaveBeenCalledWith("Successfully logged in to Betfair");
  }, 60000);

  it("handles login failure gracefully", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";

    // Mock input elements with login button but fail login
    const mockLocator = {
      all: jest.fn().mockResolvedValue([
        {
          getAttribute: jest.fn().mockImplementation((attr) => {
            if (attr === "type") return "submit";
            if (attr === "value") return "Log In";
            return null;
          }),
          click: jest.fn().mockResolvedValue(null),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockLocator;
      return {} as Locator;
    });
    mockPage.waitForSelector.mockRejectedValue(new Error("Selector timeout"));

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledTimes(5);
    expect(logger.error).toHaveBeenCalledWith("Failed to login:", new Error("Selector timeout"));
  }, 60000);

  it("handles login failure gracefully", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";
    const error = new Error("Login failed");
    mockPage.fill.mockRejectedValue(error);

    // Mock input elements with login button but fail login
    const mockLocator = {
      all: jest.fn().mockResolvedValue([
        {
          getAttribute: jest.fn().mockImplementation((attr) => {
            if (attr === "type") return "submit";
            if (attr === "value") return "Log In";
            return null;
          }),
          click: jest.fn().mockResolvedValue(null),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockLocator;
      return {} as Locator;
    });

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledWith("Failed to login:", error);
  });

  it("handles selector wait failure", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";
    const error = new Error("Selector timeout");
    mockPage.waitForSelector.mockRejectedValue(error);

    // Mock input elements with login button but fail login
    const mockLocator = {
      all: jest.fn().mockResolvedValue([
        {
          getAttribute: jest.fn().mockImplementation((attr) => {
            if (attr === "type") return "submit";
            if (attr === "value") return "Log In";
            return null;
          }),
          click: jest.fn().mockResolvedValue(null),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockLocator;
      return {} as Locator;
    });

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledWith("Failed to login:", error);
  });
});
