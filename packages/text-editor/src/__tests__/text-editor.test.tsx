/**
 * The editor and its comparison, as they are drawn (doc/ADR/0033-page-structure-as-text.md): what they hold
 * on to while the page around them changes — the marks when somebody else saves, a comparison asked for before there is
 * a text —, what the dialog does with Undo and Redo, and that nothing of it is left behind. How it looks, and what a
 * person does with it, is in the stories.
 */
import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { redo, undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { groupsIn } from "../marks";
import { TextEditor, type TextEditorProps } from "../text-editor";

const SAVED = ["{", '  "a": 1,', '  "b": 2,', '  "c": 3', "}"].join("\n");

/** The caller holds the comparison: open, or closed. */
const CLOSED = { open: false, onClose: vi.fn() };
const COMPARING = { comparison: { open: true, onClose: vi.fn() } };

/** Gives back what it is told, as whoever shows an editor does — until the test hands in another text. */
function Caller({ value: given, onChange, ...input }: TextEditorProps) {
  const [held, hold] = useState({ given, value: given });
  if (held.given !== given) hold({ given, value: given });
  const change = (value: string) => {
    onChange(value);
    hold({ given, value });
  };
  return <TextEditor {...input} value={held.value} onChange={change} />;
}

function drawn(props: Partial<TextEditorProps> = {}) {
  const input: TextEditorProps = {
    value: SAVED,
    compareWith: SAVED,
    onChange: vi.fn(),
    name: "The text",
    language: "json",
    comparison: CLOSED,
    ...props,
  };
  const { rerender, unmount } = render(<Caller {...input} />);
  return {
    again: (next: Partial<TextEditorProps>) => rerender(<Caller {...input} {...next} />),
    unmount,
  };
}

/** The CodeMirror view that stands in an element. */
function viewIn(testId: string): EditorView {
  const view = EditorView.findFromDOM(screen.getByTestId(testId));
  if (view === null) throw new Error(`there is no editor in ${testId}`);
  return view;
}
const textIn = (testId: string) => viewIn(testId).state.doc.toString();
const [EDITOR, NOW, LEFT] = ["text-editor-text", "text-editor-compare-now", "text-editor-compare-with"];
/** What the browser's own menu sends for its Undo and Redo. */
const inputOf = (inputType: string) => new InputEvent("beforeinput", { inputType, bubbles: true, cancelable: true });
const said = () => screen.getByTestId("text-editor-differences").textContent;

describe("the editor", () => {
  /** The line the BROWSER's caret is in, which is where a key writes. */
  const browsersLine = () => {
    const node = getSelection()?.focusNode;
    return (node instanceof Element ? node : node?.parentElement)?.closest(".cm-line")?.textContent ?? "";
  };
  /** The person wrote in the first line, and went on to the difference with the button: the keyboard is there. */
  const atTheButton = async () => {
    drawn({ value: SAVED.replace("3", "30") });
    const next = await screen.findByRole("button", { name: "Next difference" });
    const view = viewIn(EDITOR);
    view.focus();
    view.dispatch({ selection: { anchor: 0 } });
    expect(browsersLine()).toBe(view.state.doc.line(1).text);
    next.focus();
    fireEvent.click(next);
    return view;
  };

  it("regression: the text takes the keyboard's focus at the difference that was gone to, not where one wrote before", async () => {
    const view = await atTheButton();
    view.contentDOM.focus();
    expect(browsersLine()).toContain("30");
  });

  it.each([{ key: "z" }, { key: "я", keyCode: 90 }])(
    "regression: is taken back from the buttons above it, whatever the letters of the keyboard are ($key)",
    async (letter) => {
      const view = await atTheButton();
      const text = view.state.doc.toString();
      view.dispatch({ ...view.state.replaceSelection("x"), userEvent: "input.type" });
      fireEvent.keyDown(screen.getByRole("button", { name: "Next difference" }), { ...letter, ctrlKey: true });
      expect(view.state.doc.toString()).toBe(text);
    },
  );

  it("leaves the caret to a press, which puts it where it is pressed", async () => {
    const view = await atTheButton();
    fireEvent.pointerDown(view.contentDOM);
    view.contentDOM.focus();
    expect(browsersLine()).not.toContain("30");
  });

  it("says a host's own words, and its own where the host has none", async () => {
    drawn({ name: "Der Text", labels: { nextDifference: "Weiter" } });
    expect(await screen.findByRole("textbox", { name: "Der Text" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Weiter" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Previous difference" })).toBeDefined();
  });

  it("is taken down with what shows it", async () => {
    const { unmount } = drawn();
    await screen.findByTestId(EDITOR);
    const view = viewIn(EDITOR);
    const destroy = vi.spyOn(EditorView.prototype, "destroy");
    unmount();
    expect(destroy.mock.contexts).toContain(view);
    destroy.mockRestore();
  });

  it("marks what differs from the layout somebody else has saved meanwhile", async () => {
    const value = SAVED.replace("1", "10");
    const { again } = drawn({ value });
    await waitFor(() => expect(said()).toBe("Difference 1 of 1"));
    again({ value, compareWith: SAVED.replace("3", "30") });
    await waitFor(() => expect(said()).toBe("Difference 1 of 2"));
    // … and is what they saved, when that is what is written here: not a change any more.
    again({ value, compareWith: value });
    await waitFor(() => expect(said()).toBe("No differences"));
  });
});

describe("what somebody else saves while the text is open", () => {
  const theirs = SAVED.replace("3", "30");
  const editor = () => viewIn(EDITOR);
  /** The person changes "a", which the component above is told and gives back. */
  const write = () =>
    editor().dispatch({ changes: { from: editor().state.doc.line(2).to - 1, insert: "0" }, userEvent: "input.type" });
  const mine = SAVED.replace("1", "10");
  const bringBack = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Bring back/ });

  it("regression: is no step of the person's: Undo does not go into it", async () => {
    const { again } = drawn();
    await screen.findByTestId(EDITOR);
    act(() => again({ value: theirs, compareWith: theirs }));
    expect(textIn(EDITOR)).toBe(theirs);
    act(() => void undo(editor()));
    expect(textIn(EDITOR)).toBe(theirs);
    expect(said()).toBe("No differences");
  });

  it("regression: leaves Undo and Redo the person's own steps, each where it was done", async () => {
    const { again } = drawn();
    await screen.findByTestId(EDITOR);
    act(write);
    again({ value: mine });
    // They save while the text is another: it stays, and is compared with theirs.
    act(() => again({ value: mine, compareWith: theirs }));
    expect(textIn(EDITOR)).toBe(mine);
    // Taken back, it follows the page, which is theirs by now.
    act(() => void undo(editor()));
    expect(textIn(EDITOR)).toBe(SAVED);
    act(() => again({ value: theirs, compareWith: theirs }));
    act(() => void undo(editor()));
    expect(textIn(EDITOR)).toBe(theirs);
    act(() => void redo(editor()));
    expect(textIn(EDITOR)).toBe(theirs.replace("1", "10"));
  });

  it("regression: leaves the caret in its line, and what was undone last to be brought back", async () => {
    const { again } = drawn();
    await screen.findByTestId(EDITOR);
    act(write);
    again({ value: mine });
    fireEvent.click(screen.getByTestId("text-editor-undo"));
    expect(textIn(EDITOR)).toBe(SAVED);
    act(() => again({ value: theirs, compareWith: theirs }));
    const { doc, selection } = editor().state;
    expect(doc.lineAt(selection.main.head).number).toBe(2);
    expect(bringBack().disabled).toBe(false);
    fireEvent.click(bringBack());
    expect(textIn(EDITOR)).toBe(theirs.replace("1", "10"));
  });
});

