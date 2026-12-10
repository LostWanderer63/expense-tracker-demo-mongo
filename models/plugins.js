// Shared schema options so every model sends the same JSON shape as the MySQL
// version: an `id` string instead of `_id`, and no `__v` version key.
function toJSONOptions() {
  return {
    versionKey: false,
    transform: (doc, ret) => {
      ret.id = String(ret._id);
      delete ret._id;
      delete ret.__v;
      return ret;
    },
  };
}

function round2(value) {
  return Math.round(Number(value) * 100) / 100;
}

module.exports = { toJSONOptions, round2 };
