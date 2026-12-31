// Registers this website's operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the names in
// "actions.agentTools" become model tools, called website_<name>.
//
// Every action wraps a method on the page object, so the assistant and the page's own
// buttons share one set of rules.
import { App, CATEGORIES, SIGNATURE_THRESHOLD, refresh } from "./app.js";

/**
 * Describes the book's operations as actions the agents can call.
 */
class SiteActions {
  /**
   * Register every site action with the runtime.
   *
   * @param {Object} actions The runtime registry facade with a register(definition) method.
   */
  static registerActions(actions) {
    actions.register(SiteActions.getLedgerAction());
    actions.register(SiteActions.setCategoryAction());
    actions.register(SiteActions.addReceiptAction());
    actions.register(SiteActions.closePeriodAction());
  }

  /**
   * The read action: the whole book, its totals and the checks.
   *
   * @return {Object} The action definition.
   */
  static getLedgerAction() {
    return {
      name: "get_ledger",
      description: "Read the cash book: every receipt with its date, vendor, amount, category, account and read confidence, the totals by category, the four treasurer checks with their state, and the book's version. Call it before answering any question about the book, the totals or the checks, and again in each turn that needs current numbers: the visitor can also change the page.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: SiteActions.getLedger,
    };
  }

  /**
   * Return the book as plain JSON.
   *
   * @return {Object} The book state.
   */
  static getLedger() {
    return App.page.getState();
  }

  /**
   * Book one receipt to another category. The visitor can change it back on the page.
   *
   * @return {Object} The action definition.
   */
  static setCategoryAction() {
    return {
      name: "set_category",
      description: `Call it only when the visitor asks to book a receipt to a category, or agrees to your suggestion. Use a receipt id and a category name from website_get_ledger. Returns the updated book, or ok false with a reason. It changes the book but nothing else: no receipt is added and the year is not closed.`,
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["id", "category"],
        properties: {
          id: {
            type: "string",
            description: "The receipt id from website_get_ledger, such as r09.",
          },
          category: {
            type: "string",
            enum: [...CATEGORIES],
            description: "The category to book it to.",
          },
        },
      },
      execute: SiteActions.setCategory,
    };
  }

  /**
   * Change one receipt's category through the page's own function.
   *
   * @param {Object} args The validated arguments with id and category.
   * @return {Object} The updated book, or the site's refusal.
   */
  static setCategory(args) {
    const result = App.page.setCategory(args.id, args.category);
    if (result.ok !== false) {
      refresh();
    }
    return result;
  }

  /**
   * Add a receipt the visitor read off a paper slip.
   *
   * @return {Object} The action definition.
   */
  static addReceiptAction() {
    return {
      name: "add_receipt",
      description: "Call it only when the visitor asks to add a receipt and gives its date, vendor, amount and category. Returns the updated book with the new receipt id, or ok false with the reason and the field to ask about. It does not scan a paper receipt and does not close the year.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["date", "vendor", "amount", "category"],
        properties: {
          date: {
            type: "string",
            format: "date",
            description: "The date on the receipt, as YYYY-MM-DD.",
          },
          vendor: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "The shop or vendor printed on the receipt.",
          },
          description: {
            type: "string",
            maxLength: 120,
            description: "What the money was spent on, in a few words.",
          },
          amount: {
            type: "number",
            minimum: 0.01,
            maximum: 100000,
            description: "The amount in CHF, as printed on the receipt.",
          },
          category: {
            type: "string",
            enum: [...CATEGORIES],
            description: "The category to book it to.",
          },
        },
      },
      execute: SiteActions.addReceipt,
    };
  }

  /**
   * Add the receipt through the page's own function.
   *
   * @param {Object} args The validated arguments.
   * @return {Object} The updated book, or the site's refusal.
   */
  static addReceipt(args) {
    const result = App.page.addReceipt(args);
    if (result.ok !== false) {
      refresh();
    }
    return result;
  }

  /**
   * Close the year. The visitor confirms it in the browser first.
   *
   * @return {Object} The action definition.
   */
  static closePeriodAction() {
    return {
      name: "close_period",
      description: `Close the cash book for the year. This cannot be undone: afterwards no receipt can be changed or added. In the turn you call it, first call website_get_ledger and wait for its result: it needs that version, and results from earlier turns are not kept. The browser asks the visitor to confirm, showing the receipt count, the total and any open checks. Returns the closing receipt with its book number.`,
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["expectedVersion"],
        properties: {
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "The version of the book in this turn, from website_get_ledger or from a change made after that read.",
          },
        },
      },
      execute: SiteActions.closePeriod,
    };
  }

  /**
   * Close the book through the page's own function.
   *
   * @param {Object} args The validated, visitor-confirmed arguments.
   * @return {Object} The closing receipt, or the site's refusal.
   */
  static closePeriod(args) {
    const result = App.page.closePeriod(args);
    if (result.ok !== false) {
      refresh();
    }
    return result;
  }
}

// The runtime calls the module's registerActions export.
export const registerActions = SiteActions.registerActions;

/** The threshold the page uses, exported so tests and instructions can name it. */
export { SIGNATURE_THRESHOLD };
