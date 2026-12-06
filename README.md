# Expense Tracker (MongoDB)

Expense Tracker with an HTML/Bootstrap frontend and a Node.js + Express + MongoDB (Mongoose) backend.

This is the MongoDB version of [expense-tracker](https://github.com/LostWanderer63/expense-tracker), which used MySQL with Sequelize. The frontend, the API routes and the features are the same.

## Features

- Add an expense (amount, description, category), saved to the `expenses` collection
- Expenses load from the database on page refresh
- Delete an expense
- Edit an expense (loads it into the form; submit sends a `PUT` update)

## Project Structure

```
app.js                          # Express server entry point
util/database.js                # Mongoose connection
models/expense.js               # Expense model -> `expenses` collection
controllers/expenseController.js
routes/expenseRoutes.js         # /expenses routes
public/                         # Frontend (index.html, css, js)
```

## API

| Method | Route           | Description        |
|--------|-----------------|--------------------|
| GET    | `/expenses`     | List all expenses, oldest first |
| POST   | `/expenses`     | Create an expense  |
| PUT    | `/expenses/:id` | Update an expense. Fields left out keep their value |
| DELETE | `/expenses/:id` | Delete an expense  |

An expense looks like this:

```json
{
  "id": "6b159b10002e98d9b80fff30",
  "amount": 12.5,
  "description": "Petrol",
  "category": "fuel",
  "createdAt": "2026-12-06T17:27:44.143Z",
  "updatedAt": "2026-12-06T17:27:44.143Z"
}
```

Invalid input gets a `400` with a message, and an unknown id gets a `404`.

## From MySQL to MongoDB

| MySQL (Sequelize) | MongoDB (Mongoose) |
|---|---|
| `expenses` table | `expenses` collection |
| `id` INTEGER, auto increment | `_id` ObjectId, sent to the frontend as `id` |
| `amount` DECIMAL(10, 2), min 0 | `amount` Number, min 0, rounded to 2 decimals |
| `description` STRING, not empty | `description` String, required, trimmed |
| `category` STRING, one of fuel, food, electricity, Movie | `category` String, `enum` of the same values |
| `createdAt`, `updatedAt` | `createdAt`, `updatedAt` (`timestamps: true`) |
| `sequelize.sync()` creates the table | MongoDB creates the collection on the first insert |
| `findAll`, `create`, `findByPk` + `update`, `destroy` | `find`, `create`, `findById` + `save`, `findByIdAndDelete` |

## How to Run

1. Start MongoDB. No local install? Use Docker:
   ```bash
   docker run -d --name mongo -p 27017:27017 mongo:8
   ```
2. Copy `.env.example` to `.env`. For Atlas, paste the `mongodb+srv://...` string into `MONGO_URI`.
3. Install and start:
   ```bash
   npm install
   npm run dev   # or: npm start
   ```
4. Open http://localhost:3000
