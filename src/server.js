import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const { app } = createApp({ seedData: config.seedData });

const server = app.listen(config.port, config.host, () => {
  const baseUrl = `http://${config.host}:${config.port}`;
  console.log(`Subscriber Usage API listening at ${baseUrl}`);
  console.log(`Health check: ${baseUrl}/api/health`);
  console.log(`Dashboard UI: ${baseUrl}/`);
  console.log(`Initial seed data: ${config.seedData ? "enabled" : "disabled"}`);
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down HTTP server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
