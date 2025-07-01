import { Locator, Page } from "playwright";
import { login } from "./login";
import logger from "./logger";
import * as fs from "fs";

const loggy = console;

jest.mock("./logger", () => ({
  info: jest.fn().mockImplementation((...args) => {
    // eslint-disable-next-line no-console
    console.log("info", args);
  }),
  error: jest.fn().mockImplementation((...args) => {
    // eslint-disable-next-line no-console
    console.log("error", args);
  }),
}));

jest.mock("fs", () => ({
  existsSync: jest.fn().mockReturnValue(true),
  writeFileSync: jest.fn(),
  mkdirSync: jest.fn(),
}));

jest.mock("./utils/sleep", () => ({
  sleep: jest.fn().mockResolvedValue(undefined),
}));

describe("login", () => {
  let mockPage: jest.Mocked<Page>;
  const originalEnv = process.env;

  beforeEach(() => {
    fs.existsSync(".");

    // Reset environment variables before each test
    process.env = { ...originalEnv };

    // Reset logger mock
    jest.clearAllMocks();

    // Reset all mocks
    jest.resetAllMocks();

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
    loggy.info("skips login when no credentials provided");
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
    loggy.info("skips login when already logged in");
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

    const mockSpanLocator = {
      all: jest.fn().mockResolvedValue([
        {
          innerText: jest.fn().mockResolvedValue("My Account"),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockLocator;
      if (selector === "span") return mockSpanLocator;
      return {} as Locator;
    });

    // Act
    await login(mockPage);

    // Assert
    expect(mockPage.locator).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith("Already logged in");
    expect(mockPage.fill).not.toHaveBeenCalled();
  }, 60000);

  it("performs login successfully", async () => {
    loggy.info("performs login successfully");
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";

    // Mock input elements with login button
    const mockLoginButton = {
      getAttribute: jest.fn().mockImplementation((attr) => {
        if (attr === "type") return "submit";
        if (attr === "value") return "Log In";
        return null;
      }),
      click: jest.fn().mockResolvedValue(null),
    };

    const mockInputLocator = {
      all: jest.fn().mockResolvedValue([mockLoginButton]),
    } as unknown as Locator;

    const mockSpanLocator = {
      all: jest.fn().mockResolvedValue([
        {
          innerText: jest.fn().mockResolvedValue("My Account"),
        },
      ]),
    } as unknown as Locator;

    let times = 0;
    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockInputLocator;
      if (selector === "span") {
        times++;
        if (times === 6) {
          return mockSpanLocator;
        }
      }
      return { all: jest.fn().mockResolvedValue([]) } as unknown as Locator;
    });

    // Act
    await login(mockPage);

    // Assert
    expect(mockPage.fill).toHaveBeenCalledTimes(2);
    expect(mockPage.fill).toHaveBeenCalledWith("input[name='username']", "testuser");
    expect(mockPage.fill).toHaveBeenCalledWith("input[name='password']", "testpass");
    expect(logger.info).toHaveBeenCalledWith("Logging in to Betfair...");
    expect(logger.info).toHaveBeenCalledWith("Successfully logged in to Betfair");
  }, 60000);

  it("handles login failure gracefully", async () => {
    loggy.log("handles login failure gracefully");
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";
    const error = new Error("Login failed");
    mockPage.fill.mockRejectedValue(error);

    // Mock input elements with login button but fail login
    const mockLoginButton = {
      getAttribute: jest.fn().mockImplementation((attr) => {
        if (attr === "type") return "submit";
        if (attr === "value") return "Log In";
        return null;
      }),
      click: jest.fn().mockResolvedValue(null),
    };

    const mockInputLocator = {
      all: jest.fn().mockResolvedValue([mockLoginButton]),
    } as unknown as Locator;

    const mockSpanLocator = {
      all: jest.fn().mockResolvedValue([
        {
          innerText: jest.fn().mockResolvedValue("Another Value"),
        },
      ]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockInputLocator;
      if (selector === "span") return mockSpanLocator;
      return {} as Locator;
    });

    // fs is already mocked at the module level

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledWith({ err: error }, "Failed to login");
  }, 60000);

  it("handles login failure gracefully", async () => {
    loggy.log("handles login failure gracefully");
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";
    const error = new Error("Login failed");
    mockPage.fill.mockRejectedValue(error);

    // Mock input elements with login button but fail login
    const mockLoginButton = {
      getAttribute: jest.fn().mockImplementation((attr) => {
        if (attr === "type") return "submit";
        if (attr === "value") return "Log In";
        return null;
      }),
      click: jest.fn().mockResolvedValue(null),
    };

    const mockLocator = {
      all: jest.fn().mockResolvedValue([mockLoginButton]),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockLocator;
      return {} as Locator;
    });

    // fs is already mocked at the module level

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledWith({ err: error }, "Failed to login");
  });

  it("handles selector wait failure", async () => {
    loggy.log("handles selector wait failure");
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";

    // Create a mock error that matches what's actually thrown in the login function
    const error = new Error("Selector timeout");

    // Mock input elements with login button
    const mockLoginButton = {
      getAttribute: jest.fn().mockImplementation((attr) => {
        if (attr === "type") return "submit";
        if (attr === "value") return "Log In";
        return null;
      }),
      click: jest.fn().mockResolvedValue(null),
    };

    // Mock locator that will cause the login to fail
    const mockInputLocator = {
      all: jest.fn().mockResolvedValue([mockLoginButton]),
    } as unknown as Locator;

    // Mock span locator that returns an error when accessed
    const mockSpanLocator = {
      all: jest.fn().mockRejectedValue(error),
    } as unknown as Locator;

    mockPage.locator.mockImplementation((selector) => {
      if (selector === "input") return mockInputLocator;
      if (selector === "span") return mockSpanLocator;
      return {} as Locator;
    });

    // fs is already mocked at the module level

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledWith({ err: error }, "Failed to login");
  });
});
