import { TriagePage } from "./page.js";

/**
 * Starts the emergency page. index.html loads this module, and site-actions.js imports it by
 * the same URL, so the page and the assistant share one page object.
 */
export class App {
  /** The running page, set when this module loads. */
  static page = null;

  /**
   * Build the page and connect it to the document.
   *
   * :param doc: The page's document.
   * :return: The running page.
   */
  static start(doc) {
    const page = new TriagePage(doc);
    page.start();
    return page;
  }
}

App.page = App.start(document);
