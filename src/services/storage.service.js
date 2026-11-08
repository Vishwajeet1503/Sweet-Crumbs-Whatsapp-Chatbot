
const driver =
  process.env.DB_DRIVER ||
  (process.env.NODE_ENV === "production" ? "postgres" : "sqlite");

if (driver === "postgres") {
  module.exports = require("./postgres.storage");
} else {
  module.exports = require("./sqlite.storage");
}
