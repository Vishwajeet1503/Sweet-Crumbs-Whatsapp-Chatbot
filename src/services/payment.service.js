const { config } = require("../config/env");

// Creates a Razorpay payment link. Amount is in PAISE (rupees x 100).
// On failure it returns { ok:false, reason, detail } so the owner can see WHY (shown in the dashboard Alerts).
async function createPaymentLink(order, fetchImpl = fetch) {
  const { keyId, keySecret } = config.razorpay;
  if (!keyId || !keySecret) {
    // Fake links are allowed only in test/development; never send them to real customers in production.
    if (process.env.NODE_ENV === "production") {
      console.error(
        "RAZORPAY NOT CONFIGURED: set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Vercel",
      );
      return {
        ok: false,
        reason: "razorpay_not_configured",
        detail: "RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are not set",
      };
    }
    return {
      ok: true,
      test: true,
      url: `https://example.com/test-payment/${order.order_id}`,
    };
  }
  const base = {
    amount: Math.round(Number(order.total) * 100),
    currency: "INR",
    // Unique each time so a reused order number (e.g. after a local DB reset) is never rejected.
    reference_id: `${order.order_id}-${Date.now().toString(36)}`,
    description: `Sweet Crumbs order ${order.order_id}`,
    notes: { order_id: order.order_id },
  };
  const attempts = [
    { ...base, customer: { name: order.name, contact: order.mobile } },
    base, // second try without customer details: a rejected name/phone must not block the payment
  ];
  const auth =
    "Basic " + Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  let last = { ok: false, reason: "razorpay_unknown", detail: "" };
  for (const body of attempts) {
    try {
      const res = await fetchImpl("https://api.razorpay.com/v1/payment_links", {
        method: "POST",
        headers: { Authorization: auth, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const j = await res.json();
        if (j.short_url) return { ok: true, url: j.short_url };
        last = {
          ok: false,
          reason: "razorpay_no_link",
          detail: "Razorpay answered without a link",
        };
        continue;
      }
      const text = (await res.text()).slice(0, 300);
      console.error("RAZORPAY ERROR", res.status, text);
      last = { ok: false, reason: `razorpay_${res.status}`, detail: text };
      if (res.status !== 400) break; // only a 400 can be fixed by dropping the customer block
    } catch (e) {
      console.error("RAZORPAY REQUEST FAILED", e.message);
      last = {
        ok: false,
        reason: "razorpay_request_failed",
        detail: e.message,
      };
      break;
    }
  }
  return last;
}

module.exports = { createPaymentLink };
