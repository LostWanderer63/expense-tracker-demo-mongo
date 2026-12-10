const mongoose = require("mongoose");
const { toJSONOptions } = require("./plugins");

const CATEGORIES = [
  "Food",
  "Petrol",
  "Salary",
  "Shopping",
  "Bills",
  "Travel",
  "Entertainment",
  "Health",
  "Other",
];

const expenseSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    // Rupees, rounded to 2 decimals by the controller before saving.
    amount: { type: Number, required: true, min: 0.01, max: 99999999.99 },
    description: { type: String, required: true, trim: true, maxlength: 255 },
    category: { type: String, required: true, enum: CATEGORIES },
    note: { type: String, default: null, maxlength: 255 },
  },
  {
    collection: "expenses",
    timestamps: true,
    toJSON: toJSONOptions(),
  }
);

// The dashboard lists a user's expenses newest first, optionally by category.
expenseSchema.index({ userId: 1, createdAt: -1, _id: -1 });
expenseSchema.index({ userId: 1, category: 1, createdAt: -1, _id: -1 });

module.exports = mongoose.model("Expense", expenseSchema);
module.exports.CATEGORIES = CATEGORIES;