describe("another text of the caller's, which nobody typed here", () => {
  const theirs = SAVED.replace("3", "30");
  const editor = () => viewIn(EDITOR);
  const write = () => act(() => editor().dispatch({ changes: { from: 0, insert: " " }, userEvent: "input.type" }));
  const undoAll = () => act(() => void (undo(editor()) && undo(editor())));

  it("leaves Undo what the person typed before it, and that alone", async () => {
    const { again } = drawn();
    await screen.findByTestId(EDITOR);
    write();
    again({ value: ` ${theirs}` });
    undoAll();
    expect(textIn(EDITOR)).toBe(theirs);
  });

  it("regression: is where Undo begins again for a caller who takes it back itself, and what is typed after it is ours", async () => {
    const onChange = vi.fn();
    const { again } = drawn({ onChange, undoneByCaller: true });
    await screen.findByTestId(EDITOR);
    const { from, to } = editor().state.doc.line(3);
    act(() => editor().dispatch({ changes: { from, to: to + 1 }, userEvent: "delete.line" }));
    // The line is there again, by the caller's own Undo: one more from here would be one too many.
    again({ value: theirs, onChange, undoneByCaller: true });
    onChange.mockClear();
    undoAll();
    expect(textIn(EDITOR)).toBe(theirs);
    act(() => void redo(editor()));
    expect(textIn(EDITOR)).toBe(theirs);
    expect(onChange).not.toHaveBeenCalled();
    write();
    undoAll();
    expect(textIn(EDITOR)).toBe(theirs);
  });

  it("leads nobody away from where they are when it is such a caller's step: they did it themselves", async () => {
    const { again } = drawn({ undoneByCaller: true });
    await screen.findByTestId(EDITOR);
    act(() => again({ value: theirs, undoneByCaller: true }));
    expect(said()).toBe("1 difference");
  });

  it("regression: is no step of such a caller's when it is what they made of the text that was typed", async () => {
    const longest = SAVED.length + 1;
    function Short() {
      const [value, setValue] = useState(SAVED);
      const cut = (text: string) => setValue(text.slice(0, longest));
      return <TextEditor name="The text" value={value} onChange={cut} undoneByCaller />;
    }
    render(<Short />);
    write();
    write();
    expect(textIn(EDITOR)).toBe(`  ${SAVED}`.slice(0, longest));
    undoAll();
    expect(textIn(EDITOR)).toBe(SAVED);
  });

  it("is no step of such a caller's when it answers to what is typed, or somebody else has saved", async () => {
    const { again } = drawn({ undoneByCaller: true });
    await screen.findByTestId(EDITOR);
    write();
    again({ value: ` ${theirs}`, compareWith: theirs, undoneByCaller: true });
    expect(textIn(EDITOR)).toBe(` ${theirs}`);
    undoAll();
    expect(textIn(EDITOR)).toBe(theirs);
  });
});

