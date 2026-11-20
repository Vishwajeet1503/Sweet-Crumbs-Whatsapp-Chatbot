const { config } = require("../config/env");

// Creates a Razorpay payment link. Amount is in PAISE (rupees x 100).
async function createPaymentLink(order, fetchImpl = fetch) {
  const { keyId, keySecret } = config.razorpay;
  if (!keyId || !keySecret) {
    // Fake links are allowed only in test/development; never send them to real customers in production.
    if (process.env.NODE_ENV === "production") {
      return { ok: false, reason: "razorpay_not_configured" };
    }
    return {
      ok: true,
      test: true,
      url: `https://example.com/test-payment/${order.order_id}`,
    };
  }
  try {
    const res = await fetchImpl("https://api.razorpay.com/v1/payment_links", {
      method: "POST",
      headers: {
        Authorization:
          "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: order.total * 100,
        currency: "INR",
        // Unique each time so a reused order number (e.g. after a local DB reset) is never rejected.
        reference_id: `${order.order_id}-${Date.now().toString(36)}`,
        description: `Sweet Crumbs order ${order.order_id}`,
        notes: { order_id: order.order_id },
        customer: { name: order.name, contact: order.mobile },
      }),
    });
    if (!res.ok) {
      console.error(
        "RAZORPAY ERROR",
        res.status,
        (await res.text()).slice(0, 300),
      );
      return { ok: false };
    }
    const j = await res.json();
    return j.short_url ? { ok: true, url: j.short_url } : { ok: false };
  } catch (e) {
    console.error("RAZORPAY REQUEST FAILED", e.message);
    return { ok: false };
  }
}

module.exports = { createPaymentLink };
