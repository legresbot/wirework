/**
 * A WIDGET ADDED IN THE DIALOG (doc/ADR/0026-customization-ux.md "Adding a widget"): choose, one or two fields, Add —
 * where it goes, what is asked before something typed is lost, whose the keyboard is, and how the dialog is moved and
 * sized. How it looks, and the whole way with the keyboard, are the stories' and the e2e's.
 */
import { StrictMode, useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { AddLock } from "@wirework/builder";
import { createStore } from "@wirework/store";
import type { WidgetAsked } from "../use-add-dialog";
import { WidgetBuilder } from "../widget-builder";
import { reactionFieldId, settingFieldId } from "../widget-form";
import { actions, card, contracts, counter, dial, registryWith } from "./fixtures";
import { findQuestion, isAsked, openStep } from "./in-dialog";

const onAdd = vi.fn<(...added: unknown[]) => unknown>();

interface GivenProps {
  asked?: WidgetAsked;
  spot?: string;
  addLock?: AddLock;
}

/** A page with a button that asks for a new widget, as the strip and the layout do. */
function Page({ asked: at = {}, spot, addLock }: GivenProps) {
  const [asked, setAsked] = useState<WidgetAsked>();
  const [given] = useState(() => {
    const registered = actions();
    registered.register({ name: "levels/apply", description: "Apply the level: at once", handler: () => undefined });
    return { registry: registryWith(counter, dial, card), contracts: contracts(), actions: registered };
  });
  const [store] = useState(() => createStore({ viewModels: { pages: {}, widgets: {} } }));
  return (
    <>
      <button type="button" onClick={({ currentTarget }) => setAsked({ opener: currentTarget, ...at })}>
        Add a widget
      </button>
      <WidgetBuilder
        {...given}
        store={store}
        page="demo"
        onAdd={onAdd}
        addLock={addLock}
        asked={asked}
        spot={spot}
        onClose={() => setAsked(undefined)}
      />
    </>
  );
}

const opener = () => screen.getByRole("button", { name: "Add a widget" });
function open(given: GivenProps = {}) {
  render(<Page {...given} />);
  opener().focus();
  fireEvent.click(opener());
  return screen.getByTestId("widget-builder");
}
const search = () => screen.getByTestId<HTMLInputElement>("widget-search");
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });
const press = (key: string, on: Element = document.activeElement ?? document.body) => fireEvent.keyDown(on, { key });
const take = (name: string) => {
  type(search(), name);
  press("Enter", search());
};
const label = () => screen.getByTestId<HTMLInputElement>(settingFieldId("label"));
const isOpen = () => screen.queryByTestId("widget-builder") !== null;
const said = () => screen.getByTestId("add-widget-missing").textContent;

beforeEach(() => {
  localStorage.clear();
  onAdd.mockReset();
});

describe("a widget is chosen", () => {
  it("in groups by what it is for, or by a word and Enter, which says what it takes", () => {
    const dialog = open();
    expect(document.activeElement).toBe(search());
    const groups = within(dialog).getAllByTestId("widget-group");
    expect(groups.map(({ dataset }) => dataset["group"])).toEqual(["others"]);
    type(search(), "dial");
    expect(screen.getByRole("status").textContent).toBe("1 found. Enter takes Dial.");
    press("Enter", search());
    expect(within(dialog).getByRole("heading", { name: "Dial" })).toBeDefined();
    expect(document.activeElement).toBe(label());
  });

  it("says that nothing matches, and Enter then takes nothing", () => {
    open();
    take("spaceship");
    expect(screen.getByTestId("widget-palette-empty").textContent).toBe("No widget matches “spaceship”.");
    expect(screen.getByRole("status").textContent).toBe("No widget matches.");
    expect(screen.queryByTestId("add-widget")).toBeNull();
  });

  it("and can be another one after all: the way back keeps what was typed until another is taken", () => {
    open();
    take("dial");
    type(label(), "Volume");
    fireEvent.click(screen.getByTestId("dialog-back"));
    expect(document.activeElement).toBe(search());
    take("dial");
    expect(label().value).toBe("Volume");
    fireEvent.click(screen.getByTestId("dialog-back"));
    take("counter");
    expect(label().value).toBe("");
  });
});

