const router = require("express").Router();
const crypto = require("crypto");
const { config } = require("../config/env");
const storage = require("../services/storage.service");
const orderStatus = require("../services/orderstatus.service");

// Razorpay signs the exact bytes it sends: HMAC-SHA256 with the webhook secret, hex encoded.
function validSignature(raw, signature, secret) {
  if (!raw || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(String(signature));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.post("/webhook", async (req, res) => {
  const secret = config.razorpay.webhookSecret;
  if (!secret) return res.status(503).json({ error: "Razorpay webhook secret is not set." });
  if (!validSignature(req.rawBody, req.get("x-razorpay-signature"), secret)) return res.sendStatus(401);

  try {
    const body = req.body || {};
    if (body.event !== "payment_link.paid") return res.json({ ok: true, ignored: body.event || "unknown" });

    const link = (body.payload && body.payload.payment_link && body.payload.payment_link.entity) || {};
    const pay = (body.payload && body.payload.payment && body.payload.payment.entity) || {};
    const m = String(link.reference_id || "").match(/^(O-\d+)/i) || String((link.notes && link.notes.order_id) || "").match(/^(O-\d+)/i);
    const order = m ? await storage.getOrder(m[1].toUpperCase()) : null;
    if (!order) return res.json({ ok: true, ignored: "order_not_found" }); // 200: retrying would never help

    const paidPaise = Number(link.amount_paid || pay.amount || 0);
    if (paidPaise !== Number(order.total) * 100) {
      // Never mark an order paid for the wrong amount: flag it for the owner instead.
      await storage.addNotification({
        type: "payment_mismatch",
        refId: String(pay.id || link.id || order.order_id),
        title: `Check payment for ${order.order_id}`,
        body: `Razorpay reports Rs ${paidPaise / 100}, order total is Rs ${order.total}. Order NOT marked paid.`,
      });
      return res.json({ ok: true, ignored: "amount_mismatch" });
    }

    if (order.payment_status === "Paid") return res.json({ ok: true, ignored: "already_paid" });
    const updated = await storage.setOrderField(order.order_id, "payment_status", "Paid");
    await storage.addNotification({
      type: "payment",
      refId: String(pay.id || link.id || order.order_id), // unique: a retried webhook adds nothing
      title: `Payment received for ${order.order_id}`,
      body: `${order.name} paid Rs ${order.total}`,
    });
    const customer = await orderStatus.notifyCustomer("paid", updated);
    res.json({ ok: true, order: order.order_id, customerNotified: customer });
  } catch (e) {
    console.error("RAZORPAY WEBHOOK ERROR", e.message);
    res.sendStatus(500); // Razorpay will retry
  }
});

module.exports = router;
module.exports.validSignature = validSignature;