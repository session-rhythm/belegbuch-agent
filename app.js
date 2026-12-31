// Belegbuch demo ledger: the page's own state and rules.
//
// Every operation here is used by both the page's buttons and the assistant's tools,
// so there is one set of rules. Operations refuse bad input with {ok: false, reason}
// before changing anything.

/** Categories a receipt can be booked to. */
export const CATEGORIES = [
  "Material",
  "Raum",
  "Verpflegung",
  "Reise",
  "Administration",
];

/** Amount above which the association's statutes ask for a second signature. */
export const SIGNATURE_THRESHOLD = 500;

/** The synthetic receipt bundle this demo ships with. Invented data, no real receipts. */
const SAMPLE_BUNDLE = [
  { id: "r01", date: "2026-01-14", vendor: "Papeterie Brunner", description: "Flyers for the spring concert", amount: 48.6, category: "Material", account: "Cash", confidence: 0.97, hasDocument: true },
  { id: "r02", date: "2026-02-03", vendor: "Baeckerei Vogt", description: "Bread and cheese, members' evening", amount: 126.4, category: "Verpflegung", account: "Cash", confidence: 0.93, hasDocument: true },
  { id: "r03", date: "2026-02-21", vendor: "Gemeindesaal Ballwil", description: "Hall rent, February meeting", amount: 180.0, category: "Raum", account: "Bank", confidence: 0.99, hasDocument: true },
  { id: "r04", date: "2026-03-08", vendor: "Musik Mueller", description: "Two sets of strings", amount: 64.0, category: "Material", account: "Cash", confidence: 0.88, hasDocument: true },
  { id: "r05", date: "2026-03-19", vendor: "Handwritten slip", description: "Train ticket, delegates' meeting", amount: 43.2, category: "Reise", account: "Cash", confidence: 0.62, hasDocument: true },
  { id: "r06", date: "2026-04-02", vendor: "Druckerei Seetal", description: "Printing 200 programmes", amount: 310.0, category: "Administration", account: "Bank", confidence: 0.95, hasDocument: true },
  { id: "r07", date: "2026-04-27", vendor: "Restaurant Adler", description: "Meal after the general meeting, 14 people", amount: 742.0, category: "Verpflegung", account: "Bank", confidence: 0.91, hasDocument: true },
  { id: "r08", date: "2026-01-14", vendor: "Papeterie Brunner", description: "Flyers for the spring concert", amount: 48.6, category: "Material", account: "Cash", confidence: 0.97, hasDocument: true },
  { id: "r09", date: "2026-06-05", vendor: "", description: "Supplies for the summer fair", amount: 96.5, category: null, account: "Cash", confidence: 0.71, hasDocument: true },
  { id: "r10", date: "2026-06-06", vendor: "Landi Ballwil", description: "Charcoal and drinks", amount: 87.9, category: "Verpflegung", account: "Cash", confidence: 0.94, hasDocument: true },
  { id: "r11", date: "2026-07-15", vendor: "SBB", description: "Group ticket, summer outing", amount: 218.0, category: "Reise", account: "Bank", confidence: 0.96, hasDocument: true },
  { id: "r12", date: "2026-08-09", vendor: "Kopierzentrum Luzern", description: "Copies of the annual report", amount: 57.3, category: "Administration", account: "Bank", confidence: 0.9, hasDocument: false },
];

/** Round to two decimals the way a cash book does. */
function chf(value) {
  return Math.round(value * 100) / 100;
}

/**
 * The page's ledger: receipts, the treasurer checks, and the operations on them.
 */
export class LedgerPage {
  /**
   * @param {Array} bundle The receipt rows the extraction step produced.
   */
  constructor(bundle) {
    this.receipts = bundle.map((row) => ({ ...row }));
    this.version = 0;
    this.closed = false;
    this.bookNumber = null;
    this.closedOn = null;
  }