describe("a widget is added", () => {
  it("regression: at the place it was asked for: that is what the dialog says", () => {
    open({ asked: { place: { area: "empty-1" } }, spot: "Empty area 1" });
    expect(said()).toBe("Goes into Empty area 1.");
    take("dial");
    expect(said()).toBe("Goes into Empty area 1.");
  });

  it("asked for nowhere in particular, says where it goes and what can be done about it", () => {
    open({ spot: "a new row at the end" });
    expect(said()).toBe("Goes into a new row at the end. Drag it where you want it.");
  });

  it("where the layout has no name for its spot, says that it comes after everything else", () => {
    open();
    expect(said()).toBe("Goes to the end. Drag it where you want it.");
  });

  it("with Enter in its field, as with Add: once, and the dialog is gone", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    press("Enter", label());
    expect(onAdd).toHaveBeenCalledExactlyOnceWith("dial", expect.anything(), { label: "Volume" });
    expect(isOpen()).toBe(false);
    expect(await screen.findByText("Added “Dial” to the page. It is kept when you save")).toBeDefined();
  });

  it("by Add from any step: what is set there goes with it", () => {
    open();
    take("dial");
    openStep("settings");
    type(label(), "Volume");
    openStep("conditions");
    fireEvent.click(screen.getByTestId("add-widget"));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith("dial", expect.anything(), { label: "Volume" });
  });

  it("regression: not by an Enter that is held a little long: that picks the widget, and is let go before it is an answer", () => {
    open();
    type(search(), "dial");
    press("Enter", search());
    const again = () => fireEvent.keyDown(label(), { key: "Enter", repeat: true });
    // Nobody hears of it: not the form, nor a button that has the keyboard by now.
    expect([again(), again()]).toEqual([false, false]);
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.keyUp(label(), { key: "Enter" });
    press("Enter", label());
    expect(onAdd).toHaveBeenCalledTimes(1);
    // … and the same after the last one: the button that opened the dialog has the keyboard, and opens nothing.
    expect(fireEvent.keyDown(opener(), { key: "Enter", repeat: true })).toBe(false);
    fireEvent.keyUp(opener(), { key: "Enter" });
    expect(fireEvent.keyDown(opener(), { key: "Enter", repeat: true })).toBe(true);
  });

  it("only when it has what it needs: the dialog says what is missing, and Enter does nothing before that", () => {
    open();
    take("counter");
    expect(said()).toBe("Still needed: what happens when it is changed.");
    expect(screen.getByTestId<HTMLButtonElement>("add-widget").disabled).toBe(true);
    press("Enter", label());
    expect(onAdd).not.toHaveBeenCalled();
    fireEvent.mouseDown(within(screen.getByTestId(reactionFieldId("changed", "call"))).getByRole("combobox"));
    fireEvent.click(screen.getByTitle("levels/apply"));
    press("Enter", label());
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(
      "counter",
      { inputs: { value: "demo.counter.value" }, on: { changed: [{ call: "levels/apply" }] } },
      {},
    );
  });

  it("not where the page takes none: it says so, and what was typed is still there", async () => {
    onAdd.mockReturnValue(false);
    open();
    take("dial");
    type(label(), "Volume");
    fireEvent.click(screen.getByTestId("add-widget"));
    expect(await screen.findByText("Not added: this page cannot be changed now.")).toBeDefined();
    expect(label().value).toBe("Volume");
  });

  it("not while the host takes none, and the dialog says why", () => {
    open({ addLock: "permission" });
    expect(screen.getByTestId("add-widget-locked").textContent).toBe("Your permissions do not include changing pages.");
    take("dial");
    const add = screen.getByTestId<HTMLButtonElement>("add-widget");
    expect(add.disabled).toBe(true);
    // The button itself says why, too.
    expect(document.getElementById(add.getAttribute("aria-describedby") ?? "")?.textContent).toBe(
      "Your permissions do not include changing pages.",
    );
  });
});

