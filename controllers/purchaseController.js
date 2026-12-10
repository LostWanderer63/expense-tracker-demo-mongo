const crypto = require("crypto");
const { User, Order } = require("../models");
const env = require("../config/env");
const { cashfree, environment, CFEnvironment } = require("../config/cashfree");
const { isObjectId } = require("../utils/ids");
const { logError } = require("../utils/logger");

const PREMIUM_PRICE = env.premiumPrice;

function cashfreeError(err) {
  return err.response?.data?.message || err.message;
}

// Cashfree order ids: max 45 characters (letters, digits, - and _). A full
// ObjectId is 24 characters, so only its last 8 go in; the timestamp and random
// suffix keep the id unique, and the order document stores the full userId.
function newOrderId(userId) {
  return `order_${String(userId).slice(-8)}_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
}

async function createPremiumOrder(req, res) {
  try {
    const user = isObjectId(req.user.id) ? await User.findById(req.user.id) : null;
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.isPremium || (await reconcilePendingOrders(user._id))) {
      return res.status(400).json({ message: "You are already a premium member" });
    }

    const orderId = newOrderId(user._id);

    const { data } = await cashfree.PGCreateOrder({
      order_id: orderId,
      order_amount: PREMIUM_PRICE,
      order_currency: "INR",
      customer_details: {
        customer_id: `user_${user.id}`,
        customer_name: user.name,
        customer_email: user.email,
        customer_phone: "9999999999",
      },
      order_meta: {
        return_url: `${env.appUrl}/dashboard/expense.html?order_id=${orderId}`,
      },
      order_note: "Premium membership",
    });

    await Order.create({
      orderId,
      userId: user._id,
      amount: PREMIUM_PRICE,
      status: "PENDING",
      paymentSessionId: data.payment_session_id,
    });

    return res.status(201).json({
      orderId,
      paymentSessionId: data.payment_session_id,
      amount: PREMIUM_PRICE,
      mode: environment === CFEnvironment.PRODUCTION ? "production" : "sandbox",
    });
  } catch (err) {
    logError(err, req, `Create order error: ${cashfreeError(err)}`);
    return res.status(500).json({ message: "Could not start payment. Please try again." });
  }
}

// Asks Cashfree how a PENDING order went and saves the result.
// With an empty payment list the order counts as FAILED, unless `graceMs` says
// the customer may still be on the checkout page.
async function syncOrder(order, { graceMs = 0 } = {}) {
  const { data: payments } = await cashfree.PGOrderFetchPayments(order.orderId);

  let status;
  if (payments.some((p) => p.payment_status === "SUCCESS")) status = "SUCCESSFUL";
  else if (payments.some((p) => p.payment_status === "PENDING")) status = "PENDING";
  else if (Date.now() - new Date(order.createdAt).getTime() < graceMs) status = "PENDING";
  else status = "FAILED";

  if (status !== "PENDING") {
    // No transaction, so the order of these writes matters: upgrade the user
    // first, then close the order. If the process dies in between, the order is
    // still PENDING and the next reconcile finishes the job. The other order
    // could leave a paid order marked SUCCESSFUL with the user never upgraded.
    if (status === "SUCCESSFUL") {
      await User.updateOne({ _id: order.userId }, { $set: { isPremium: true } });
    }
    await Order.updateOne({ _id: order._id, status: "PENDING" }, { $set: { status } });
  }
  return status;
}

const RECONCILE_GRACE_MS = 30 * 60 * 1000;
const RECONCILE_LIMIT = 5;

// Settles a user's open orders, e.g. someone who paid but closed the tab before
// Cashfree redirected back. Returns true if one of them turned out to be paid.
async function reconcilePendingOrders(userId) {
  const orders = await Order.find({ userId, status: "PENDING" })
    .sort({ createdAt: -1 })
    .limit(RECONCILE_LIMIT);
  let paid = false;
  for (const order of orders) {
    try {
      if ((await syncOrder(order, { graceMs: RECONCILE_GRACE_MS })) === "SUCCESSFUL") paid = true;
    } catch (err) {
      logError(err, null, `Reconcile order ${order.orderId} error: ${cashfreeError(err)}`, "warn");
    }
  }
  return paid;
}

async function getOrderStatus(req, res) {
  const orderId = String(req.params.orderId);

  try {
    const order = await Order.findOne({ orderId, userId: req.user.id });
    if (!order) return res.status(404).json({ message: "Order not found" });

    if (order.status !== "PENDING") {
      return res.status(200).json({ orderId, status: order.status });
    }

    const status = await syncOrder(order);
    return res.status(200).json({ orderId, status });
  } catch (err) {
    logError(err, req, `Order status error: ${cashfreeError(err)}`);
    return res.status(500).json({ message: "Could not verify payment" });
  }
}

module.exports = { createPremiumOrder, getOrderStatus, reconcilePendingOrders };
