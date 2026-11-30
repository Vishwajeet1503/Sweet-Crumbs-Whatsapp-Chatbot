const storage = require("./storage.service");
const llm = require("./llm.service");
const { config } = require("../config/env");
const payment = require("./payment.service");
const { flavours, price, SIZES, CATALOGUE } = require("./catalogue");
const v = require("../utils/validation");
const { notifyOwner, dashboardLink } = require("./notify.service");
const { pickupText } = require("./shopinfo");
const owner = require("./owner.service");

// Words that ask for a person, and words that bring the bot back after a handoff.
const HUMAN = ["human", "talk to shop owner", "support"];
const RESUME = [
  "menu",
  "main menu",
  "hi",
  "hello",
  "hey",
  "start",
  "order now",
  "place an order",
  "cancel",
];
const HANDOFF_MAX_MS = 12 * 60 * 60 * 1000; // the bot returns by itself after 12 hours

// An unfinished order is dropped when the customer comes back after this long (default 30 minutes).
const sessionTimeoutMs = () =>
  Number(process.env.SESSION_TIMEOUT_MS) || 30 * 60 * 1000;

const MAIN_MENU =
  "Welcome to Sweet Crumbs! How can I help you today?\n[BUTTONS: Order now | Other Services]";
const PAST_DATE =
  "That date has passed. Please send a later date, for example 25/10/2026.";
const norm = (t) =>
  String(t || "")
    .trim()
    .toLowerCase();

const priceLines = () =>
  flavours()
    .map(
      (f) => `${f}: ` + SIZES.map((s) => `${s} ₹${CATALOGUE[f][s]}`).join(", "),
    )
    .join("\n");

const rs = (n) => `₹${n}`;

function summary(d) {
  return (
    `Please check your order:\nName: ${d.name}\nMobile: ${d.mobile}\nCake: ${d.flavour}, ${d.size} x ${d.qty}\nTotal: ${rs(d.total)}\n` +
    `Date & Time: ${d.date} ${d.time}\nReceive: ${d.receive}` +
    (d.address ? `\nAddress: ${d.address}` : "") +
    (d.message ? `\nCake message: ${d.message}` : "") +
    "\nShall I confirm?\n[BUTTONS: Yes, confirm | Back | Cancel]"
  );
}

// What to ask for each order state (used to start and to re-ask on wrong input)
const PROMPTS = {
  o_flavour: () =>
    `Which cake would you like?\n\nTip: type BACK anytime to go one step back, or CANCEL to stop.\n[LIST: Choose a Cake | ${flavours().join(" | ")} | Cancel]`,
  o_size: () => `Which size?\n[BUTTONS: ${SIZES.join(" | ")}]`,
  o_qty: () => "How many cakes? (1 to 10)",
  o_name: () => "May I have your name?",
  o_mobile: () => "Please send your 10-digit mobile number.",
  o_date: () =>
    "For which date do you need it? Please use dd/mm/yyyy, for example 25/10/2026.",
  o_time: () => "At what time? Please include AM or PM, for example 5:30 PM.",
  o_meridiem: () => "AM or PM?\n[BUTTONS: AM | PM | Back]",
  o_receive: () => "Pickup or delivery?\n[BUTTONS: Pickup | Delivery | Back]",
  o_address: () => "Please send your full delivery address.",
  o_msg: () =>
    "Any message to write on the cake? Type it, or tap Skip.\n[BUTTONS: Skip | Back | Cancel]",
};

// Where "Back" goes from each order step.
const PREVIOUS = {
  o_size: "o_flavour",
  o_qty: "o_size",
  o_name: "o_qty",
  o_mobile: "o_name",
  o_date: "o_mobile",
  o_time: "o_date",
  o_meridiem: "o_time",
  o_receive: "o_time",
  o_address: "o_receive",
  o_msg: (d) => (d.receive === "Delivery" ? "o_address" : "o_receive"),
  o_confirm: "o_msg",
};

