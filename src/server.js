const express = require("express");
const { config, missing } = require("./config/env");
const storage = require("./services/storage.service");
const webhookRoutes = require("./routes/webhook.routes");
const adminRoutes = require("./routes/admin.routes");
const razorpayRoutes = require("./routes/razorpay.routes");
const cronRoutes = require("./routes/cron.routes");
const logger = require("./utils/logger");

function createApp() {
  const app = express();
  // Keep the raw body: the signature is calculated on the exact bytes Meta sent.
  app.use(
    express.json({
      limit: "1mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.get("/health", async (_req, res) => {
    const database = await storage.healthCheck();
    const ok = Boolean(database);

    res.status(ok ? 200 : 503).json({
      ok,
      checks: {
        database: ok ? "ok" : "unavailable",
      },
    });
  });
  app.use("/webhook", webhookRoutes);
  app.use("/admin", adminRoutes);
  app.use("/razorpay", razorpayRoutes);
  app.use("/cron", cronRoutes);
  app.use((err, _req, res, _next) => {
    logger.error("http error", { path: _req.path, error: err.message });
    console.error(
      "HTTP ERROR",
      _req.method,
      _req.path,
      err.stack || err.message,
    );
    const bad = err.type === "entity.parse.failed" || err.status === 400;
    res.status(bad ? 400 : 500).json({
      error: bad ? "Bad request." : "Server error. Check the Vercel logs.",
    });
  });
  return app;
}

if (require.main === module) {
  const m = missing();

  if (m.length) {
    console.error("Missing in .env: " + m.join(", "));
    process.exit(1);
  }

  async function startServer() {
    try {
      await storage.init();

      createApp().listen(config.port, () =>
        logger.info(`Listening on http://localhost:${config.port}`),
      );
    } catch (error) {
      logger.error("Database initialization failed", {
        error: error.message,
      });
      process.exit(1);
    }
  }

  startServer();
}

const app = createApp();

module.exports = app;
module.exports.createApp = createApp;