  /**
   * The receipts grouped by category, plus the ones with no category yet.
   *
   * @return {Object} Totals in CHF by category and overall.
   */
  totals() {
    const byCategory = {};
    for (const category of CATEGORIES) {
      byCategory[category] = 0;
    }
    let overall = 0;
    let unbooked = 0;
    for (const receipt of this.receipts) {
      overall = chf(overall + receipt.amount);
      if (receipt.category && CATEGORIES.includes(receipt.category)) {
        byCategory[receipt.category] = chf(byCategory[receipt.category] + receipt.amount);
      } else {
        unbooked = chf(unbooked + receipt.amount);
      }
    }
    return { byCategory, overall, unbooked };
  }

  /**
   * The four checks a treasurer runs before the annual meeting.
   *
   * @return {Array} One entry per check, with its state and the receipt ids it concerns.
   */
  checks() {
    const missingDocument = this.receipts.filter((r) => !r.hasDocument).map((r) => r.id);
    const noCategory = this.receipts.filter((r) => !r.category || !CATEGORIES.includes(r.category)).map((r) => r.id);
    const duplicates = [];
    const seen = new Map();
    for (const receipt of this.receipts) {
      const key = `${receipt.vendor}|${receipt.amount}`;
      if (receipt.vendor && seen.has(key)) {
        duplicates.push(seen.get(key), receipt.id);
      } else if (receipt.vendor) {
        seen.set(key, receipt.id);
      }
    }
    const needsSignature = this.receipts
      .filter((r) => r.amount >= SIGNATURE_THRESHOLD)
      .map((r) => r.id);
    const lowConfidence = this.receipts.filter((r) => r.confidence < 0.8).map((r) => r.id);
    return [
      {
        id: "document",
        title: "Every receipt has a document",
        state: missingDocument.length ? "attention" : "ok",
        detail: missingDocument.length
          ? `${missingDocument.length} booked expense(s) have no scanned receipt: ${missingDocument.join(", ")}.`
          : "Every booked expense has a scanned receipt.",
        receipts: missingDocument,
      },
      {
        id: "category",
        title: "Every receipt is booked to a category",
        state: noCategory.length ? "attention" : "ok",
        detail: noCategory.length
          ? `${noCategory.length} receipt(s) still need a category: ${noCategory.join(", ")}.`
          : "All receipts carry a category.",
        receipts: noCategory,
      },
      {
        id: "duplicate",
        title: "No receipt is booked twice",
        state: duplicates.length ? "attention" : "ok",
        detail: duplicates.length
          ? `Same vendor and amount appear twice: ${[...new Set(duplicates)].join(", ")}. Check whether one of them is a double scan.`
          : "No vendor and amount pair appears twice.",
        receipts: [...new Set(duplicates)],
      },
      {
        id: "signature",
        title: `Amounts of CHF ${SIGNATURE_THRESHOLD} or more carry a second signature`,
        state: needsSignature.length ? "attention" : "ok",
        detail: needsSignature.length
          ? `Second signature needed for: ${needsSignature.join(", ")}.`
          : `No expense reaches CHF ${SIGNATURE_THRESHOLD}.`,
        receipts: needsSignature,
      },
      {
        id: "reading",
        title: "Every amount was read with confidence",
        state: lowConfidence.length ? "attention" : "ok",
        detail: lowConfidence.length
          ? `Read with low confidence, worth a look: ${lowConfidence.join(", ")}.`
          : "All amounts were read with high confidence.",
        receipts: lowConfidence,
      },
    ];
  }

  /**
   * Everything the page and the assistant can read.
   *
   * @return {Object} The whole book as plain JSON.
   */
  getState() {
    return {
      ok: true,
      period: "2026",
      version: this.version,
      closed: this.closed,
      bookNumber: this.bookNumber,
      closedOn: this.closedOn,
      currency: "CHF",
      signatureThreshold: SIGNATURE_THRESHOLD,
      categories: [...CATEGORIES],
      receipts: this.receipts.map((receipt) => ({ ...receipt })),
      totals: this.totals(),
      checks: this.checks(),
    };
  }

