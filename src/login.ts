import { Locator, Page } from "playwright";
import logger from "./logger";
import * as fs from "fs";
import { sleep } from "./utils/sleep";

const loggy = console;

export async function login(page: Page): Promise<void> {
  const username = process.env.BETFAIR_USERNAME;
  const password = process.env.BETFAIR_PASSWORD;

  loggy.info("Logging in to Betfair");

  if (!username || !password) {
    logger.info("No login credentials provided, continuing as guest");
    return;
  }

  loggy.info("Username: " + username);
  loggy.info("Password: " + password);

  let loggedIn = false;
  let loginButton: Locator | undefined = undefined;

  for (let loginAttempts = 0; loginAttempts < 5; loginAttempts++) {
    try {
      loggedIn = await isLoggedIn(page);
      loggy.info("Logged in: " + loggedIn);
      if (loggedIn) {
        logger.info("Already logged in");
        return;
      }

      for (let i = 0; i < 5; i++) {
        const inputs = await page.locator("input").all();
        for (const input of inputs) {
          const type = await input.getAttribute("type");
          const value = await input.getAttribute("value");
          if (type === "submit" && value === "Log In") {
            loginButton = input;
            break;
          }
        }
        // found login button lets login then
        if (loginButton) {
          break;
        }
        await sleep(1000);
      }

      // Check if already logged in by looking for login button
      if (loginButton === undefined) {
        logger.info("Already logged in");
        return;
      }

      logger.info("Logging in to Betfair...");

      // Wait for and fill login form
      logger.info("Filling login form");
      await page.fill("input[name='username']", username);
      logger.info("Filling password");
      await page.fill("input[name='password']", password);

      // Submit form
      logger.info("Submitting form");
      await loginButton.click();

      // Check if logged in
      loggedIn = await isLoggedIn(page);

      if (!loggedIn) {
        logger.info("Failed to log in to Betfair");
        throw new Error("Failed to log in to Betfair");
      }

      logger.info("Successfully logged in to Betfair");
    } catch (error) {
      logger.error({ err: error }, "Failed to login");
      loggy.error({ err: error }, "Failed to login");
      // Continue execution even if login failsif

      // save html to file
      const html = await page.content();
      if (!fs.existsSync("failures")) {
        fs.mkdirSync("failures");
      }
      fs.writeFileSync(`failures/login-failure-${Date.now()}.html`, html);

      // Take a screenshot after failed login
      await page.screenshot({ path: `failures/login-failure-${Date.now()}.png` });
    }
    if (loggedIn) {
      return;
    }
  }
}

async function isLoggedIn(page: Page) {
  let loggedIn = false;
  logger.info("Checking if logged in");
  loggy.info("Checking if logged in");
  for (let i = 0; i < 5; i++) {
    const spans = await page.locator("span").all();
    loggy.info("got the spans mate");
    for (const span of spans) {
      const innerText = await span.innerText();
      if (innerText === "My Account") {
        loggedIn = true;
        break;
      }
    }
    if (loggedIn) {
      break;
    }
    logger.info("Not logged in yet");
    await sleep(1000);
  }
  return loggedIn;
}
