const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { User } = require("../models");
const env = require("../config/env");
const { isObjectId } = require("../utils/ids");
const { logError } = require("../utils/logger");
const { reconcilePendingOrders } = require("./purchaseController");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DUPLICATE_KEY = 11000;

// Text fields from the request body; anything that isn't a string counts as empty
// (String({}) would otherwise turn an object into "[object Object]").
function text(value) {
  return typeof value === "string" ? value : "";
}

async function signup(req, res) {
  try {
    const name = text(req.body.name).trim();
    const email = text(req.body.email).trim().toLowerCase();
    const password = text(req.body.password);

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email and password are required" });
    }
    if (name.length > 100) {
      return res.status(400).json({ message: "Name must be under 100 characters" });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 255) {
      return res.status(400).json({ message: "Invalid email" });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const existing = await User.exists({ email });
    if (existing) {
      return res.status(409).json({ message: "User already exists" });
    }

    const hashed = await bcrypt.hash(password, env.bcryptSaltRounds);
    const user = await User.create({ name, email, password: hashed });

    return res.status(201).json({
      message: "User created successfully",
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    // Two signups with the same email at once: the unique index rejects the second.
    if (err.code === DUPLICATE_KEY) {
      return res.status(409).json({ message: "User already exists" });
    }
    logError(err, req, "Signup error");
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
}

async function login(req, res) {
  try {
    const email = text(req.body.email).trim().toLowerCase();
    const password = text(req.body.password);

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      return res.status(401).json({ message: "User not authorized" });
    }

    const token = jwt.sign({ userId: user.id, name: user.name }, env.jwt.secret, {
      expiresIn: env.jwt.expiresIn,
    });

    return res.status(200).json({
      message: "User login successful",
      token,
      user: { id: user.id, name: user.name, email: user.email },
    });
  } catch (err) {
    logError(err, req, "Login error");
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
}

async function getMe(req, res) {
  try {
    const user = isObjectId(req.user.id) ? await User.findById(req.user.id) : null;
    if (!user) return res.status(404).json({ message: "User not found" });
    // Picks up a payment whose redirect back to the app never happened.
    const isPremium = Boolean(user.isPremium) || (await reconcilePendingOrders(user._id));
    return res.status(200).json({
      user: { id: user.id, name: user.name, email: user.email, isPremium },
    });
  } catch (err) {
    logError(err, req, "Get me error");
    return res.status(500).json({ message: "Something went wrong. Please try again." });
  }
}

module.exports = { signup, login, getMe };
