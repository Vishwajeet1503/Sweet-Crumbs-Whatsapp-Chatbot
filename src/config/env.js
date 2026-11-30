require("dotenv").config();

const bool = (v, d) =>
  v === undefined || v === "" ? d : String(v).toLowerCase() === "true";

const config = {
  port: Number(process.env.PORT || 3000),
  metaToken: process.env.META_ACCESS_TOKEN || "",
  phoneNumberId: process.env.PHONE_NUMBER_ID || "",
  verifyToken: process.env.VERIFY_TOKEN || "",
  adminApiKey: process.env.ADMIN_API_KEY || "",
  businessName: process.env.BUSINESS_NAME || "Sweet Crumbs",
  shop: {
    address: (process.env.SHOP_ADDRESS || "").trim(),
    mapLink: (process.env.SHOP_MAP_LINK || "").trim(),
    hours: (process.env.SHOP_HOURS || "").trim(),
  },
  ownerPhone: (() => {
    const d = String(process.env.OWNER_PHONE || "").replace(/\D/g, "");
    return d.length === 10 ? "91" + d : d;
  })(),
  cronSecret: process.env.CRON_SECRET || "",
  tzOffsetMin: Number(process.env.TZ_OFFSET_MIN || 330), // 330 = India (UTC+5:30)
  appSecret: process.env.APP_SECRET || "",
  graphVersion: process.env.GRAPH_API_VERSION || "v25.0",
  requireSignature: bool(process.env.REQUIRE_SIGNATURE, true),
  llm: {
    provider: (process.env.LLM_PROVIDER || "mock").toLowerCase(),
    apiKey: process.env.LLM_API_KEY || "",
    model: process.env.LLM_MODEL || "",
    baseUrl: (process.env.LLM_BASE_URL || "").replace(/\/$/, ""),
  },
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || "",
    keySecret: process.env.RAZORPAY_KEY_SECRET || "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || "",
  },
  dbPath: process.env.DB_PATH || "./data/chatbot.db",
  databaseUrl: process.env.DATABASE_URL || "",
};

function missing() {
  const m = [];
  if (!config.metaToken) m.push("META_ACCESS_TOKEN");
  if (!config.phoneNumberId) m.push("PHONE_NUMBER_ID");
  if (!config.verifyToken) m.push("VERIFY_TOKEN");
  if (!config.adminApiKey) m.push("ADMIN_API_KEY");
  if (config.requireSignature && !config.appSecret) m.push("APP_SECRET");
  if (process.env.NODE_ENV === "production" && !config.requireSignature) {
    m.push("REQUIRE_SIGNATURE must be true in production");
  }
  return m;
}

module.exports = { config, missing };
