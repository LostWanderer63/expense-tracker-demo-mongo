const { User } = require("../models");
const { round2 } = require("../models/plugins");
const { logError } = require("../utils/logger");

async function getLeaderboard(req, res) {
  try {
    const users = await User.find({})
      .select("name totalExpense")
      .sort({ totalExpense: -1, name: 1 })
      .lean();

    // Names and totals only; never emails.
    const leaderboard = users.map((u) => ({
      id: String(u._id),
      name: u.name,
      totalExpense: round2(u.totalExpense || 0),
    }));

    return res.status(200).json({ leaderboard });
  } catch (err) {
    logError(err, req, "Leaderboard error");
    return res.status(500).json({ message: "Could not load leaderboard" });
  }
}

module.exports = { getLeaderboard };
