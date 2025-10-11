const crypto = require("crypto");

function hashString(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

module.exports = { hashString };