describe("the dialog is closed", () => {
  it("at once by Escape or its cross while nothing is typed, and the button it came from has the keyboard again", async () => {
    open();
    take("dial");
    press("Escape");
    expect(isOpen()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(opener()));
    fireEvent.click(opener());
    fireEvent.click(screen.getByTestId("dialog-close"));
    expect(isOpen()).toBe(false);
    expect(isAsked()).toBe(false);
  });

  /** Something of the page, beside the dialog; it has the keyboard. */
  const onPage = (html: string): HTMLElement => {
    const around = document.createElement("div");
    around.innerHTML = html;
    document.body.append(around);
    onTestFinished(() => around.remove());
    const element = around.querySelector<HTMLElement>("[data-focus]");
    if (element === null) throw new Error("nothing gets the keyboard");
    element.focus();
    expect(document.activeElement).toBe(element);
    return element;
  };

  it.each([
    ["its ground", '<div tabindex="-1" data-focus></div>'],
    ["a button of it", "<button data-focus>Refresh</button>"],
  ])("regression: by Escape, too, after a press on the page: on %s", (_, html) => {
    open();
    take("dial");
    press("Escape", onPage(html));
    expect(isOpen()).toBe(false);
  });

  it("regression: by Escape, too, while nothing at all has the keyboard", () => {
    open();
    take("dial");
    act(() => label().blur());
    press("Escape", document.body);
    expect(isOpen()).toBe(false);
  });

  it.each([
    ["a field", "<input data-focus>"],
    ["a list that is open", '<div aria-expanded="true"><button data-focus>Choose</button></div>'],
    ["a menu", '<ul role="menu"><li tabindex="-1" data-focus>Copy</li></ul>'],
    ["another dialog", '<div role="dialog"><button data-focus>OK</button></div>'],
  ])("regression: not by an Escape for %s of the page", (_, html) => {
    open();
    press("Escape", onPage(html));
    expect(isOpen()).toBe(true);
  });

  it("not by an Escape that something of the page has taken", () => {
    open();
    const element = onPage('<div tabindex="-1" data-focus></div>');
    element.addEventListener("keydown", (event) => event.preventDefault());
    press("Escape", element);
    expect(isOpen()).toBe(true);
  });

  it("regression: one Escape answers a question alone, wherever the keyboard is: the dialog under it stays", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    press("Escape");
    await findQuestion();
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    press("Escape", document.body);
    await waitFor(() => expect(isAsked()).toBe(false));
    expect(label().value).toBe("Volume");
  });

  it("regression: nor does the Escape that answers a question of the page close the dialog, with nothing typed in it", () => {
    open();
    const question = onPage('<div role="dialog" aria-modal="true"><button data-focus>Keep editing</button></div>');
    question.blur();
    document.body.addEventListener("keydown", () => question.parentElement?.remove(), { once: true });
    press("Escape", document.body);
    expect(question.isConnected).toBe(false);
    expect(isOpen()).toBe(true);
  });

  it("regression: but one that was answered, and is only kept out of sight, holds back no Escape", () => {
    open();
    onPage(
      '<style>.away { display: none }</style><div class="away"><div role="dialog" aria-modal="true"></div></div><p tabindex="-1" data-focus></p>',
    );
    press("Escape");
    expect(isOpen()).toBe(false);
  });

  it("regression: “Go on” answered by an Enter that is held adds nothing: the form has the keyboard again by then", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    press("Escape");
    fireEvent.click(within(await findQuestion()).getByRole("button", { name: "Go on" }));
    await waitFor(() => expect(isAsked()).toBe(false));
    expect(fireEvent.keyDown(label(), { key: "Enter", repeat: true })).toBe(false);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("regression: with two open the one used last is in front, and has the Escape on the page", () => {
    render(
      <>
        <Page />
        <Page />
      </>,
    );
    for (const button of screen.getAllByRole("button", { name: "Add a widget" })) fireEvent.click(button);
    const [first, second] = screen.getAllByTestId("widget-builder");
    if (first === undefined || second === undefined) throw new Error("two dialogs are asked for");
    const inFront = () => [first, second].map(({ parentElement }) => parentElement?.dataset["front"]);
    expect(inFront()).toEqual(["false", "true"]);
    act(() => within(first).getByTestId("widget-search").focus());
    expect(inFront()).toEqual(["true", "false"]);
    // Its title gives the keyboard to nothing, and is pressed all the same.
    fireEvent.pointerDown(within(second).getByTestId("dialog-head"), { button: 0 });
    expect(inFront()).toEqual(["false", "true"]);
    fireEvent.pointerDown(within(first).getByTestId("dialog-head"), { button: 0 });
    expect(inFront()).toEqual(["true", "false"]);
    act(() => within(first).getByTestId("widget-search").blur());
    press("Escape", document.body);
    expect([first.isConnected, second.isConnected]).toEqual([false, true]);
    expect(second.parentElement?.dataset["front"]).toBe("true");
    press("Escape", document.body);
    expect(isOpen()).toBe(false);
  });

  it("gives the keyboard to the button it was opened with, wherever that was when it came", async () => {
    render(<Page />);
    act(() => opener().blur());
    fireEvent.click(opener());
    press("Escape");
    expect(isOpen()).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(opener()));
  });

  it("regression: the question has the keyboard on “Go on”: one Enter too many loses nothing", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    press("Escape");
    const question = await findQuestion();
    await waitFor(() => expect(document.activeElement).toBe(within(question).getByRole("button", { name: "Go on" })));
  });

  it("regression: asks first when something was typed; Go on keeps it all", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    press("Escape");
    const question = await findQuestion();
    expect(question.textContent).toContain("Close without adding the widget?");
    fireEvent.click(within(question).getByRole("button", { name: "Go on" }));
    expect(label().value).toBe("Volume");
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("regression: asks also from the list of widgets, for the form behind it is still there", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    fireEvent.click(screen.getByTestId("dialog-back"));
    press("Escape");
    expect(await findQuestion()).toBeDefined();
  });

  it("with Close, forgets it, and the button it came from has the keyboard again", async () => {
    open();
    take("dial");
    type(label(), "Volume");
    press("Escape");
    fireEvent.click(within(await findQuestion()).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(isOpen()).toBe(false));
    await waitFor(() => expect(document.activeElement).toBe(opener()));
    fireEvent.click(opener());
    expect(screen.getByTestId("widget-chooser")).toBeDefined();
    take("dial");
    expect(label().value).toBe("");
  });

  it("leaves Escape to a list that is open in it", () => {
    const dialog = open();
    take("dial");
    const field = label();
    field.addEventListener("keydown", (event) => event.preventDefault());
    press("Escape", field);
    expect(dialog.isConnected).toBe(true);
  });

  it("does not take a word that is being composed for an answer", () => {
    open();
    take("dial");
    fireEvent.keyDown(label(), { key: "Enter", isComposing: true });
    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe("more options", () => {
  it("are there in steps, in any order, and fewer are what was asked first", () => {
    open();
    take("dial");
    const more = screen.getByTestId("dialog-more");
    expect([more.textContent, more.getAttribute("aria-expanded")]).toEqual(["More options", "false"]);
    fireEvent.click(more);
    const steps = within(screen.getByRole("navigation", { name: "Options" })).getAllByRole("button");
    expect(steps.map((step) => step.textContent)).toEqual([
      "The basicsasked first",
      "How it looks1 setting",
      "Data it shows1 place",
      "What happens1 set",
      "When it showsalways",
    ]);
    expect(screen.getByTestId("widget-step-settings").getAttribute("aria-current")).toBe("step");
    type(label(), "Volume");
    openStep("conditions");
    openStep("first");
    expect(label().value).toBe("Volume");
    expect(more.textContent).toBe("Fewer options");
    fireEvent.click(more);
    expect(screen.queryByRole("navigation", { name: "Options" })).toBeNull();
    expect(label().value).toBe("Volume");
  });

  it("are no form that Enter sends: with everything in sight it is no answer", () => {
    open();
    take("dial");
    openStep("settings");
    press("Enter", label());
    expect(onAdd).not.toHaveBeenCalled();
  });
});

describe("the dialog's frame", () => {
  const ROOM = { width: 1000, height: 700 };
  /** jsdom lays nothing out: the room and the dialog are as large as a test says. */
  const laidOut = (dialog = { width: 400, height: 300 }) => {
    const sizes = (name: "width" | "height") =>
      function (this: HTMLElement) {
        if (this.classList.contains("ww-widget-dialog-room")) return ROOM[name];
        return this.classList.contains("ww-widget-dialog") ? dialog[name] : 0;
      };
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(sizes("width"));
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(sizes("height"));
    return () => vi.restoreAllMocks();
  };
  const beside = { left: 100, top: 200, right: 200, bottom: 250 };
  const place = { area: "empty-1" };
  const at = ({ style }: HTMLElement) => [style.left, style.top];
  const drag = (element: HTMLElement, by: [number, number]) => {
    fireEvent.pointerDown(element, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(element, { pointerId: 1, clientX: 10 + by[0], clientY: 10 + by[1] });
    fireEvent.pointerUp(element, { pointerId: 1 });
    // Let go, it stays: whatever the pointer does next.
    fireEvent.pointerMove(element, { pointerId: 1, clientX: 900, clientY: 900 });
  };

  it("stands beside the place it is about, is dragged by its title, and stays there for another widget", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside, place } });
    expect(at(dialog)).toEqual(["212px", "200px"]);
    drag(screen.getByTestId("dialog-head"), [50, -30]);
    expect(at(dialog)).toEqual(["262px", "170px"]);
    take("dial");
    expect(at(dialog)).toEqual(["262px", "170px"]);
    restore();
  });

  it("regression: is never dragged under the bar above it, nor out of the window", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside, place } });
    drag(screen.getByTestId("dialog-head"), [-5000, -5000]);
    expect(at(dialog)).toEqual(["0px", "0px"]);
    drag(screen.getByTestId("dialog-head"), [5000, 5000]);
    expect(at(dialog)).toEqual(["600px", "400px"]);
    restore();
  });

  it("regression: finds its place anew for another place, though it was dragged away from the first", () => {
    const restore = laidOut();
    const { rerender } = render(<Page asked={{ beside, place }} />);
    fireEvent.click(opener());
    const dialog = screen.getByTestId("widget-builder");
    drag(screen.getByTestId("dialog-head"), [300, 100]);
    rerender(<Page asked={{ beside: { left: 100, top: 20, right: 200, bottom: 60 }, place: { area: "empty-2" } }} />);
    act(() => opener().click());
    expect(at(dialog)).toEqual(["212px", "20px"]);
    restore();
  });

  it("regression: asked for in the bar it is under the button, no higher than what is left there, until it is dragged", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside } });
    expect([...at(dialog), dialog.style.maxHeight]).toEqual(["100px", "262px", "calc(100% - 262px)"]);
    take("dial");
    expect([...at(dialog), dialog.style.maxHeight]).toEqual(["100px", "262px", "calc(100% - 262px)"]);
    // Nothing was cut off there: it grows with what is in it, as anywhere.
    drag(screen.getByTestId("dialog-head"), [50, -30]);
    expect([...at(dialog), dialog.style.maxHeight]).toEqual(["150px", "232px", ""]);
    restore();
  });

  describe("held to what is left under the button, and dragged away from there", () => {
    /** What is in it would be 600 high; 438 are left below the button. */
    const held = () => {
      const size = { width: 400, height: 600 };
      const restore = laidOut(size);
      onTestFinished(() => void restore());
      const dialog = open({ asked: { beside } });
      Object.defineProperty(dialog, "offsetHeight", { get: () => (dialog.style.maxHeight === "" ? 600 : 438) });
      drag(screen.getByTestId("dialog-head"), [0, -40]);
      // As high as it was, under the pointer — and never higher than its room, which may become smaller.
      expect([...at(dialog), dialog.style.maxHeight]).toEqual(["100px", "222px", "min(100%, 438px)"]);
      return dialog;
    };

    it("regression: is as high as it was, until something else is in it", () => {
      const dialog = held();
      take("dial");
      expect(dialog.style.maxHeight).toBe("");
    });

    it("regression: has the height it is given, and its own again on two presses", () => {
      const dialog = held();
      drag(screen.getByTestId("dialog-corner"), [0, 40]);
      expect([dialog.style.height, dialog.style.maxHeight]).toEqual(["478px", ""]);
    });

    it("regression: has its own height again on two presses, though it was given none", () => {
      const dialog = held();
      fireEvent.doubleClick(screen.getByTestId("dialog-corner"));
      expect([dialog.style.height, dialog.style.maxHeight]).toEqual(["", ""]);
    });
  });

  /** What a `ResizeObserver` would say, said by the test. */
  const resized = () => {
    const settle: (() => void)[] = [];
    const Idle = window.ResizeObserver;
    onTestFinished(() => void (window.ResizeObserver = Idle));
    window.ResizeObserver = class extends Idle {
      constructor(changed: ResizeObserverCallback) {
        super(changed);
        settle.push(() => changed([], this));
      }
    };
    return () => act(() => settle.at(-1)?.());
  };
  const low = { left: 100, top: 380, right: 200, bottom: 420 };

  it("regression: a form is brought back into its room when it grows, or the window is made smaller", () => {
    const settle = resized();
    const size = { width: 400, height: 300 };
    const restore = laidOut(size);
    const dialog = open({ asked: { beside: low, place } });
    take("dial");
    expect([...at(dialog), dialog.style.maxHeight]).toEqual(["212px", "380px", ""]);
    size.height = 500;
    settle();
    expect(at(dialog)).toEqual(["212px", "200px"]);
    restore();
  });

  it("regression: stays where it is while one types, however long the list gets: that scrolls", () => {
    const settle = resized();
    const size = { width: 400, height: 300 };
    const restore = laidOut(size);
    const dialog = open({ asked: { beside: low, place } });
    size.height = 500;
    settle();
    expect([...at(dialog), dialog.style.maxHeight]).toEqual(["212px", "380px", "calc(100% - 380px)"]);
    restore();
  });

  it("regression: has a height of its own for the list and for a form, and sets none by being made wider", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside, place } });
    drag(screen.getByTestId("dialog-corner"), [100, 0]);
    expect([dialog.style.width, dialog.style.height]).toEqual(["500px", ""]);
    drag(screen.getByTestId("dialog-corner"), [0, 200]);
    expect(dialog.style.height).toBe("500px");
    take("dial");
    expect([dialog.style.width, dialog.style.height]).toEqual(["500px", ""]);
    restore();
  });

  it("does not take a press of its buttons for a drag", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside, place } });
    const cross = screen.getByTestId("dialog-close");
    fireEvent.pointerDown(cross, { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(screen.getByTestId("dialog-head"), { pointerId: 1, clientX: 90, clientY: 90 });
    expect(at(dialog)).toEqual(["212px", "200px"]);
    restore();
  });

  it("regression: has the size it was given the next time it is opened, and its own again on two presses", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside, place } });
    expect([dialog.style.width, dialog.style.height]).toEqual(["400px", ""]);
    drag(screen.getByTestId("dialog-corner"), [100, 40]);
    expect([dialog.style.width, dialog.style.height]).toEqual(["500px", "340px"]);
    fireEvent.click(screen.getByTestId("dialog-close"));
    fireEvent.click(opener());
    const again = screen.getByTestId("widget-builder");
    expect([again.style.width, again.style.height]).toEqual(["500px", "340px"]);
    fireEvent.doubleClick(screen.getByTestId("dialog-corner"));
    expect([again.style.width, again.style.height]).toEqual(["400px", ""]);
    restore();
  });

  it("is sized with the arrow keys, too, and is wider with more options by a width of its own", () => {
    const restore = laidOut();
    const dialog = open({ asked: { beside, place } });
    take("dial");
    const corner = screen.getByRole("button", { name: /^Size of this dialog/ });
    press("ArrowRight", corner);
    expect(dialog.style.width).toBe("416px");
    press("ArrowUp", corner);
    expect(dialog.style.height).toBe("284px");
    fireEvent.click(screen.getByTestId("dialog-more"));
    expect(dialog.style.width).toBe("660px");
    fireEvent.click(screen.getByTestId("dialog-more"));
    expect(dialog.style.width).toBe("416px");
    restore();
  });

  it("on a narrow window is a sheet: no place and no size of its own, and no keyboard over it at once", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        Object.assign(new EventTarget(), { matches: query.includes("max-width: 37.5rem"), media: query }) as never,
    );
    vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    const dialog = open({ asked: { beside, place } });
    expect(dialog.dataset["sheet"]).toBe("true");
    expect(dialog.getAttribute("style")).toBeNull();
    expect(screen.queryByTestId("dialog-corner")).toBeNull();
    expect(document.activeElement).toBe(dialog);
    vi.restoreAllMocks();
  });

  it("regression: on a narrow window brings the place it is about above the sheet", () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        Object.assign(new EventTarget(), { matches: query.includes("max-width: 37.5rem"), media: query }) as never,
    );
    const restore = laidOut({ width: 390, height: window.innerHeight - 200 });
    const scrolled = vi.spyOn(window, "scrollBy").mockImplementation(() => undefined);
    render(
      <StrictMode>
        <Page asked={{ beside, place }} />
      </StrictMode>,
    );
    fireEvent.click(opener());
    // Once: where the place was is known from the press, and it is somewhere else by then.
    expect(scrolled.mock.calls).toEqual([[{ top: 250 + 12 - 200 }]]);
    restore();
  });
});

