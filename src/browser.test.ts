import { setupBrowser, saveCookies, cleanUp } from "./browser";
import * as fs from "fs";
import * as path from "path";
import logger from "./logger";
import { RunContext } from "./interfaces";
import { BrowserContext } from "playwright";
import { mockDeep, DeepMockProxy } from "jest-mock-extended";
import type { Cookie, Browser } from "playwright";
import type { chromium } from "playwright-extra";

jest.mock("./logger");
jest.mock("fs");
jest.mock("path");

let mockClose: jest.Mock;
let mockIsConnected: jest.Mock;
let mockBrowserContext: DeepMockProxy<BrowserContext>;
let mockPage: import("playwright").Page;

let mockCookie: Cookie;
let mockBrowser: Browser;
let mockChromium: typeof chromium;

jest.mock("playwright-extra", () => ({
  get chromium() {
    return mockChromium;
  },
}));
jest.mock("puppeteer-extra-plugin-stealth", () => jest.fn());

describe("browser.ts", () => {
  let runContext: RunContext;
  let cookiesFilePath: string;

  beforeEach(() => {
    jest.clearAllMocks();
    mockClose = jest.fn();
    mockIsConnected = jest.fn();
    mockBrowserContext = mockDeep<BrowserContext>();
    mockPage = {} as unknown as import("playwright").Page;
    mockCookie = {
      name: "cookie",
      value: "abc",
      domain: "example.com",
      path: "/",
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: "Lax" as const,
    };
    mockBrowser = {
      newContext: jest.fn().mockResolvedValue(mockBrowserContext),
      isConnected: mockIsConnected,
      close: mockClose,
    } as unknown as Browser;
    mockChromium = {
      launch: jest.fn().mockResolvedValue(mockBrowser),
      use: jest.fn(),
    } as unknown as typeof chromium;
    runContext = { browser: null, context: null, mainPage: null, upcomingRaces: [], openPages: {} };
    (path.join as jest.Mock).mockReturnValue("/mock/cookies.json");
    cookiesFilePath = "/mock/cookies.json";
  });

  describe("setupBrowser", () => {
    it("launches browser, creates context/page, loads cookies if present", async () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockReturnValue(JSON.stringify([{ ...mockCookie }]));
      mockBrowserContext.newPage.mockResolvedValue(mockPage);

      await setupBrowser(runContext);

      expect(mockChromium.use).toHaveBeenCalled();
      expect(mockChromium.launch).toHaveBeenCalledWith({ headless: true });
      expect(mockBrowser.newContext).toHaveBeenCalled();
      expect(mockBrowserContext.addCookies).toHaveBeenCalledWith([{ ...mockCookie }]);
      expect(mockBrowserContext.newPage).toHaveBeenCalled();
      expect(runContext.browser).toBe(mockBrowser);
      expect(runContext.context).toBe(mockBrowserContext);
      expect(runContext.mainPage).toBe(mockPage);
      expect(logger.info).toHaveBeenCalledWith(
        `Cookies loaded successfully from ${cookiesFilePath}.`,
      );
    });

    it("logs and starts fresh session if no cookies file", async () => {
      (fs.existsSync as jest.Mock).mockReturnValue(false);
      mockBrowserContext.newPage.mockResolvedValue(mockPage);

      await setupBrowser(runContext);
      expect(logger.info).toHaveBeenCalledWith(
        `Cookies file not found at ${cookiesFilePath}. Starting with a fresh session.`,
      );
      expect(mockBrowserContext.addCookies).not.toHaveBeenCalled();
    });

    it("logs error if cookies loading fails", async () => {
      (fs.existsSync as jest.Mock).mockReturnValue(true);
      (fs.readFileSync as jest.Mock).mockImplementation(() => {
        throw new Error("fail");
      });
      mockBrowserContext.newPage.mockResolvedValue(mockPage);

      await setupBrowser(runContext);
      expect(logger.error).toHaveBeenCalledWith(
        `Error loading cookies from ${cookiesFilePath}:`,
        expect.any(Error),
      );
    });
  });

  describe("saveCookies", () => {
    it("writes cookies to file and logs success", async () => {
      mockBrowserContext.cookies.mockResolvedValue([{ ...mockCookie, value: "xyz" }]);
      await saveCookies(mockBrowserContext);
      expect(fs.writeFileSync).toHaveBeenCalledWith(
        cookiesFilePath,
        JSON.stringify([{ ...mockCookie, value: "xyz" }], null, 2),
      );
      expect(logger.info).toHaveBeenCalledWith(`Cookies saved successfully to ${cookiesFilePath}.`);
    });

    it("logs error if writing cookies fails", async () => {
      mockBrowserContext.cookies.mockResolvedValue([{ ...mockCookie, value: "xyz" }]);
      (fs.writeFileSync as jest.Mock).mockImplementation(() => {
        throw new Error("fail-write");
      });
      await saveCookies(mockBrowserContext);
      expect(logger.error).toHaveBeenCalledWith(
        `Error saving cookies to ${cookiesFilePath}:`,
        expect.any(Error),
      );
    });
  });

  describe("cleanUp", () => {
    it("saves cookies and closes browser if connected", async () => {
      runContext = {
        context: mockBrowserContext as unknown as BrowserContext,
        browser: {
          ...mockBrowser,
          isConnected: () => true,
          close: mockClose,
        } as unknown as import("playwright").Browser,
        mainPage: null,
        upcomingRaces: [],
        openPages: {},
      };
      await cleanUp(runContext);
      expect(fs.writeFileSync).toHaveBeenCalled();
      expect(mockClose).toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith("Browser closed.");
    });

    it("logs if browser is already closed", async () => {
      runContext = {
        context: mockBrowserContext as unknown as BrowserContext,
        browser: {
          ...mockBrowser,
          isConnected: () => false,
          close: mockClose,
        } as unknown as import("playwright").Browser,
        mainPage: null,
        upcomingRaces: [],
        openPages: {},
      };
      await cleanUp(runContext);
      expect(logger.info).toHaveBeenCalledWith("Browser was already closed or not initialized.");
    });

    it("does nothing if context is missing", async () => {
      runContext = {
        context: null,
        browser: null,
        mainPage: null,
        upcomingRaces: [],
        openPages: {},
      };
      await cleanUp(runContext);
      expect(fs.writeFileSync).not.toHaveBeenCalled();
      expect(logger.info).toHaveBeenCalledWith("Script is ending. Performing cleanup...");
    });
  });
});
