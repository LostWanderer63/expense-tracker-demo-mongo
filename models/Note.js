const mongoose = require("mongoose");
const { toJSONOptions } = require("./plugins");

const noteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Stored as "YYYY-MM-DD" text, like MySQL's DATEONLY: no time zone shifts,
    // and text order is date order, so range filters and sorting just work.
    noteDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    text: { type: String, required: true, trim: true, maxlength: 500 },
  },
  {
    collection: "notes",
    timestamps: true,
    toJSON: toJSONOptions(),
  }
);

noteSchema.index({ userId: 1, noteDate: 1, _id: 1 });

module.exports = mongoose.model("Note", noteSchema);