describe("a place that is asked for beside the text", () => {
  const framed = () => [...document.querySelectorAll(".ww-text-found")].map((line) => line.textContent.trim());

  it("is shown and framed until the caret goes on, each time it is asked for, and the keyboard stays", async () => {
    const onChange = vi.fn();
    const { again } = drawn({ onChange });
    const view = viewIn(EDITOR);
    again({ onChange, find: { text: '"b"' } });
    expect(framed()).toEqual(['"b": 2,']);
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(3);
    expect(document.activeElement).toBe(document.body);
    act(() => view.dispatch({ selection: { anchor: 0 } }));
    expect(framed()).toEqual([]);
    again({ onChange, find: { text: '"b"' } });
    expect(framed()).toEqual(['"b": 2,']);
    // What nobody wrote is nowhere: the text stays where it is.
    again({ onChange, find: { text: '"nowhere"' } });
    expect(view.state.doc.lineAt(view.state.selection.main.head).number).toBe(3);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("is looked for in the text that comes with it", async () => {
    const { again } = drawn({ undoneByCaller: true });
    await screen.findByTestId(EDITOR);
    again({ value: SAVED.replace('"c"', '"new"'), undoneByCaller: true, find: { text: '"new"' } });
    expect(framed()).toEqual(['"new": 3']);
  });
});

describe.each([
  ["side by side", 1200],
  ["one above the other, without the room for two", 300],
])("the comparison, %s", (_how, width) => {
  /** jsdom lays nothing out: the element the comparison stands in is said to be so wide. */
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("ww-compare-sides") ? width : 0;
    });
  });
  afterEach(() => void vi.restoreAllMocks());

  /** "a" and "c" changed. */
  const value = SAVED.replace("1", "10").replace("3", "30");
  const inTheDialog = () => screen.getByTestId("text-editor-compare-differences").textContent;
  const caretAt = (testId: string) => {
    const { doc, selection } = viewIn(testId).state;
    return doc.lineAt(selection.main.head).text;
  };

  it("regression: asked for before the editor is there it waits for it, and holds the text", async () => {
    drawn({ value, ...COMPARING });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    expect(inTheDialog()).toBe("Difference 1 of 2");
  });

  it("regression: is brought into sight when it opens, on a phone that shows a part of the page only", async () => {
    const brought = vi.spyOn(Element.prototype, "scrollIntoView");
    const { again } = drawn({ value });
    expect(brought).not.toHaveBeenCalled();
    again({ value, ...COMPARING });
    await waitFor(() => expect(brought).toHaveBeenCalledTimes(1));
    expect(brought.mock.contexts[0]).toBe(screen.getByTestId(NOW).closest("[data-resizable]"));
    expect(brought).toHaveBeenCalledWith({ block: "nearest", inline: "center" });
  });

  it("opens on the difference the editor is at, and on the first where it is at none", async () => {
    const { again } = drawn({ value });
    viewIn(EDITOR).dispatch({ selection: { anchor: value.indexOf('"b"') } });
    again({ value, ...COMPARING });
    await waitFor(() => expect(caretAt(NOW)).toBe('  "a": 10,'));
    expect(caretAt(EDITOR)).toBe('  "a": 10,');
    again({ value });
    await waitFor(() => expect(screen.queryByTestId(NOW)).toBeNull());
    viewIn(EDITOR).dispatch({ selection: { anchor: value.indexOf("30") } });
    again({ value, ...COMPARING });
    await waitFor(() => expect(caretAt(NOW)).toBe('  "c": 30'));
    expect(inTheDialog()).toBe("Difference 2 of 2");
  });

  it("takes back and does again what was done in the text, from the keys and from the browser's menu", async () => {
    drawn({ value, ...COMPARING });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    const [now, main] = [viewIn(NOW), viewIn(EDITOR)];
    now.dispatch({ ...now.state.replaceSelection(" "), userEvent: "input.type" });
    const changed = textIn(NOW);
    expect(changed).not.toBe(value);
    const steps: [() => unknown, string][] = [
      [() => fireEvent.keyDown(now.contentDOM, { key: "z", ctrlKey: true }), value],
      [() => fireEvent.keyDown(now.contentDOM, { key: "y", ctrlKey: true }), changed],
      [() => fireEvent(now.contentDOM, inputOf("historyUndo")), value],
      [() => fireEvent(now.contentDOM, inputOf("historyRedo")), changed],
    ];
    for (const [step, text] of steps) {
      step();
      expect(now.state.doc.toString()).toBe(text);
      expect(main.state.doc.toString()).toBe(text);
    }
  });

  it("compares with what somebody else has saved meanwhile", async () => {
    const { again } = drawn({ value, ...COMPARING });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    const saved = SAVED.replace("1", "10");
    again({ value, compareWith: saved, ...COMPARING });
    await waitFor(() => expect(groupsIn(viewIn(NOW).state)).toHaveLength(1));
    await waitFor(() => expect(inTheDialog()).toBe("1 difference"));
  });

  it("leaves no view behind when it is closed", async () => {
    const { again } = drawn({ value });
    again({ value, ...COMPARING });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    const views = [NOW, LEFT].flatMap((testId) => (screen.queryByTestId(testId) === null ? [] : [viewIn(testId)]));
    expect(views).toHaveLength(width > 1000 ? 2 : 1);
    const destroy = vi.spyOn(EditorView.prototype, "destroy");
    again({ value });
    await waitFor(() => expect(screen.queryByTestId(NOW)).toBeNull());
    expect(destroy.mock.contexts).toEqual(expect.arrayContaining(views));
  });

  it("is told nothing any more once it is closed", async () => {
    const { again } = drawn({ value });
    again({ value, ...COMPARING });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    const closed = viewIn(NOW);
    const writeOnce = () => act(() => viewIn(EDITOR).dispatch({ changes: { from: 0, insert: " " } }));
    writeOnce();
    expect(closed.state.doc.toString()).toBe(` ${value}`);
    again({ value: ` ${value}` });
    await waitFor(() => expect(screen.queryByTestId(NOW)).toBeNull());
    writeOnce();
    expect(closed.state.doc.toString()).toBe(` ${value}`);
  });
});

