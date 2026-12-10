const mongoose = require("mongoose");
const { toJSONOptions } = require("./plugins");

// One document per Cashfree checkout attempt.
const orderSchema = new mongoose.Schema(
  {
    orderId: { type: String, required: true, unique: true, maxlength: 64 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    amount: { type: Number, required: true },
    status: {
      type: String,
      enum: ["PENDING", "SUCCESSFUL", "FAILED"],
      default: "PENDING",
    },
    paymentSessionId: { type: String },
  },
  {
    collection: "orders",
    timestamps: true,
    toJSON: toJSONOptions(),
  }
);

orderSchema.index({ userId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model("Order", orderSchema);