async function route(phone, text, t, s) {
  const save = async (state, draft = s.draft) =>
    await storage.saveSession(phone, { state, draft });

  // ---- global commands ----
  if (HUMAN.includes(t)) {
    const orderRef = (s.draft && s.draft.lastOrder) || "";
    await storage.openHandoff(
      phone,
      orderRef ? `Order ${orderRef}` : "Asked for the shop owner",
    );
    await notifyOwner(
      `Customer needs a human\nPhone: +${phone}${orderRef ? `\nLast order: ${orderRef}` : ""}\nReply from the dashboard: ${dashboardLink() || "(open /admin/dashboard)"}`,
    );
    await save("idle", {});
    return "Thanks! I've sent your request to the shop owner, and they will reply here as soon as they can. I'll stay quiet so you can chat with them. Type MENU anytime to come back to me.\n[BUTTONS: Main menu]";
  }
  if (["menu", "main menu", "hi", "hello", "hey", "start"].includes(t)) {
    await save("idle", {});
    return MAIN_MENU;
  }
  if (t === "cancel" && s.state !== "idle") {
    await save("idle", {});
    return "Okay, cancelled.\n[BUTTONS: Main menu | Place an Order]";
  }
  if (["back", "go back", "previous"].includes(t)) {
    const prev = PREVIOUS[s.state];
    if (prev) {
      const target = typeof prev === "function" ? prev(s.draft || {}) : prev;
      const { pendingTime, ...draft } = s.draft || {};
      await save(target, draft);
      return PROMPTS[target]();
    }
    // First step or non-order flows: go to the main menu.
    await save("idle", {});
    return MAIN_MENU;
  }

  // Past-date guard works on any message containing a date
  const dt = v.parseDate(text);
  if (dt && (dt.past || !dt.valid) && s.state !== "idle")
    return dt.valid
      ? PAST_DATE
      : "That date is not valid. Please use dd/mm/yyyy, for example 25/10/2026.";
  if (dt && dt.past) return PAST_DATE;

  // ---- menu options ----

  if (t === "order now" || t === "place an order") {
    await save("o_flavour", {});
    return PROMPTS.o_flavour();
  }

  if (t === "other services") {
    return `What would you like to explore?\n[LIST: View Services | Browse Cakes | Check Prices | Track My Order | Request an Invoice | Cancel Order | Payment Help | Delivery Information | Talk to Shop Owner]`;
  }

  if (t === "browse cakes") {
    return `Our cakes:\n${flavours().join("\n")}\nSizes: ${SIZES.join(", ")}.\n[BUTTONS: Check Prices | Order now | Main menu]`;
  }

  if (t === "check prices") {
    return `Prices:\n${priceLines()}\n[BUTTONS: Order now | Main menu]`;
  }
  if (t === "payment help") {
    return "After you confirm an order, I send a secure payment link. Payment is checked by the shop owner, so your order shows Pending until it is verified. If a link fails, type HUMAN.\n[BUTTONS: Track My Order | Main menu]";
  }
  if (t === "delivery information") {
    return "We offer both pickup and delivery. Choose one when you place your order and share your address for delivery. Delivery charges, if any, are confirmed by the shop owner.\n[BUTTONS: Place an Order | Main menu]";
  }
  if (t === "place an order") {
    await save("o_flavour", {});
    return PROMPTS.o_flavour();
  }
  if (t === "cancel order") return startOrderLookup(phone, "cancel", save);
  if (t === "track my order" || t === "request an invoice") {
    return startOrderLookup(
      phone,
      t === "track my order" ? "track" : "invoice",
      save,
    );
  }

  // A tap on an older order list (or a typed Order ID) after the list was already used.
  if (s.state === "idle" && /^\s*O-\d+\s*$/i.test(text)) {
    return flows.x_id(
      phone,
      text,
      t,
      { ...s, draft: { kind: (s.draft && s.draft.kind) || "track" } },
      save,
    );
  }

  // ---- stateful flows ----
  const handler = flows[s.state];
  if (handler) {
    const r = await handler(phone, text, t, s, save);
    if (r) return r;
  }

  // ---- unknown / free text -> the LLM (if configured), otherwise the fixed fallback ----
  return (await askLlm(phone, text)) || llm.UNCLEAR;
}