it("regression: asked for at another place while it is open, it is about that place, and keeps what was typed", () => {
  const { rerender } = render(<Page asked={{ place: { area: "empty-1" } }} spot="Empty area 1" />);
  fireEvent.click(opener());
  take("dial");
  type(label(), "Volume");
  rerender(<Page asked={{ place: { area: "empty-2" } }} spot="Empty area 2" />);
  act(() => opener().click());
  expect(said()).toBe("Goes into Empty area 2.");
  expect(label().value).toBe("Volume");
});

it("regression: two forms may be open at once: a press on a word leads into its own", () => {
  render(
    <>
      <Page />
      <Page />
    </>,
  );
  const dialogs = screen.getAllByRole("button", { name: "Add a widget" }).map((button, index) => {
    fireEvent.click(button);
    const dialog = screen.getAllByTestId("widget-builder")[index];
    if (dialog === undefined) throw new Error("no dialog came");
    const field = within(dialog).getByTestId("widget-search");
    type(field, "dial");
    press("Enter", field);
    fireEvent.keyUp(document.body, { key: "Enter" });
    return dialog;
  });
  for (const dialog of dialogs) {
    expect(within(dialog).getByLabelText("Label")).toBe(within(dialog).getByTestId(settingFieldId("label")));
  }
  const ids = [...document.querySelectorAll("[id]")].map(({ id }) => id);
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
});