describe("the comparison, where the room is another", () => {
  let width = 1200;
  /** Whoever measures a room, to be told that it has changed: jsdom lays nothing out. */
  let observers: (() => void)[] = [];
  /** … and who of them measures what, until it has stopped. */
  const watched = new Map<ResizeObserver, Element>();
  const watchTheSides = () => [...watched.values()].filter((element) => element.matches(".ww-compare-sides")).length;
  const roomFor = (next: number) => {
    width = next;
    act(() => observers.forEach((tell) => tell()));
  };
  const { ResizeObserver: idle } = window;
  beforeEach(() => {
    observers = [];
    watched.clear();
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
    window.ResizeObserver = class extends idle {
      constructor(tell: ResizeObserverCallback) {
        super(tell);
        observers.push(() => tell([], this));
      }
      override observe = (element: Element) => void watched.set(this, element);
      override disconnect = () => void watched.delete(this);
    };
  });
  afterEach(() => {
    window.ResizeObserver = idle;
    vi.restoreAllMocks();
  });

  const value = SAVED.replace("1", "10").replace("3", "30");
  const open = async (at: number) => {
    width = at;
    const { again } = drawn({ value, ...COMPARING });
    await waitFor(() => expect(textIn(NOW)).toBe(value));
    return again;
  };

  it("measures the room for two sides no longer than they stand there", async () => {
    const again = await open(1200);
    expect(watchTheSides()).toBe(2);
    const was = viewIn(NOW);
    roomFor(300);
    await waitFor(() => expect(viewIn(NOW)).not.toBe(was));
    expect(watchTheSides()).toBe(1);
    again({ comparison: CLOSED });
    await waitFor(() => expect(screen.queryByTestId(NOW)).toBeNull());
    expect(watchTheSides()).toBe(0);
  });

  it.each([
    [1200, 300],
    [300, 1200],
  ])("regression: keeps the keyboard and its place in the text (%i to %i pixels)", async (from, to) => {
    await open(from);
    const [was, caret] = [viewIn(NOW), value.indexOf('"b"') + 1];
    was.focus();
    was.dispatch({ selection: { anchor: caret } });
    roomFor(to);
    await waitFor(() => expect(viewIn(NOW)).not.toBe(was));
    expect(viewIn(NOW).hasFocus).toBe(true);
    expect(viewIn(NOW).state.selection.main.head).toBe(caret);
  });

  it("leaves the keyboard where it is when it is not in the text", async () => {
    await open(1200);
    const [was, next] = [viewIn(NOW), screen.getAllByRole("button", { name: "Next difference" }).at(-1)];
    next?.focus();
    roomFor(300);
    await waitFor(() => expect(viewIn(NOW)).not.toBe(was));
    expect(document.activeElement).toBe(next);
  });

  it.each([
    { key: "z", ctrlKey: true },
    { key: "я", keyCode: 90, ctrlKey: true },
  ])(
    "regression: takes back from the side that is only read, and from a button between the two ($key)",
    async (undoKey) => {
      await open(1200);
      const now = viewIn(NOW);
      for (const place of [
        () => viewIn(LEFT).contentDOM,
        () => screen.getAllByTestId("text-editor-undo").find((button) => button.closest(".cm-merge-revert") !== null),
      ]) {
        // The library draws its buttons in the frame after the sides.
        const pressed = await waitFor(() => {
          const found = place();
          if (found === undefined) throw new Error("there is nothing to press on");
          return found;
        });
        now.dispatch({ ...now.state.replaceSelection(" "), userEvent: "input.type" });
        expect(textIn(EDITOR)).not.toBe(value);
        fireEvent.keyDown(pressed, undoKey);
        expect(textIn(EDITOR)).toBe(value);
        expect(textIn(NOW)).toBe(value);
      }
    },
  );
});
