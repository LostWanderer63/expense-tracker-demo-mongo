const mongoose = require("mongoose");
const { User, Expense } = require("../models");
const { CATEGORIES } = require("../models/Expense");
const { round2 } = require("../models/plugins");
const geminiCategorizer = require("../services/geminiCategorizer");
const s3Service = require("../services/s3Service");
const { toCsv } = require("../utils/csv");
const { isObjectId } = require("../utils/ids");
const { logError } = require("../utils/logger");

const EXPENSE_FIELDS = "amount description category note createdAt";
const NEWEST_FIRST = { createdAt: -1, _id: -1 };

const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 50;
const MAX_AMOUNT = 99999999.99;

function startOfMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

// Count, total and this month's total for one user, in a single aggregation.
async function getSummary(userId) {
  const [row] = await Expense.aggregate([
    { $match: { userId } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        total: { $sum: "$amount" },
        thisMonth: {
          $sum: { $cond: [{ $gte: ["$createdAt", startOfMonth()] }, "$amount", 0] },
        },
      },
    },
  ]);
  return {
    count: row ? row.count : 0,
    total: row ? round2(row.total) : 0,
    thisMonth: row ? round2(row.thisMonth) : 0,
  };
}

// GET /expense                 -> all expenses (used by the reports page)
// GET /expense?page=2&limit=10 -> one page, plus pagination info and summary
// Optional &category=Food filters the page.
async function getExpenses(req, res) {
  try {
    const userId = req.user.id;

    if (req.query.page === undefined) {
      const expenses = await Expense.find({ userId }).select(EXPENSE_FIELDS).sort(NEWEST_FIRST);
      return res.status(200).json({ expenses });
    }

    const page = Number(req.query.page);
    const limit = req.query.limit === undefined ? DEFAULT_PAGE_SIZE : Number(req.query.limit);
    if (!Number.isInteger(page) || page < 1) {
      return res.status(400).json({ message: "page must be a positive whole number" });
    }
    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      return res.status(400).json({ message: `limit must be between 1 and ${MAX_PAGE_SIZE}` });
    }

    const category = req.query.category;
    if (category !== undefined && category !== "" && !CATEGORIES.includes(category)) {
      return res.status(400).json({ message: "Invalid category" });
    }

    const filter = { userId };
    if (category) filter.category = category;

    const [rows, total, summary] = await Promise.all([
      Expense.find(filter)
        .select(EXPENSE_FIELDS)
        .sort(NEWEST_FIRST)
        .skip((page - 1) * limit)
        .limit(limit),
      Expense.countDocuments(filter),
      // aggregate() skips schema casting, so pass a real ObjectId.
      getSummary(new mongoose.Types.ObjectId(userId)),
    ]);

    return res.status(200).json({
      expenses: rows,
      pagination: {
        page,
        limit,
        total,
        lastPage: Math.max(1, Math.ceil(total / limit)),
      },
      summary,
    });
  } catch (err) {
    logError(err, req, "Get expenses error");
    return res.status(500).json({ message: "Could not load expenses" });
  }
}

/**
 * Checks the fields of an add (all required) or an edit (only the ones sent).
 * Returns { error } or { values } with cleaned-up values.
 */
function readExpenseFields(body, { partial = false } = {}) {
  const values = {};
  const has = (key) => body[key] !== undefined;

  if (!partial || has("amount")) {
    // Only a number or numeric text: Number(true) is 1 and Number([5]) is 5.
    const raw = body.amount;
    const amount = typeof raw === "number" || (typeof raw === "string" && raw.trim() !== "") ? Number(raw) : NaN;
    // Checked after rounding, so 0.004 (which would be saved as 0) is refused.
    if (!Number.isFinite(amount) || round2(amount) <= 0) {
      return { error: "Amount must be a positive number" };
    }
    if (amount > MAX_AMOUNT) return { error: "Amount is too large" };
    values.amount = round2(amount);
  }

  if (!partial || has("description")) {
    const description = typeof body.description === "string" ? body.description.trim() : "";
    if (!description) return { error: "Description is required" };
    if (description.length > 255) return { error: "Description must be under 255 characters" };
    values.description = description;
  }

  if (!partial || has("category")) {
    if (!CATEGORIES.includes(body.category)) return { error: "Invalid category" };
    values.category = body.category;
  }

  if (!partial || has("note")) {
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (note.length > 255) return { error: "Note must be under 255 characters" };
    values.note = note || null;
  }

  if (partial && Object.keys(values).length === 0) {
    return { error: "Nothing to update" };
  }
  return { values };
}

function addToTotal(userId, amount) {
  return User.updateOne({ _id: userId }, { $inc: { totalExpense: amount } });
}

