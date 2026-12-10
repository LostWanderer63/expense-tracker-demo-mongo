# Expense Tracker (MongoDB)

MongoDB version of [expense-tracker-demo](https://github.com/LostWanderer63/expense-tracker-demo), which uses MySQL with Sequelize. It has the same features, API, frontend and deployment; only the data layer changed, from Sequelize/MySQL to Mongoose/MongoDB. It also adds **editing an expense**.

## Features

- Sign up and log in (JWT, bcrypt-hashed passwords)
- Add, edit and delete expenses with an optional note; each user sees only their own
- Dashboard (React): category filter, pagination with rows-per-page saved in localStorage, summary cards (total, this month, entries)
- AI category suggestion while typing (Google Gemini)
- Premium membership through Cashfree, with reconciliation for users who paid but closed the tab
- Premium: spending leaderboard, and CSV export uploaded to AWS S3 with a 5-minute signed download link
- Forgot password: one-time reset links emailed through Brevo
- Reports page: daily, weekly, monthly and yearly views, plus dated notes
- winston file logs with rotation, morgan access log, central error handler, graceful shutdown
- Jenkins pipeline and a PM2 deploy script

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js 22, Express 5 |
| Database | MongoDB with Mongoose 9 (local MongoDB or Atlas) |
| Auth | JWT bearer tokens, bcrypt |
| Payments | Cashfree (`cashfree-pg`, sandbox by default) |
| AI | Google Gemini (`@google/genai`) |
| Email | Brevo transactional API |
| Files | AWS S3 (SDK v3) with presigned URLs |
| Frontend | React 19 + Vite 6 dashboard; plain HTML/CSS/JS for login, signup and reports |
| Logging | winston + morgan |

## Project structure

```
index.js                 entry: middleware, routes, error handler, graceful shutdown
config/env.js            all settings, read from .env
config/db.js             Mongoose connection; builds indexes on startup
config/cashfree.js       Cashfree client
models/                  User, Expense, Order, ForgotPasswordRequest, Note
controllers/             user, expense, purchase, premium, password, note
routes/                  /user, /expense, /purchase, /premium, /password, /notes
middleware/              auth (JWT), requirePremium, errorHandler
services/                Gemini, Brevo email, S3
utils/                   logger, CSV builder, ObjectId check
client/                  React dashboard source, built into frontend/dashboard/
frontend/                login, signup, report pages, reset-password script, CSS
scripts/                 deploy.sh (Jenkins), check-syntax.js (CI)
```

## API

🔒 needs a JWT (`Authorization: Bearer <token>`); ⭐ needs premium.

| Method and path | What it does |
|---|---|
| `POST /user/signup` | Create an account. 409 if the email is taken |
| `POST /user/login` | Returns a JWT. 404 unknown email, 401 wrong password |
| `GET /user/me` 🔒 | Current user, including `isPremium`; also settles unpaid orders |
| `GET /expense` 🔒 | All expenses, or `?page=&limit=&category=` for one page plus a summary |
| `POST /expense` 🔒 | Add an expense |
| `PUT /expense/:id` 🔒 | Edit an expense; send only the fields to change. **New in this version** |
| `DELETE /expense/:id` 🔒 | Delete an expense |
| `POST /expense/suggest-category` 🔒 | Gemini suggests a category for a description |
| `GET /expense/download` 🔒⭐ | CSV of all expenses on S3, returns a signed link. Non-premium users get 401 |
| `POST /purchase/premium` 🔒 | Create a Cashfree order |
| `GET /purchase/status/:orderId` 🔒 | Check the payment with Cashfree and upgrade the user if paid |
| `GET /premium/showleaderboard` 🔒⭐ | Users ranked by total spend (names and totals only) |
| `POST /password/forgotpassword` | Email a reset link. Same reply whether or not the email exists |
| `GET /password/resetpassword/:id` | Reset form, or "Link expired" |
| `POST /password/updatepassword/:id` | Set the new password; closes all of the user's open links |
| `GET` / `POST` / `DELETE /notes` 🔒 | Dated notes |

Ids are MongoDB ObjectId strings (`"6b1a3b5b7b21d28646633047"`), sent as `id`. Reset-link ids are UUIDs.

## From MySQL to MongoDB

| MySQL (Sequelize) | MongoDB (Mongoose) |
|---|---|
| Tables `users`, `expenses`, `orders`, `forgot_password_requests`, `notes` | Collections with the same names |
| `INTEGER AUTO_INCREMENT` ids | `ObjectId` (`_id`), sent to the frontend as `id`; reset links keep UUID ids |
| `user_id` foreign keys with `ON DELETE CASCADE` | `userId` field; every query filters by it |
| `DECIMAL(10,2)` amounts | `Number`, rounded to 2 decimals on write and on output |
| `DATEONLY` note dates | `"YYYY-MM-DD"` strings (sorting and range filters still work) |
| `UNIQUE` email and order id | Unique indexes, built on startup |
| `findAndCountAll` with `limit/offset` | `find().skip().limit()` plus `countDocuments()` |
| `SUM` / `COUNT` with `CASE` for the summary | One `aggregate()` with `$group` and `$cond` |
| `sequelize-cli` migrations | None needed; MongoDB has no fixed schema |

### Without transactions

The MySQL version wraps writes in transactions. MongoDB only supports transactions on a replica set, so this version runs on a standalone MongoDB and uses atomic single-document operations instead:

- **Running total:** `$inc` on `users.totalExpense` after each add, edit or delete. If that `$inc` fails, the expense change is undone.
- **Delete:** `findOneAndDelete` returns the document to only one caller, so deleting the same expense twice at once lowers the total once.
- **Edit:** `findOneAndUpdate` returns the old amount atomically, so the total moves by the right amount even with concurrent edits.
- **Payment:** the user is upgraded *before* the order is marked `SUCCESSFUL`. If the process dies in between, the order stays `PENDING` and the next reconcile finishes the job.
- **Reset links:** claimed with one `findOneAndUpdate` (`isActive: true` → `false`), so a link works exactly once.

## How to run

1. Start MongoDB. No local install? Use Docker:
   ```bash
   docker run -d --name mongo -p 27017:27017 mongo:8
   ```
2. Copy `.env.example` to `.env` and set `JWT_SECRET`. For Atlas, put the `mongodb+srv://...` string in `MONGO_URI`.
   Cashfree, Gemini, Brevo and S3 keys are optional. Without them those features reply 503 (or the payment fails), and the rest of the app works.
3. Install and start. `start` and `dev` build the React dashboard first:
   ```bash
   npm install
   npm run dev   # or: npm start
   ```
4. Open http://localhost:3000

`npm run check` runs the CI syntax check, and `npm run build` rebuilds only the dashboard.

## Deployment

`Jenkinsfile` and `scripts/deploy.sh` match the MySQL project's pipeline (install, check, build, PM2 reload, health check). They point at `/home/ec2-user/expense-tracker-mongodb` and the PM2 app `expense-tracker-mongodb`, so both versions can run on the same server. The migration step is gone. Set `MONGO_URI` on the server (for example an Atlas cluster), give Jenkins a sudoers rule for this deploy script, and run the app on a different `PORT` and Nginx location from the MySQL version.
