// A MongoDB ObjectId sent as text: exactly 24 hex characters.
// (mongoose.isValidObjectId also accepts any 12-character string, so it isn't strict enough.)
function isObjectId(value) {
  return typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value);
}

module.exports = { isObjectId };
