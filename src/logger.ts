import pino from "pino";

export const loggy = console;

// Create a logger with appropriate configuration based on environment
const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  transport:
    process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test"
      ? {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "HH:MM:ss", ignore: "pid,hostname" },
        }
      : undefined,
  // In test environment, disable actual logging to keep test output clean
  enabled: process.env.NODE_ENV !== "test",
});

export default logger;
