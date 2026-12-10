const mongoose = require("mongoose");
const { toJSONOptions, round2 } = require("./plugins");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 255,
      unique: true,
    },
    // bcrypt hash. Left out of query results unless asked for with .select("+password").
    password: { type: String, required: true, select: false },
    isPremium: { type: Boolean, default: false },
    // Running total of the user's expenses, kept up to date with $inc on every
    // add/edit/delete, so the leaderboard is one sorted query instead of an aggregation.
    totalExpense: { type: Number, default: 0, get: round2 },
  },
  {
    collection: "users",
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: { ...toJSONOptions(), getters: true },
  }
);

userSchema.index({ totalExpense: -1, name: 1 });

module.exports = mongoose.model("User", userSchema);
