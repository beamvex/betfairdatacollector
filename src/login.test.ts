import { Page } from "playwright";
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

    // Create mock page object
    mockPage = {
      locator: jest.fn().mockReturnValue({
        count: jest.fn().mockResolvedValue(1),
        click: jest.fn(),
        fill: jest.fn(),
        waitFor: jest.fn(),
        evaluate: jest.fn(),
        evaluateHandle: jest.fn(),
        evaluateAll: jest.fn(),
        elementHandle: jest.fn(),
        isVisible: jest.fn(),
        isHidden: jest.fn(),
        isEnabled: jest.fn(),
        isDisabled: jest.fn(),
        first: jest.fn(),
        last: jest.fn(),
        nth: jest.fn(),
        locator: jest.fn(),
        getByAltText: jest.fn(),
        getByLabel: jest.fn(),
        getByPlaceholder: jest.fn(),
        getByRole: jest.fn(),
        getByTestId: jest.fn(),
        getByText: jest.fn(),
        getByTitle: jest.fn(),
        filter: jest.fn(),
        all: jest.fn(),
        and: jest.fn(),
        or: jest.fn(),
        frameLocator: jest.fn(),
        allInnerTexts: jest.fn(),
        allTextContents: jest.fn(),
        getAttribute: jest.fn(),
        inputValue: jest.fn(),
        isChecked: jest.fn(),
        isEditable: jest.fn(),
        boundingBox: jest.fn(),
        press: jest.fn(),
        dblclick: jest.fn(),
        dispatchEvent: jest.fn(),
        check: jest.fn(),
        uncheck: jest.fn(),
        setChecked: jest.fn(),
        selectOption: jest.fn(),
        selectText: jest.fn(),
        tap: jest.fn(),
        type: jest.fn(),
        hover: jest.fn(),
        dragTo: jest.fn(),
        screenshot: jest.fn(),
        scrollIntoViewIfNeeded: jest.fn(),
        focus: jest.fn(),
        blur: jest.fn(),
        clear: jest.fn(),
        innerText: jest.fn(),
        innerHTML: jest.fn(),
        textContent: jest.fn(),
        highlight: jest.fn(),
        contentFrame: jest.fn(),
        ariaSnapshot: jest.fn(),
        elementHandles: jest.fn(),
        page: jest.fn(),
        pressSequentially: jest.fn(),
        setInputFiles: jest.fn(),
      }),
      content: jest.fn().mockResolvedValue("<html></html>"),
      screenshot: jest.fn().mockResolvedValue(Buffer.from("")),
      waitForSelector: jest.fn().mockResolvedValue(null),
      fill: jest.fn().mockResolvedValue(null),
      click: jest.fn().mockResolvedValue(null),
      goto: jest.fn(),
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
    mockPage.locator.mockReturnValue({
      count: jest.fn().mockResolvedValue(0),
      click: jest.fn(),
      fill: jest.fn(),
      waitFor: jest.fn(),
      evaluate: jest.fn(),
      evaluateHandle: jest.fn(),
      evaluateAll: jest.fn(),
      elementHandle: jest.fn(),
      isVisible: jest.fn(),
      isHidden: jest.fn(),
      isEnabled: jest.fn(),
      isDisabled: jest.fn(),
      first: jest.fn(),
      last: jest.fn(),
      nth: jest.fn(),
      locator: jest.fn(),
      getByAltText: jest.fn(),
      getByLabel: jest.fn(),
      getByPlaceholder: jest.fn(),
      getByRole: jest.fn(),
      getByTestId: jest.fn(),
      getByText: jest.fn(),
      getByTitle: jest.fn(),
      filter: jest.fn(),
      all: jest.fn(),
      and: jest.fn(),
      or: jest.fn(),
      frameLocator: jest.fn(),
      allInnerTexts: jest.fn(),
      allTextContents: jest.fn(),
      getAttribute: jest.fn(),
      inputValue: jest.fn(),
      isChecked: jest.fn(),
      isEditable: jest.fn(),
      boundingBox: jest.fn(),
      press: jest.fn(),
      dblclick: jest.fn(),
      dispatchEvent: jest.fn(),
      check: jest.fn(),
      uncheck: jest.fn(),
      setChecked: jest.fn(),
      selectOption: jest.fn(),
      selectText: jest.fn(),
      tap: jest.fn(),
      type: jest.fn(),
      hover: jest.fn(),
      dragTo: jest.fn(),
      screenshot: jest.fn(),
      scrollIntoViewIfNeeded: jest.fn(),
      focus: jest.fn(),
      blur: jest.fn(),
      clear: jest.fn(),
      innerText: jest.fn(),
      innerHTML: jest.fn(),
      textContent: jest.fn(),
      highlight: jest.fn(),
      contentFrame: jest.fn(),
      ariaSnapshot: jest.fn(),
      elementHandles: jest.fn(),
      page: jest.fn(),
      pressSequentially: jest.fn(),
      setInputFiles: jest.fn(),
    });

    // Act
    await login(mockPage);

    // Assert
    expect(mockPage.locator).toHaveBeenCalledWith("#ssc-lis");
    expect(logger.info).toHaveBeenCalledWith("Already logged in");
    expect(mockPage.fill).not.toHaveBeenCalled();
  });

  it("performs login successfully", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";

    // Act
    await login(mockPage);

    // Assert
    expect(mockPage.waitForSelector).toHaveBeenCalledWith("#ssc-lis");
    expect(mockPage.fill).toHaveBeenCalledWith("input[name='username']", "testuser");
    expect(mockPage.fill).toHaveBeenCalledWith("input[name='password']", "testpass");
    expect(mockPage.click).toHaveBeenCalledWith("#ssc-lis");
    expect(mockPage.waitForSelector).toHaveBeenCalledWith("a.ssc-depb", { timeout: 5000 });
    expect(logger.info).toHaveBeenCalledWith("Successfully logged in to Betfair");
  });

  it("handles login failure gracefully", async () => {
    // Arrange
    process.env.BETFAIR_USERNAME = "testuser";
    process.env.BETFAIR_PASSWORD = "testpass";
    const error = new Error("Login failed");
    mockPage.fill.mockRejectedValue(error);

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

    // Act
    await login(mockPage);

    // Assert
    expect(logger.error).toHaveBeenCalledWith("Failed to login:", error);
  });
});
