/**
 * The two widgets on a page's data (doc/ADR/0034-text-editor-widgets.md): what is typed goes to the data and what comes
 * from the data is shown — and is not taken for something the person did —, two editors of one text, a second text that
 * comes later, and the comparison, in which nothing writes. How they look is in the stories.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { redo, undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStore } from "@wirework/store";
import { textComparisonContract, textEditorContract } from "../contracts";
import type { TextWidgetOptions } from "../options";
import { createTextComparison } from "../widgets/text-comparison-widget";
import { createTextEditor } from "../widgets/text-editor-widget";

const PUBLISHED = '{\n  "retries": 1,\n  "parallel": 4,\n  "name": "nightly",\n  "branch": "main"\n}';
const DRAFT = PUBLISHED.replace("4", "8");

interface Page {
  data?: Record<string, unknown>;
  /** What the page's own reaction makes of a new text; `was` is the one before it. */
  reaction?: (text: string, was: string) => string;
  settings?: Record<string, unknown>;
  options?: TextWidgetOptions;
}
const inputs = { value: "page.draft", compareWith: "page.published" };

/** An editor on a page: the default reaction writes what it emits back, and the page's own comes after, as the engine has it. */
function editors(
  count: number,
  { data = { draft: DRAFT }, reaction = (text) => text, settings = {}, options = {} }: Page = {},
) {
  const store = createStore({ page: data });
  const changed = vi.fn(({ value }: { value: string }) => {
    const was = store.get<string>("page.draft") ?? "";
    store.set("page.draft", value);
    store.set("page.draft", reaction(value, was));
  });
  const Editor = createTextEditor(options);
  const viewModel = textEditorContract.viewModel.parse({ inputs, language: "json", ...settings });
  render(
    Array.from({ length: count }, (_, index) => (
      <section key={index} data-testid={`editor-${index}`}>
        <Editor viewModel={viewModel} store={store} emit={(_name, payload) => changed(payload as { value: string })} />
      </section>
    )),
  );
  const viewOf = (index = 0) => {
    const view = EditorView.findFromDOM(within(screen.getByTestId(`editor-${index}`)).getByTestId("text-editor-text"));
    if (view === null) throw new Error("there is no editor");
    return view;
  };
  return { store, changed, viewOf };
}
/** One key as CodeMirror takes it: a character typed at a place in the text. */
const typed = (view: EditorView, at: number, text: string) =>
  act(() => {
    view.dispatch({ selection: { anchor: at } });
    view.dispatch({ ...view.state.replaceSelection(text), userEvent: "input.type" });
  });
const lineOf = (view: EditorView) => view.state.doc.lineAt(view.state.selection.main.head).text;
const textOf = (view: EditorView) => view.state.doc.toString();
const count = () => screen.getByTestId("text-editor-differences").textContent;
/** What somebody does who writes the text anew: everything selected, and typed over. */
const writtenAnew = (view: EditorView, text: string) =>
  act(() => {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, userEvent: "input.paste" });
  });
/** The line the caret is in as an input method writes it: into the page itself, where CodeMirror reads it. */
async function composed(view: EditorView, line: string) {
  await act(async () => {
    const written = document.createTextNode(line);
    view.contentDOM.querySelector(".cm-line")?.replaceChildren(written);
    document.getSelection()?.collapse(written, line.length);
    await new Promise((resolve) => setTimeout(resolve));
  });
}
/** The page's data has these in a text's place, and none of them is a text. */
const NO_TEXTS: [string, unknown][] = [
  ["an object", { retries: 1 }],
  ["a list", ["a"]],
  ["a number", 0],
  ["a yes or no", false],
];