  /**
   * Refuse any change once the book is closed.
   *
   * @return {Object|null} A refusal, or null when the book is still open.
   */
  closedRefusal() {
    if (this.closed) {
      return { ok: false, reason: `The ${this.bookNumber} book is closed and can no longer be changed.` };
    }
    return null;
  }

  /**
   * Book one receipt to another category.
   *
   * @param {string} id The receipt id.
   * @param {string} category One of the categories.
   * @return {Object} The updated state, or a refusal.
   */
  setCategory(id, category) {
    const refusal = this.closedRefusal();
    if (refusal) {
      return refusal;
    }
    const receipt = this.receipts.find((row) => row.id === id);
    if (!receipt) {
      return { ok: false, reason: `There is no receipt ${id} in this book.`, field: "id" };
    }
    if (!CATEGORIES.includes(category)) {
      return { ok: false, reason: `"${category}" is not one of the categories. Use one of: ${CATEGORIES.join(", ")}.`, field: "category" };
    }
    receipt.category = category;
    this.version += 1;
    return this.getState();
  }

  /**
   * Add one receipt that a treasurer typed in by hand.
   *
   * @param {Object} args date, vendor, description, amount and category.
   * @return {Object} The updated state, or a refusal.
   */
  addReceipt(args) {
    const refusal = this.closedRefusal();
    if (refusal) {
      return refusal;
    }
    const date = String(args.date || "").trim();
    const vendor = String(args.vendor || "").trim();
    const amount = Number(args.amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return { ok: false, reason: "Give the receipt date as YYYY-MM-DD.", field: "date" };
    }
    if (!vendor) {
      return { ok: false, reason: "Give the vendor or shop on the receipt.", field: "vendor" };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, reason: "Give the amount in CHF as a number above zero.", field: "amount" };
    }
    if (!CATEGORIES.includes(args.category)) {
      return { ok: false, reason: `Choose a category: ${CATEGORIES.join(", ")}.`, field: "category" };
    }
    const nextId = `r${String(this.receipts.length + 1).padStart(2, "0")}`;
    this.receipts.push({
      id: nextId,
      date,
      vendor,
      description: String(args.description || "").trim() || "Typed in by hand",
      amount: chf(amount),
      category: args.category,
      account: "Cash",
      confidence: 1,
      hasDocument: false,
    });
    this.version += 1;
    return this.getState();
  }

  /**
   * The read-only check the confirmation dialog shows before the book is closed.
   *
   * @param {Object} args expectedVersion from the visitor's turn.
   * @return {Object} What will be closed, or a refusal.
   */
  checkClose(args) {
    const refusal = this.closedRefusal();
    if (refusal) {
      return refusal;
    }
    const expected = Number(args && args.expectedVersion);
    if (!Number.isInteger(expected)) {
      return { ok: false, reason: "Read the book again first: the version of this book is missing." };
    }
    if (expected !== this.version) {
      return { ok: false, reason: "The book changed since it was read. Read it again and check the numbers." };
    }
    const open = this.checks().filter((check) => check.state !== "ok");
    const totals = this.totals();
    return {
      ok: true,
      receipts: this.receipts.length,
      total: totals.overall,
      openIssues: open.map((check) => check.title),
    };
  }

  /**
   * Close the book for the period. Irreversible: afterwards nothing can be changed.
   * Open checks do not block the close; they are listed on the closing receipt, which is
   * what a treasurer writes in the minutes.
   *
   * @param {Object} args expectedVersion from the visitor's turn.
   * @return {Object} The closing receipt, or a refusal.
   */
  closePeriod(args) {
    const check = this.checkClose(args);
    if (!check.ok) {
      return check;
    }
    this.closed = true;
    this.version += 1;
    this.bookNumber = `2026-001`;
    this.closedOn = new Date().toISOString().slice(0, 10);
    const state = this.getState();
    return {
      ...state,
      ok: true,
      openIssues: check.openIssues,
      summary: `Book ${this.bookNumber} closed with ${this.receipts.length} receipts totalling CHF ${this.totals().overall.toFixed(2)}.`,
    };
  }
}

