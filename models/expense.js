const mongoose = require('mongoose');

const CATEGORIES = ['fuel', 'food', 'electricity', 'Movie'];

const expenseSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: [true, 'amount is required'],
      min: [0, 'amount must be 0 or more'],
      set: (value) => Math.round(value * 100) / 100,
    },
    description: {
      type: String,
      required: [true, 'description is required'],
      trim: true,
    },
    category: {
      type: String,
      required: [true, 'category is required'],
      enum: { values: CATEGORIES, message: `category must be one of: ${CATEGORIES.join(', ')}` },
    },
  },
  {
    timestamps: true,
    versionKey: false,
    collection: 'expenses',
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        delete ret._id;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('Expense', expenseSchema);
