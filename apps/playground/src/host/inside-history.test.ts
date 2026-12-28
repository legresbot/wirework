// @vitest-environment jsdom
/**
 * The browser's Back inside a page (inside-history.ts, doc/ADR/0009-containers.md), under the REAL router: a history of
 * three pages, a page that keeps where one is as the demo's does, and the question asked before unsaved changes are left.
 */
import { createBrowserRouter, type DataRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createInsideHistory, type InsideHistory } from "./inside-history";

/** The steps asked of the browser's history, and those it made: this listener is there before any other. */
let asked = 0;
let made = 0;
/** What happens after each of them, beside what is tried. */
let between: () => void = () => undefined;
window.addEventListener(
  "popstate",
  () => {
    made += 1;
    queueMicrotask(() => between());
  },
  { capture: true },
);
const steps = window.history.go.bind(window.history);
window.history.go = (by) => {
  asked += 1;
  steps(by);
};
const task = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
/** Until every step asked for was made, and nobody asks for another. */
const still = async () => {
  for (let before = -1; before !== asked || made < asked; await task()) before = asked;
};

let router: DataRouter;
let inside: InsideHistory;
/** The visits the router opened, by page. */
let opened: string[] = [];

/** The page: where one is in it, whether it is edited, what holds one where one is, and the changes that are asked about. */
function openPage(id: string) {
  const page = {
    id,
    at: undefined as string | undefined,
    editing: true,
    held: false,
    asking: false,
    go: (at: string | undefined) => {
      if (page.held) return "invalid";
      page.at = at;
      page.tell();
      return undefined;
    },
    tell: () =>
      inside.follow({ id, at: page.at, enters: page.editing, asking: page.asking, goTo: (at) => page.go(at) }),
    /** Unsaved changes: a step to another page is held by the router. */
    unsaved: () => {
      router.getBlocker(
        "leave",
        ({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname,
      );
    },
    answer: (how: "proceed" | "reset") => {
      const blocker = router.state.blockers.get("leave");
      if (blocker?.state !== "blocked") throw new Error("nothing is asked");
      blocker[how]();
      page.asking = how === "proceed";
      page.tell();
    },
  };
  page.tell();
  return page;
}

/** The application loaded at the entry the browser is at; what was open before is gone. */
async function load() {
  inside = createInsideHistory(window);
  await inside.ready();
  const pages = ["/first", "/page", "/last"].map((path) => ({
    path,
    loader: () => {
      opened.push(path);
      return null;
    },
  }));
  router = createBrowserRouter([...pages, { path: "*", loader: () => null }]);
  router.subscribe(inside.look);
  await still();
}
const unload = () => {
  router.dispose();
  inside.stop();
};

let visits = 0;
/** First page, then the page one goes inside of. */
async function start() {
  await load();
  await router.navigate("/first");
  await router.navigate("/page");
  await still();
  opened = [];
  return openPage(`visit-${String((visits += 1))}`);
}
const back = async (by = 1) => {
  history.go(-by);
  await still();
};
const forward = async (by = 1) => {
  history.go(by);
  await still();
};
const where = () => router.state.location.pathname;

afterEach(unload);

describe("Back inside a page", () => {
  it("leads one level up each time, and from the page itself to the page before — which only then is opened", async () => {
    const page = await start();
    page.go("a");
    page.go("a/b");
    await back();
    expect(page.at).toBe("a");
    await back();
    expect(page.at).toBeUndefined();
    expect(where()).toBe("/page");
    expect(opened).toEqual([]);
    await back();
    expect(where()).toBe("/first");
    expect(opened).toEqual(["/first"]);
  });

  it("leaves it to the page where the window stands, and to the browser again on the page itself", async () => {
    history.scrollRestoration = "auto";
    const page = await start();
    page.go("a");
    expect(history.scrollRestoration).toBe("manual");
    await back();
    expect(history.scrollRestoration).toBe("auto");
    page.go("a");
    await router.navigate("/last");
    expect(history.scrollRestoration).toBe("auto");
  });

  it("several levels at once, as the browser's own list of entries offers them", async () => {
    const page = await start();
    page.go("a/b/c");
    await back(2);
    expect(page.at).toBe("a");
  });

  it("follows the page's own way up: the next Back leaves the page", async () => {
    const page = await start();
    page.go("a");
    page.go(undefined);
    await still();
    await back();
    expect(where()).toBe("/first");
  });

  it("leads up from where one is NOW: Undo may have led into another widget", async () => {
    const page = await start();
    page.go("a/b");
    page.go("c/d");
    await back();
    expect(page.at).toBe("c");
    await back();
    expect(page.at).toBeUndefined();
    await forward();
    expect(page.at).toBe("c");
  });

  it("stays where a text with a mistake holds one, and leads up once it does not", async () => {
    const page = await start();
    page.go("a");
    page.held = true;
    await back();
    expect(page.at).toBe("a");
    await back();
    expect(page.at).toBe("a");
    expect(where()).toBe("/page");
    page.held = false;
    await back();
    expect(page.at).toBeUndefined();
    await back();
    expect(where()).toBe("/first");
  });
});

describe("Forward", () => {
  it("leads inside again, while the page is edited", async () => {
    const page = await start();
    page.go("a");
    page.go("a/b");
    await back(2);
    await forward();
    expect(page.at).toBe("a");
    await forward();
    expect(page.at).toBe("a/b");
    expect(opened).toEqual([]);
  });

  it("leads nowhere once the edit is over, and Back still leaves the page at once", async () => {
    const page = await start();
    page.go("a");
    page.editing = false;
    page.go(undefined);
    await still();
    await forward();
    expect(page.at).toBeUndefined();
    expect(opened).toEqual([]);
    await back();
    expect(where()).toBe("/first");
  });
});

describe("leaving the page from inside", () => {
  it("coming back is to the page itself, opened once", async () => {
    const page = await start();
    page.go("a");
    page.go("a/b");
    await router.navigate("/last");
    openPage("the last page");
    opened = [];
    await back();
    expect(where()).toBe("/page");
    expect(opened).toEqual(["/page"]);
    // … and what was open there is not any more: its levels lead nowhere.
    const again = openPage("the page again");
    await forward();
    expect(again.at).toBeUndefined();
    expect(where()).toBe("/page");
    await back();
    expect(where()).toBe("/first");
  });

  it.each([1, 2, 3])(
    "with unsaved changes it is asked, %i entries from the page before: kept, one is where one was",
    async (by) => {
      const page = await start();
      page.unsaved();
      if (by > 1) page.go(["a", "a/b"][by - 2]);
      await back(by);
      page.asking = true;
      page.tell();
      expect(router.state.blockers.get("leave")?.state).toBe("blocked");
      const at = page.at;
      page.answer("reset");
      await still();
      expect(page.at).toBe(at);
      expect(where()).toBe("/page");
      // Back leads up again, one level at a time.
      for (let level = by; level > 1; level -= 1) await back();
      expect(page.at).toBeUndefined();
      expect(where()).toBe("/page");
    },
  );

  it("with unsaved changes let go, one is on the page before", async () => {
    const page = await start();
    page.unsaved();
    page.go("a/b");
    await back(3);
    page.asking = true;
    page.tell();
    page.answer("proceed");
    await still();
    expect(where()).toBe("/first");
  });

  it("nothing moves while it is asked, also on Forward", async () => {
    const page = await start();
    page.unsaved();
    page.go("a/b");
    await back(3);
    page.asking = true;
    page.tell();
    await forward();
    expect(page.at).toBe("a/b");
    page.answer("proceed");
    await still();
    expect(where()).toBe("/first");
    expect(window.location.pathname).toBe("/first");
  });

  it("while the page is being opened again its levels lead nowhere: neither in the page left nor in it as it was", async () => {
    const page = await start();
    page.go("a/b");
    await router.navigate("/last");
    inside.leave(page.id);
    const left = openPage("the last page");
    left.go("c/d");
    const moves = [vi.spyOn(page, "go"), vi.spyOn(left, "go")];
    // The router says that it moved more than once.
    between = () => inside.look();
    await back(3);
    between = () => undefined;
    expect(where()).toBe("/page");
    await forward();
    inside.leave(left.id);
    await back();
    await forward();
    const again = openPage("the page again");
    await still();
    moves.forEach((move) => expect(move).not.toHaveBeenCalled());
    expect(again.at).toBeUndefined();
    await back();
    expect(where()).toBe("/first");
  });

  it("nor do they when the page after it was never shown", async () => {
    const page = await start();
    page.go("a/b");
    await router.navigate("/last");
    inside.leave(page.id);
    const move = vi.spyOn(page, "go");
    await back();
    await forward();
    const again = openPage("the page again");
    await still();
    expect(move).not.toHaveBeenCalled();
    expect(again.at).toBeUndefined();
  });

  it("held on the way back INTO a page at a level inside it, one stays on the page one is on", async () => {
    const page = await start();
    page.go("a/b");
    await router.navigate("/last");
    const other = openPage("the last page");
    other.unsaved();
    await back();
    expect(router.state.blockers.get("leave")?.state).toBe("blocked");
    other.answer("reset");
    await still();
    expect(where()).toBe("/last");
    expect(window.location.pathname).toBe("/last");
  });
});

describe("the page loaded again inside a widget", () => {
  it("opens at the page itself: Back leaves it, and Forward leads nowhere", async () => {
    const page = await start();
    page.go("a");
    page.go("a/b");
    unload();
    opened = [];
    await load();
    expect(opened).toEqual(["/page"]);
    const again = openPage("after the reload");
    await forward();
    expect(again.at).toBeUndefined();
    expect(opened).toEqual(["/page"]);
    await back();
    expect(where()).toBe("/first");
  });

  it("asks before unsaved changes are left, and Keep keeps them, as if it had not been", async () => {
    const page = await start();
    page.go("a/b");
    unload();
    await load();
    const again = openPage("after the reload");
    again.unsaved();
    again.go("c");
    again.go(undefined);
    await still();
    await back();
    again.answer("reset");
    await still();
    expect(where()).toBe("/page");
    expect(window.location.pathname).toBe("/page");
    again.go("c");
    await back();
    expect(again.at).toBeUndefined();
  });

  it("where the history does not lead back to the page any more, it starts at this entry", async () => {
    const page = await start();
    page.go("a");
    unload();
    const gone = vi.spyOn(window.history, "go").mockImplementation(() => undefined);
    vi.useFakeTimers();
    const begun = load();
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    gone.mockRestore();
    await begun;
    const again = openPage("after the reload");
    again.go("c");
    await back();
    expect(again.at).toBeUndefined();
    expect(where()).toBe("/page");
  });
});