/** The page object the assistant and the page's own buttons share. */
export const App = { page: new LedgerPage(SAMPLE_BUNDLE) };

/** Render the whole page from the page object. */
function render() {
  const state = App.page.getState();
  const rows = state.receipts.map((receipt) => {
    const categoryCell = state.closed
      ? `${receipt.category || "unbooked"}`
      : `<select data-receipt="${receipt.id}" aria-label="Category for ${receipt.id}">${[""].concat(state.categories).map((category) => `<option value="${category}"${category === (receipt.category || "") ? " selected" : ""}>${category || "choose"}</option>`).join("")}</select>`;
    return `<tr class="${receipt.confidence < 0.8 ? "low" : ""}">
      <td>${receipt.id}</td>
      <td>${receipt.date}</td>
      <td>${receipt.vendor || "<em>no vendor read</em>"}</td>
      <td>${receipt.description}</td>
      <td class="num">${receipt.amount.toFixed(2)}</td>
      <td>${categoryCell}</td>
      <td>${receipt.account}</td>
      <td class="num">${(receipt.confidence * 100).toFixed(0)}%</td>
    </tr>`;
  }).join("");

  document.querySelector("#ledger-body").innerHTML = rows;

  document.querySelector("#totals").innerHTML = Object.entries(state.totals.byCategory)
    .map(([category, total]) => `<tr><th>${category}</th><td class="num">${total.toFixed(2)}</td></tr>`)
    .join("") + `<tr class="sum"><th>Total ${state.currency}</th><td class="num">${state.totals.overall.toFixed(2)}</td></tr>`;

  document.querySelector("#checks").innerHTML = state.checks.map((check) => `
    <li class="check ${check.state}">
      <strong>${check.title}</strong>
      <span>${check.detail}</span>
    </li>`).join("");

  const status = document.querySelector("#book-status");
  status.textContent = state.closed
    ? `Book ${state.bookNumber} closed on ${state.closedOn}. It can no longer be changed.`
    : `Open book for ${state.period}. ${state.receipts.length} receipts, CHF ${state.totals.overall.toFixed(2)}.`;
  document.querySelector("#close-book").disabled = state.closed;
  document.querySelector("#add-receipt").disabled = state.closed;
}

/** Wire the page's own controls to the page object. */
function wire() {
  document.querySelector("#ledger-body").addEventListener("change", (event) => {
    const select = event.target.closest("select[data-receipt]");
    if (!select) {
      return;
    }
    const result = App.page.setCategory(select.dataset.receipt, select.value);
    if (!result.ok) {
      window.alert(result.reason);
    }
    render();
  });

  document.querySelector("#add-receipt").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    const result = App.page.addReceipt({
      date: form.date.value,
      vendor: form.vendor.value,
      description: form.description.value,
      amount: form.amount.value,
      category: form.category.value,
    });
    if (!result.ok) {
      window.alert(result.reason);
      return;
    }
    form.reset();
    render();
  });

  document.querySelector("#close-book").addEventListener("click", () => {
    const check = App.page.checkClose({ expectedVersion: App.page.version });
    if (!check.ok) {
      window.alert(check.reason);
      return;
    }
    const notes = check.openIssues.length ? ` Open checks will be listed on the closing receipt: ${check.openIssues.join("; ")}.` : "";
    if (!window.confirm(`Close the book with ${check.receipts} receipts totalling CHF ${check.total.toFixed(2)}? This cannot be undone.${notes}`)) {
      return;
    }
    const result = App.page.closePeriod({ expectedVersion: App.page.version });
    if (!result.ok) {
      window.alert(result.reason);
    }
    render();
  });
}

/**
 * Redraw the page from the page object. The assistant's actions change the same state
 * the page shows, so they call this after a change.
 */
export function refresh() {
  if (typeof document !== "undefined" && document.querySelector("#ledger-body")) {
    render();
  }
}

if (typeof document !== "undefined" && document.querySelector("#ledger-body")) {
  wire();
  render();
}