describe("the text editor", () => {
  it("sends what is typed, with whether it is valid, and says what is wrong", () => {
    const { store, changed, viewOf } = editors(1);
    typed(viewOf(), DRAFT.length, " ");
    expect(changed).toHaveBeenLastCalledWith({ value: `${DRAFT} `, valid: true });
    typed(viewOf(), DRAFT.length, "}");
    expect(changed).toHaveBeenLastCalledWith({
      value: `${DRAFT}} `,
      valid: false,
      message: expect.stringMatching(/^The text is not valid JSON/) as string,
    });
    expect(store.get("page.draft")).toBe(`${DRAFT}} `);
    expect(screen.getByTestId("text-editor-problem").textContent).toMatch(/^The text is not valid JSON/);
    expect(screen.getByRole("textbox").getAttribute("aria-invalid")).toBe("true");
  });

  it("shows what comes from the page's data and does not send it: nobody typed it", () => {
    const { store, changed, viewOf } = editors(1);
    typed(viewOf(), DRAFT.indexOf("main"), "x");
    changed.mockClear();
    act(() => store.set("page.draft", DRAFT.replace("1", "3")));
    expect(textOf(viewOf())).toBe(DRAFT.replace("1", "3"));
    expect(changed).not.toHaveBeenCalled();
    // The caret is where the person was, and Undo takes back no more than what they did.
    expect(lineOf(viewOf())).toContain('"branch"');
    act(() => void undo(viewOf()));
    expect(textOf(viewOf())).toBe(DRAFT.replace("1", "3"));
  });

  it("keeps what the person typed for Undo when the page's data brings another text", () => {
    const { store, viewOf } = editors(1);
    typed(viewOf(), DRAFT.indexOf("main"), "x");
    act(() => store.set("page.draft", DRAFT.replace("main", "xmain").replace("1", "3")));
    act(() => void undo(viewOf()));
    expect(store.get("page.draft")).toBe(DRAFT.replace("1", "3"));
  });

  it("shows in one what is typed in another of the same text, which sends it alone and can take it back alone", () => {
    const { store, changed, viewOf } = editors(2);
    typed(viewOf(0), DRAFT.indexOf("8"), "1");
    const both = DRAFT.replace("8", "18");
    expect([textOf(viewOf(0)), textOf(viewOf(1))]).toEqual([both, both]);
    expect(changed).toHaveBeenCalledTimes(1);
    act(() => void undo(viewOf(1)));
    expect(store.get("page.draft")).toBe(both);
    act(() => void undo(viewOf(0)));
    expect([textOf(viewOf(0)), textOf(viewOf(1))]).toEqual([DRAFT, DRAFT]);
  });

  it("is an editor and no more without a second text", () => {
    editors(1, { settings: { inputs: { value: "page.draft" } } });
    expect(screen.queryByTestId("text-editor-differences")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("marks what differs from the second text, puts it back, and calls the two what the page's author does", async () => {
    const { store } = editors(1, {
      data: { draft: DRAFT, published: PUBLISHED },
      settings: { label: "Draft", compareWithLabel: "Published" },
    });
    await waitFor(() => expect(count()).toBe("Difference 1 of 1"));
    fireEvent.click(screen.getByRole("button", { name: "Compare side by side" }));
    const dialog = within(await screen.findByRole("dialog"));
    await dialog.findByRole("textbox", { name: "Draft" });
    expect(dialog.getByText("Published — read only")).toBeDefined();
    fireEvent.click(within(screen.getByTestId("editor-0")).getByTestId("text-editor-undo"));
    expect(store.get("page.draft")).toBe(PUBLISHED);
  });

  it("opens at the first difference also when the second text comes later", () => {
    const { store, viewOf } = editors(1);
    act(() => store.set("page.published", PUBLISHED));
    expect(count()).toBe("Difference 1 of 1");
    expect(lineOf(viewOf())).toContain('"parallel"');
  });

  it("regression: does not say that nothing differs while there is nothing to compare with", () => {
    const { store, viewOf } = editors(1);
    expect(count()).toBe("Nothing to compare yet");
    typed(viewOf(), DRAFT.length, " ");
    expect(count()).toBe("Nothing to compare yet");
    expect(document.querySelector(".ww-text-changed")).toBeNull();
    act(() => store.set("page.published", `${DRAFT} `));
    expect(count()).toBe("No differences");
    act(() => store.set("page.published", null));
    expect(count()).toBe("Nothing to compare yet");
  });

  it("regression: closes the dialog when the second text goes away, and leaves it closed when one is there again", async () => {
    const { store } = editors(1, { data: { draft: DRAFT, published: PUBLISHED } });
    fireEvent.click(screen.getByRole("button", { name: "Compare side by side" }));
    await within(await screen.findByRole("dialog")).findByRole("textbox", { name: "Text" });
    act(() => store.set("page.published", undefined));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(count()).toBe("Nothing to compare yet");
    act(() => store.set("page.published", PUBLISHED));
    expect(count()).toBe("Difference 1 of 1");
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Compare side by side" }));
    expect(await screen.findByRole("dialog")).toBeDefined();
  });

  it.each(NO_TEXTS)("regression: says that %s is no text, and offers nothing that would write over it", (_, draft) => {
    const { store, changed, viewOf } = editors(1, { data: { draft, published: PUBLISHED } });
    expect(screen.getByRole("status").textContent).toBe(
      "“Text” is not a text in the page's data, so it cannot be shown.",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(store.get("page.draft")).toEqual(draft);
    // A text comes: here is the editor of it.
    act(() => store.set("page.draft", DRAFT));
    expect(textOf(viewOf())).toBe(DRAFT);
    expect(screen.queryByTestId("text-editor-nothing")).toBeNull();
  });

  it.each([
    ["null", { draft: null }],
    ["not there", {}],
    ["an empty text", { draft: "" }],
  ])("is an empty editor where the text is %s", (_, data) => {
    const { store, viewOf } = editors(1, { data });
    expect(textOf(viewOf())).toBe("");
    typed(viewOf(), 0, "a");
    expect(store.get("page.draft")).toBe("a");
  });

  it.each(NO_TEXTS)("says so where the second text is %s, and is an editor all the same", (_, published) => {
    const { store, viewOf } = editors(1, { data: { draft: DRAFT, published } });
    expect(count()).toBe("“Compared with” is not a text in the page's data, so it cannot be shown.");
    typed(viewOf(), DRAFT.length, " ");
    expect(store.get("page")).toEqual({ draft: `${DRAFT} `, published });
  });

  it("regression: shows the text as the page's data has it when a reaction refuses what was typed", async () => {
    const { store, changed, viewOf } = editors(1, {
      data: { draft: DRAFT, published: PUBLISHED },
      reaction: (_, was) => was,
    });
    typed(viewOf(), DRAFT.indexOf("main"), "x");
    expect(changed).toHaveBeenCalledTimes(1);
    expect(textOf(viewOf())).toBe(DRAFT);
    // Again the same key, and again nothing: also in the comparison side by side.
    typed(viewOf(), DRAFT.indexOf("main"), "x");
    expect(changed).toHaveBeenCalledTimes(2);
    expect(textOf(viewOf())).toBe(DRAFT);
    fireEvent.click(screen.getByRole("button", { name: "Compare side by side" }));
    const inDialog = await within(await screen.findByRole("dialog")).findByRole("textbox", { name: "Text" });
    const beside = EditorView.findFromDOM(inDialog);
    if (beside === null) throw new Error("there is no text in the dialog");
    typed(beside, DRAFT.indexOf("main"), "x");
    expect([textOf(beside), textOf(viewOf())]).toEqual([DRAFT, DRAFT]);
    fireEvent.keyDown(inDialog, { key: "z", ctrlKey: true });
    expect([textOf(beside), textOf(viewOf()), store.get("page.draft")]).toEqual([DRAFT, DRAFT, DRAFT]);
  });

  it("regression: shows what a reaction made of the text: cut to so many characters", () => {
    const { store, viewOf } = editors(1, { data: { draft: "abc" }, reaction: (text) => text.slice(0, 4) });
    typed(viewOf(), 3, "d");
    typed(viewOf(), 4, "e");
    expect([textOf(viewOf()), store.get("page.draft")]).toEqual(["abcd", "abcd"]);
    // The key of which nothing was left is a step in which nothing changes; the one before it takes the "d" back.
    act(() => void undo(viewOf()));
    expect(textOf(viewOf())).toBe("abcd");
    act(() => void undo(viewOf()));
    expect([textOf(viewOf()), store.get("page.draft")]).toEqual(["abc", "abc"]);
  });

  it.each(["in the page", "side by side"])(
    "regression: takes nothing from an input method while it makes its signs, %s: a text cut too early would lose them",
    async (where) => {
      const { store, viewOf } = editors(1, {
        data: { draft: "ab", published: "ac" },
        settings: { language: "text" },
        reaction: (text) => text.slice(0, 4),
      });
      let view = viewOf();
      if (where === "side by side") {
        fireEvent.click(screen.getByRole("button", { name: "Compare side by side" }));
        const inDialog = await within(await screen.findByRole("dialog")).findByRole("textbox", { name: "Text" });
        view = EditorView.findFromDOM(inDialog) ?? view;
      }
      act(() => view.focus());
      fireEvent.compositionStart(view.contentDOM);
      for (const line of ["abk", "abka", "abkan", "abkanj", "abkanji"]) {
        await composed(view, line);
        expect(textOf(view)).toBe(line);
        expect(store.get("page.draft")).toBe(line.slice(0, 4));
      }
      await composed(view, "ab漢字");
      fireEvent.compositionEnd(view.contentDOM);
      expect([textOf(view), store.get("page.draft")]).toEqual(["ab漢字", "ab漢字"]);

      // What is too long when it is done is cut then, and is one step for Undo.
      fireEvent.compositionStart(view.contentDOM);
      await composed(view, "ab漢字kana");
      expect(textOf(view)).toBe("ab漢字kana");
      fireEvent.compositionEnd(view.contentDOM);
      await waitFor(() => expect(textOf(view)).toBe("ab漢字"));
      expect(textOf(viewOf())).toBe("ab漢字");
    },
  );

  const reactions: [string, (text: string, was: string) => string][] = [
    ["puts a word back that was deleted", (text, was) => (text.includes("TWO") ? text : was)],
    ["keeps a least length", (text, was) => (text.length < 7 ? was : text)],
    ["cuts the text", (text) => text.slice(0, 8)],
    ["writes capitals", (text) => text.toUpperCase()],
    ["takes spaces off the end", (text) => text.trimEnd()],
    ["refuses everything", (_, was) => was],
  ];
  it.each(reactions)(
    "regression: Undo and Redo lead to no text that was never there: a page that %s",
    (_, reaction) => {
      const { store, viewOf } = editors(1, { data: { draft: "ONE TWO" }, reaction, settings: { language: "text" } });
      const has = () => store.get<string>("page.draft") ?? "";
      const were = new Set([has()]);
      const view = viewOf();
      const steps = [
        () => writtenAnew(view, ""),
        () => typed(view, view.state.doc.length, " x"),
        () => typed(view, 0, "ab"),
        () => act(() => view.dispatch({ changes: { from: 0, to: 1 }, userEvent: "delete.backward" })),
        () => typed(view, view.state.doc.length, " "),
        () => writtenAnew(view, "TWO and more"),
      ];
      for (const step of steps) {
        step();
        expect(textOf(view)).toBe(has());
        were.add(has());
      }
      for (const command of [undo, redo]) {
        for (let times = 0; times < 2 * steps.length; times++) {
          act(() => void command(view));
          expect(textOf(view)).toBe(has());
          expect([...were]).toContain(has());
        }
      }
    },
  );

  it("leaves the caret to who writes when the second text comes", () => {
    const { store, viewOf } = editors(1);
    typed(viewOf(), DRAFT.length, " ");
    act(() => store.set("page.published", PUBLISHED));
    expect(count()).toBe("Difference 2 of 2");
    expect(lineOf(viewOf())).toBe("} ");
  });

  const windows = PUBLISHED.replaceAll("\n", "\r\n");
  it.each([
    ["Windows' in the text", windows, PUBLISHED],
    ["Windows' in the second text", PUBLISHED, windows],
  ])("finds no difference in how lines end, and leaves the data's own: %s", (_, draft, published) => {
    const { store, viewOf } = editors(1, { data: { draft, published } });
    expect(count()).toBe("No differences");
    typed(viewOf(), PUBLISHED.indexOf("1"), "1");
    expect(store.get("page.draft")).toBe(draft.replace("1", "11"));
  });

  it("regression: keeps Windows' line ends when everything is selected and the text is written anew", () => {
    const { store, viewOf } = editors(1, { data: { draft: "one\r\ntwo" }, settings: { language: "text" } });
    writtenAnew(viewOf(), "a");
    expect(store.get("page.draft")).toBe("a");
    typed(viewOf(), 1, "\nb");
    expect(store.get("page.draft")).toBe("a\r\nb");
    writtenAnew(viewOf(), "");
    typed(viewOf(), 0, "c\nd");
    expect(store.get("page.draft")).toBe("c\r\nd");
    act(() => void undo(viewOf()));
    act(() => void undo(viewOf()));
    expect(store.get("page.draft")).toBe("a\r\nb");
  });

  it("leaves a text of mixed line ends as it is until somebody writes in it, and then gives it one kind: Windows'", () => {
    const { store, viewOf } = editors(1, { data: { draft: "a\r\nb\nc" }, settings: { language: "text" } });
    expect([textOf(viewOf()), store.get("page.draft")]).toEqual(["a\nb\nc", "a\r\nb\nc"]);
    typed(viewOf(), 5, "d");
    expect(store.get("page.draft")).toBe("a\r\nb\r\ncd");
  });

  it("says the host's words", () => {
    editors(1, { data: { draft: DRAFT, published: DRAFT }, options: { labels: { noDifferences: "Nichts" } } });
    expect(count()).toBe("Nichts");
  });
});

describe.each([
  ["side by side", 1200],
  ["one above the other, without the room for two", 300],
])("the text comparison, %s", (_how, width) => {
  /** jsdom lays nothing out: the element the comparison stands in is said to be so wide. */
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
      return this.classList.contains("ww-compare-sides") ? width : 0;
    });
  });
  afterEach(() => void vi.restoreAllMocks());

  function comparison(data: Record<string, unknown> = { draft: DRAFT, published: PUBLISHED }) {
    const store = createStore({ page: data });
    const emit = vi.fn();
    const Comparison = createTextComparison({});
    const settings = { label: "Draft", compareWithLabel: "Published", language: "json" };
    const viewModel = textComparisonContract.viewModel.parse({ inputs, ...settings });
    render(<Comparison viewModel={viewModel} store={store} emit={emit} />);
    return { store, emit };
  }
  const now = () => {
    const view = EditorView.findFromDOM(screen.getByTestId("text-comparison-now"));
    if (view === null) throw new Error("there is no comparison");
    return view;
  };
  const counted = () => screen.getByTestId("text-comparison-differences").textContent;

  it("shows the two by the names the page's author gave them, and leads from one difference to the next", async () => {
    comparison({ draft: DRAFT.replace("main", "next"), published: PUBLISHED });
    expect(screen.getByRole("textbox", { name: "Draft" })).toBeDefined();
    expect(screen.getByText("Published")).toBeDefined();
    await waitFor(() => expect(counted()).toBe("Difference 1 of 2"));
    fireEvent.click(screen.getByRole("button", { name: "Next difference" }));
    expect(counted()).toBe("Difference 2 of 2");
    expect(lineOf(now())).toContain("next");
  });

  it("only shows: no undo, and no key that writes", async () => {
    const { store, emit } = comparison();
    await waitFor(() => expect(counted()).toBe("Difference 1 of 1"));
    expect(screen.getAllByRole("button").map((button) => button.getAttribute("aria-label"))).toEqual([
      "Previous difference",
      "Next difference",
    ]);
    expect(document.querySelector(".ww-text-undo")).toBeNull();
    for (const text of screen.getAllByRole("textbox")) {
      expect(text.getAttribute("contenteditable")).toBe("false");
      expect(text.getAttribute("aria-readonly")).toBe("true");
      for (const key of ["Backspace", "Delete", "Enter", "x"]) fireEvent.keyDown(text, { key });
      fireEvent.keyDown(text, { key: "z", ctrlKey: true });
    }
    expect(textOf(now())).toBe(DRAFT);
    expect(store.get("page")).toEqual({ draft: DRAFT, published: PUBLISHED });
    expect(emit).not.toHaveBeenCalled();
  });

  it("has its bar, its names and a few words until both texts are there, and then what the data says", async () => {
    const { store } = comparison({ draft: DRAFT });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByTestId("text-comparison-nothing").textContent).toBe("Nothing to compare yet");
    expect(counted()).toBe("");
    expect(screen.getAllByRole("button")).toHaveLength(2);
    for (const name of ["Published", "Draft"]) expect(screen.getByText(name)).toBeDefined();
    act(() => store.set("page.published", PUBLISHED));
    await waitFor(() => expect(counted()).toBe("Difference 1 of 1"));
    act(() => store.set("page.draft", DRAFT.replace("main", "next")));
    expect(textOf(now())).toContain("next");
    await waitFor(() => expect(counted()).toBe("Difference 1 of 2"));
    act(() => store.set("page.published", DRAFT.replace("main", "next")));
    await waitFor(() => expect(counted()).toBe("No differences"));
    act(() => store.set("page.published", undefined));
    await waitFor(() => expect(counted()).toBe(""));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByTestId("text-comparison-nothing").textContent).toBe("Nothing to compare yet");
  });

  it("regression: takes the keyboard from nobody when its texts come back, and opens at their first difference", async () => {
    const { store } = comparison();
    render(<input aria-label="Elsewhere" />);
    await waitFor(() => expect(counted()).toBe("Difference 1 of 1"));
    act(() => now().focus());
    expect(lineOf(now())).toContain('"parallel"');
    act(() => store.set("page.published", undefined));
    screen.getByRole("textbox", { name: "Elsewhere" }).focus();

    act(() => store.set("page", { draft: PUBLISHED.replace("main", "next"), published: PUBLISHED }));
    await waitFor(() => expect(counted()).toBe("Difference 1 of 1"));
    expect(lineOf(now())).toContain('"branch"');
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Elsewhere" }));
  });

  const said = (name: string) => `“${name}” is not a text in the page's data, so it cannot be shown.`;
  it.each([
    ["its text", { draft: { a: 1 }, published: PUBLISHED }, said("Draft")],
    ["the other one", { draft: DRAFT, published: 5 }, said("Published")],
    ["either", { draft: [], published: true }, `${said("Published")} ${said("Draft")}`],
  ])("regression: says when %s is no text, and shows neither", (_, data, words) => {
    const { store } = comparison(data);
    expect(screen.getByTestId("text-comparison-nothing").textContent).toBe(words);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(store.get("page")).toEqual(data);
  });
});