// Asks the AI model about free text. Returns a ready reply, or null so the caller uses the fixed fallback.
async function askLlm(phone, text) {
  if (config.llm.provider === "mock" || !config.llm.apiKey) return null; // not set up: stay deterministic
  if (!text || text.length > 500) return null; // long messages are not worth the cost
  try {
    let history = await storage.getHistory(phone);
    const last = history[history.length - 1];
    if (last && last.role === "user" && last.text === text)
      history = history.slice(0, -1); // asked separately below
    const raw = await llm.ask(history, text);
    if (!raw) return null;
    const clean = raw
      .replace(/\[(BUTTONS|LIST):[^\]]*\]/gi, "") // the model must never inject button markup
      .replace(/[*_`#]/g, "")
      .trim()
      .slice(0, 600);
    return clean ? `${clean}\n[BUTTONS: Order now | Main menu]` : null;
  } catch (e) {
    console.error("LLM ERROR", e.message);
    return null;
  }
}

const ORDER_LIST_MAX = 9; // a WhatsApp list holds 10 rows; one is kept for "Cancel"

// Shows the customer's own orders that are still in progress, so they pick one instead of typing an Order ID.
async function startOrderLookup(phone, kind, save) {
  let orders = await storage.listOrdersByPhone(phone, ORDER_LIST_MAX);
  if (kind === "cancel") orders = orders.filter(canCancel); // only unpaid, not already cancelled
  if (!orders.length) {
    await save("idle", { kind });
    return kind === "cancel"
      ? "You have no orders that can be cancelled here. (Paid or already cancelled orders can't be cancelled in chat - type HUMAN to reach the shop owner.)\n[BUTTONS: Main menu | Talk to Shop Owner]"
      : "You have no active orders right now. (Orders that were picked up or delivered are not listed.)\n[BUTTONS: Place an Order | Main menu]";
  }
  if (orders.length === 1) return showOrder(phone, orders[0], kind, save); // nothing to choose between
  await save("x_id", { kind });
  const ask =
    {
      invoice: "Which order do you need the invoice for?",
      cancel: "Which order do you want to cancel?",
    }[kind] || "Which order do you want to track?";
  return `${ask}\n[LIST: Choose Order | ${orders.map((o) => o.order_id).join(" | ")} | Cancel]`;
}

const canCancel = (o) =>
  o.payment_status === "Pending" && o.order_status !== "Cancelled";

async function showOrder(phone, order, kind, save) {
  if (kind === "cancel") {
    if (!canCancel(order)) {
      await save("idle", { kind });
      return `Order ${order.order_id} can't be cancelled here (it is already paid or cancelled). Please type HUMAN to reach the shop owner.\n[BUTTONS: Main menu | Talk to Shop Owner]`;
    }
    await storage.saveSession(phone, {
      state: "cancel_confirm",
      draft: { orderId: order.order_id, kind },
    });
    return `Do you want to cancel order ${order.order_id}?\n[BUTTONS: Yes, cancel it | Keep my order]`;
  }
  if (kind === "invoice") {
    await save("idle", { kind });
    return `INVOICE ${order.order_id}\nCustomer: ${order.name}\nItem: ${order.flavour}, ${order.size} x ${order.qty}\nTotal: ${rs(order.total)}\nPayment: ${order.payment_status}\nDate & Time: ${order.required_at}\nReceive: ${order.receive}${order.receive === "Pickup" && pickupText() ? "\n" + pickupText() : ""}\n[BUTTONS: Main menu | Track My Order]`;
  }
  await storage.saveSession(phone, {
    state: "idle",
    draft: { lastOrder: order.order_id, kind },
  });
  return (
    `Order ${order.order_id}\nOrder status: ${order.order_status}\nPayment: ${order.payment_status}\nDelivery: ${order.delivery_status}\nTotal: ${rs(order.total)}\n` +
    (canCancel(order)
      ? "[BUTTONS: Cancel this order | Main menu]"
      : "[BUTTONS: Main menu | Talk to Shop Owner]")
  );
}

