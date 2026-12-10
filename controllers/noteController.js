const { Note } = require("../models");
const { isObjectId } = require("../utils/ids");
const { logError } = require("../utils/logger");

const NOTE_FIELDS = "noteDate text createdAt";
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LENGTH = 500;

function isValidDate(value) {
  if (!DATE_REGEX.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

async function getNotes(req, res) {
  try {
    const notes = await Note.find({ userId: req.user.id })
      .select(NOTE_FIELDS)
      .sort({ noteDate: 1, _id: 1 });
    return res.status(200).json({ notes });
  } catch (err) {
    logError(err, req, "Get notes error");
    return res.status(500).json({ message: "Could not load notes" });
  }
}

async function addNote(req, res) {
  const noteDate = typeof req.body.noteDate === "string" ? req.body.noteDate : "";
  const text = typeof req.body.text === "string" ? req.body.text.trim() : "";

  if (!isValidDate(noteDate)) {
    return res.status(400).json({ message: "Pick a valid date" });
  }
  if (!text) {
    return res.status(400).json({ message: "Note is required" });
  }
  if (text.length > MAX_LENGTH) {
    return res.status(400).json({ message: `Note must be under ${MAX_LENGTH} characters` });
  }

  try {
    const created = await Note.create({ userId: req.user.id, noteDate, text });
    const note = await Note.findById(created._id).select(NOTE_FIELDS);
    return res.status(201).json({ message: "Note added", note });
  } catch (err) {
    logError(err, req, "Add note error");
    return res.status(500).json({ message: "Could not add note" });
  }
}

async function deleteNote(req, res) {
  const { id } = req.params;
  if (!isObjectId(id)) {
    return res.status(400).json({ message: "Invalid note id" });
  }

  try {
    const { deletedCount } = await Note.deleteOne({ _id: id, userId: req.user.id });
    if (!deletedCount) return res.status(404).json({ message: "Note not found" });
    return res.status(200).json({ message: "Note deleted" });
  } catch (err) {
    logError(err, req, "Delete note error");
    return res.status(500).json({ message: "Could not delete note" });
  }
}

module.exports = { getNotes, addNote, deleteNote };