async function addExpense(req, res) {
  try {
    const { error, values } = readExpenseFields(req.body);
    if (error) return res.status(400).json({ message: error });

    const created = await Expense.create({ userId: req.user.id, ...values });
    try {
      await addToTotal(req.user.id, values.amount);
    } catch (err) {
      // No transaction (standalone MongoDB), so undo the insert by hand to keep
      // the expense list and the running total in step.
      await Expense.deleteOne({ _id: created._id }).catch(() => {});
      throw err;
    }

    const expense = await Expense.findById(created._id).select(EXPENSE_FIELDS);
    return res.status(201).json({ message: "Expense added", expense });
  } catch (err) {
    logError(err, req, "Add expense error");
    return res.status(500).json({ message: "Could not add expense" });
  }
}

// PUT /expense/:id: change any of amount, description, category, note.
async function updateExpense(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(400).json({ message: "Invalid expense id" });
    }

    const { error, values } = readExpenseFields(req.body, { partial: true });
    if (error) return res.status(400).json({ message: error });

    // Atomic read-and-write: returns the document as it was before this update,
    // so the change to the total is right even if two edits arrive at once.
    const before = await Expense.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { $set: values },
      { returnDocument: "before", runValidators: true }
    );
    if (!before) return res.status(404).json({ message: "Expense not found" });

    if (values.amount !== undefined) {
      const difference = round2(values.amount - before.amount);
      if (difference !== 0) {
        try {
          await addToTotal(req.user.id, difference);
        } catch (err) {
          // Put back every field this request changed, not just the amount.
          const previous = Object.fromEntries(Object.keys(values).map((key) => [key, before[key]]));
          await Expense.updateOne({ _id: id }, { $set: previous }).catch(() => {});
          throw err;
        }
      }
    }

    const expense = await Expense.findById(id).select(EXPENSE_FIELDS);
    return res.status(200).json({ message: "Expense updated", expense });
  } catch (err) {
    logError(err, req, "Update expense error");
    return res.status(500).json({ message: "Could not update expense" });
  }
}

async function deleteExpense(req, res) {
  try {
    const { id } = req.params;
    if (!isObjectId(id)) {
      return res.status(400).json({ message: "Invalid expense id" });
    }

    // Atomic: if the same expense is deleted twice at once, only one call gets
    // the document back, so the total is only reduced once.
    const expense = await Expense.findOneAndDelete({ _id: id, userId: req.user.id });
    if (!expense) return res.status(404).json({ message: "Expense not found" });

    try {
      await addToTotal(req.user.id, -expense.amount);
    } catch (err) {
      await Expense.collection.insertOne(expense.toObject()).catch(() => {});
      throw err;
    }

    return res.status(200).json({ message: "Expense deleted" });
  } catch (err) {
    logError(err, req, "Delete expense error");
    return res.status(500).json({ message: "Could not delete expense" });
  }
}

async function suggestCategory(req, res) {
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";

  if (!description) {
    return res.status(400).json({ message: "Description is required" });
  }
  if (description.length > 255) {
    return res.status(400).json({ message: "Description must be under 255 characters" });
  }
  if (!geminiCategorizer.isConfigured()) {
    return res.status(503).json({ message: "AI suggestions are not configured" });
  }

  try {
    const category = await geminiCategorizer.suggestCategory(description, CATEGORIES);
    if (!category) {
      return res.status(502).json({ message: "Could not suggest a category" });
    }
    return res.status(200).json({ category });
  } catch (err) {
    logError(err, req, "Suggest category error");
    return res.status(502).json({ message: "Could not suggest a category" });
  }
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function formatDateTime(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// GET /expense/download (premium only): builds a CSV of all the user's
// expenses, stores it in S3 and returns a short-lived download link.
async function downloadExpenses(req, res) {
  if (!s3Service.isConfigured()) {
    return res.status(503).json({ message: "File downloads are not configured" });
  }

  try {
    const expenses = await Expense.find({ userId: req.user.id })
      .select(EXPENSE_FIELDS)
      .sort(NEWEST_FIRST)
      .lean();

    const total = round2(expenses.reduce((sum, e) => sum + Number(e.amount), 0));
    const csv = toCsv([
      ["Date", "Description", "Category", "Note", "Amount"],
      ...expenses.map((e) => [
        formatDateTime(e.createdAt),
        e.description,
        e.category,
        e.note || "",
        Number(e.amount).toFixed(2),
      ]),
      [],
      ["Total", "", "", "", total.toFixed(2)],
    ]);

    const now = new Date();
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const fileName = `expenses-${stamp}.csv`;

    const fileUrl = await s3Service.uploadAndGetUrl({
      key: `expense-reports/user-${req.user.id}/${fileName}`,
      body: csv,
      contentType: "text/csv; charset=utf-8",
      downloadName: fileName,
    });

    return res.status(200).json({ fileUrl, fileName, count: expenses.length });
  } catch (err) {
    logError(err, req, "Download expenses error");
    return res.status(500).json({ message: "Could not create the download. Please try again." });
  }
}

module.exports = {
  getExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
  suggestCategory,
  downloadExpenses,
  CATEGORIES,
};