const flows = {
  async o_flavour(phone, text, t, s, save) {
    const f = flavours().find((x) => norm(x) === t);
    if (!f) return PROMPTS.o_flavour();
    await save("o_size", { ...s.draft, flavour: f });
    return PROMPTS.o_size();
  },
  async o_size(phone, text, t, s, save) {
    const z = SIZES.find((x) => x === t);
    if (!z) return PROMPTS.o_size();
    await save("o_qty", { ...s.draft, size: z });
    return PROMPTS.o_qty();
  },
  async o_qty(phone, text, t, s, save) {
    const q = v.validQuantity(text);
    if (!q.ok && q.reason === "range")
      return "Sorry, I can take 1 to 10 cakes in one order. For bigger orders, please type HUMAN to reach the shop owner.\n[BUTTONS: Talk to Shop Owner | Cancel]";
    if (!q.ok) return PROMPTS.o_qty();
    const total = price(s.draft.flavour, s.draft.size) * q.n;
    await save("o_name", { ...s.draft, qty: q.n, total });
    return PROMPTS.o_name();
  },
  async o_name(phone, text, t, s, save) {
    if (text.length < 2 || text.length > 60) return PROMPTS.o_name();
    await save("o_mobile", { ...s.draft, name: text });
    return PROMPTS.o_mobile();
  },
  async o_mobile(phone, text, t, s, save) {
    const m = v.validMobile(text);
    if (!m)
      return "That does not look like a valid 10-digit mobile number. Please try again.";
    await save("o_date", { ...s.draft, mobile: m });
    return PROMPTS.o_date();
  },
  async o_date(phone, text, t, s, save) {
    const d = v.parseDate(text);
    if (!d) return PROMPTS.o_date();
    await save("o_time", { ...s.draft, date: d.display });
    return PROMPTS.o_time();
  },
  async o_time(phone, text, t, s, save) {
    const tm = v.parseTime(text);
    if (!tm) return PROMPTS.o_time();
    if (tm.needsMeridiem) {
      await save("o_meridiem", {
        ...s.draft,
        pendingTime: `${tm.hour}:${String(tm.min).padStart(2, "0")}`,
      });
      return PROMPTS.o_meridiem();
    }
    await save("o_receive", { ...s.draft, time: tm.display });
    return PROMPTS.o_receive();
  },
  async o_meridiem(phone, text, t, s, save) {
    if (t !== "am" && t !== "pm") return PROMPTS.o_meridiem();
    const { pendingTime, ...rest } = s.draft;
    await save("o_receive", {
      ...rest,
      time: `${pendingTime} ${t.toUpperCase()}`,
    });
    return PROMPTS.o_receive();
  },
  async o_receive(phone, text, t, s, save) {
    if (t === "pickup") {
      await save("o_msg", { ...s.draft, receive: "Pickup" });
      return PROMPTS.o_msg();
    }
    if (t === "delivery") {
      await save("o_address", { ...s.draft, receive: "Delivery" });
      return PROMPTS.o_address();
    }
    return PROMPTS.o_receive();
  },
  async o_address(phone, text, t, s, save) {
    if (text.length < 8) return "Please send a complete delivery address.";
    await save("o_msg", { ...s.draft, address: text });
    return PROMPTS.o_msg();
  },
  async o_msg(phone, text, t, s, save) {
    const message = t === "skip" ? "" : text.slice(0, 60);
    const d = { ...s.draft, message };
    await save("o_confirm", d);
    return summary(d);
  },
  async o_confirm(phone, text, t, s, save) {
    if (t !== "yes, confirm" && t !== "yes" && t !== "confirm")
      return summary(s.draft);
    const d = s.draft;
    const info = {
      phone,
      flavour: d.flavour,
      size: d.size,
      qty: d.qty,
      required_at: `${d.date} ${d.time}`,
    };
    const dup = await storage.findRecentDuplicate(info);
    await save("idle", {});
    if (dup)
      return `This order is already placed as ${dup.order_id}. I have not created a second one.\n[BUTTONS: Track My Order | Main menu]`;
    const order = await storage.createOrder({
      ...info,
      name: d.name,
      mobile: d.mobile,
      total: d.total,
      receive: d.receive,
      address: d.address,
      message: d.message,
    });
    // Dashboard notification: never blocks the order; unique per order id, so webhook retries cannot duplicate it.
    try {
      await storage.addNotification({
        type: "new_order",
        refId: order.order_id,
        title: `New order ${order.order_id}`,
        body: `${d.name} - ${order.flavour || ""} ${order.size || ""} x${order.qty || 1} - Rs ${order.total}`,
      });
    } catch (e) {
      console.error("NOTIFICATION ERROR", e.message);
    }
    const link = await payment.createPaymentLink(order);
    if (!link.ok) {
      // Show the owner exactly why the link failed (Razorpay's own message), in the dashboard Alerts.
      try {
        await storage.addNotification({
          type: "payment_link_failed",
          refId: order.order_id,
          title: `Payment link failed for ${order.order_id}`,
          body: `${link.reason || "unknown"}: ${link.detail || ""}`,
        });
      } catch (e) {
        console.error("NOTIFICATION ERROR", e.message);
      }
    }
    if (!link.ok)
      return `Your order ${order.order_id} is saved (Total ${rs(order.total)}), but I could not create the payment link right now. Please type HUMAN and the shop owner will help.${order.receive === "Pickup" && pickupText() ? "\n\n" + pickupText() : ""}\n[BUTTONS: Main menu | Talk to Shop Owner]`;
    await storage.setPaymentLink(order.order_id, link.url);
    return (
      `Order confirmed! Your Order ID is ${order.order_id}.\nTotal: ${rs(order.total)}\nPay here: ${link.url}\nPayment shows as Pending until the shop owner verifies it.` +
      (order.receive === "Pickup" && pickupText()
        ? `\n\n${pickupText()}`
        : "") +
      (link.test ? "\n(Test link - Razorpay keys not set)" : "") +
      "\n[BUTTONS: Track My Order | Main menu]"
    );
  },

  // ----- track / invoice / cancel -----
  // The customer picks an order from the list we showed (or types an Order ID that belongs to this number).
  async x_id(phone, text, t, s, save) {
    const m = text.match(/O-\d+/i);
    const order = m ? await storage.getOrder(m[0].toUpperCase()) : null;
    if (!order || order.phone !== phone) {
      return (
        "I couldn't find that order on this number.\n" +
        (await startOrderLookup(phone, s.draft.kind, save))
      );
    }
    return showOrder(phone, order, s.draft.kind, save);
  },
  async cancel_confirm(phone, text, t, s, save) {
    const id = s.draft.orderId;
    if (t === "keep my order") {
      await save("idle", {});
      return "Okay, your order is kept as it is.\n[BUTTONS: Main menu | Track My Order]";
    }
    if (t !== "yes, cancel it")
      return `Do you want to cancel order ${id}?\n[BUTTONS: Yes, cancel it | Keep my order]`;
    const order = await storage.getOrder(id);
    await save("idle", {});
    if (!order || order.payment_status !== "Pending")
      return "This order can no longer be cancelled here. Please type HUMAN to reach the shop owner.";
    await storage.cancelOrder(id);
    return `Order ${id} is cancelled.\n[BUTTONS: Main menu | Place an Order]`;
  },
};

