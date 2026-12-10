const mongoose = require("mongoose");
const { v4: uuidv4 } = require("uuid");
const { toJSONOptions } = require("./plugins");

// One-time password reset link. The _id is a random UUID (not an ObjectId),
// so links can't be guessed from the creation time.
const forgotPasswordRequestSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => uuidv4() },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "forgot_password_requests",
    timestamps: true,
    toJSON: toJSONOptions(),
  }
);

forgotPasswordRequestSchema.index({ userId: 1, isActive: 1 });

module.exports = mongoose.model("ForgotPasswordRequest", forgotPasswordRequestSchema);