// "Cancel this order" button after tracking
const origRoute = route;
async function routeWithCancel(phone, text, t, s) {
  if (t === "cancel this order" && s.draft && s.draft.lastOrder) {
    await storage.saveSession(phone, {
      state: "cancel_confirm",
      draft: { orderId: s.draft.lastOrder },
    });
    return `Do you want to cancel order ${s.draft.lastOrder}?\n[BUTTONS: Yes, cancel it | Keep my order]`;
  }
  return origRoute(phone, text, t, s);
}

async function handleMessage(phone, rawText) {
  const text = String(rawText || "").trim();
  const t = norm(text);
  // Sales reports: answered only for the owner's number (OWNER_PHONE). Everyone else never reaches this.
  const ownerReply = await owner.tryOwner(phone, text);
  if (ownerReply) return ownerReply;
  const s = await storage.getSession(phone);
  await storage.addHistory(phone, "user", text);
  const before = await storage.getContact(phone); // read before touchContact overwrites it
  // Remember when the customer last wrote (free replies are allowed for 24h).
  await storage.touchContact(phone);
  let reply;
  const handoff = await storage.getHandoff(phone);
  const paused =
    !!handoff &&
    handoff.status === "open" &&
    Date.now() - handoff.requestedAt < HANDOFF_MAX_MS;
  if (
    paused &&
    !HUMAN.includes(t) &&
    !RESUME.includes(t) &&
    t !== "stop" &&
    t !== "unsubscribe"
  ) {
    // A person is handling this customer: stay silent and tell the owner a message arrived.
    await notifyOwner(
      `New message from +${phone} (waiting for a human):\n"${text.slice(0, 300)}"\n${dashboardLink()}`,
    );
    return null;
  }
  if (paused && RESUME.includes(t)) await storage.resolveHandoff(phone);
  if (t === "stop" || t === "unsubscribe") {
    await storage.setOptOut(phone, true);
    reply =
      "You have been unsubscribed from promotional messages. Reply START anytime to subscribe again.\n[BUTTONS: Main menu | Place an Order]";
  } else {
    if (t === "start") await storage.setOptOut(phone, false);
    const idleMs =
      before && before.lastInboundAt ? Date.now() - before.lastInboundAt : 0;
    if (
      s.state !== "idle" &&
      idleMs > sessionTimeoutMs() &&
      !RESUME.includes(t) &&
      !HUMAN.includes(t)
    ) {
      // Stuck mid-order and gone quiet: reset so an old answer is not read as the next step.
      await storage.saveSession(phone, { state: "idle", draft: {} });
      reply =
        "Welcome back! It has been a while, so I cleared your unfinished order. How can I help you today?\n[BUTTONS: Order now | Other Services]";
    } else {
      reply = await routeWithCancel(phone, text, t, s);
    }
  }
  await storage.addHistory(
    phone,
    "bot",
    reply.replace(/\n?\[(BUTTONS|LIST):[^\]]*\]\s*$/i, ""),
  );
  return reply;
}

module.exports = {
  handle: handleMessage,
  MAIN_MENU,
  PAST_DATE,
  HANDOFF_MAX_MS,
};
