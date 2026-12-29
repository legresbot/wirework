/** Where the dialog stands and how large it is: beside what it is about, inside its room, and as large as it was left. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LEAST,
  loadSize,
  pulled,
  readSize,
  saveSize,
  scrollFor,
  sized,
  spotBeside,
  spotUnder,
  within,
} from "../dialog-place";

const ROOM = { width: 1000, height: 700 };
const SIZE = { width: 400, height: 300 };
const about = (left: number, top: number, width = 100, height = 50) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("where the dialog stands", () => {
  it("is right of what it is about where there is room, else left of it, else below or above", () => {
    expect(spotBeside(about(100, 200), SIZE, ROOM)).toEqual({ left: 212, top: 200 });
    expect(spotBeside(about(800, 200), SIZE, ROOM)).toEqual({ left: 388, top: 200 });
    expect(spotBeside(about(0, 100, 1000), SIZE, ROOM)).toEqual({ left: 0, top: 162 });
    expect(spotBeside(about(0, 600, 1000), SIZE, ROOM)).toEqual({ left: 0, top: 288 });
  });

  it("covers what it is about only where nothing else is possible, and then stays in its room", () => {
    const spot = spotBeside(about(0, 0, 1000, 700), SIZE, ROOM);
    expect(within(spot, SIZE, ROOM)).toEqual(spot);
  });

  it("is in the middle when it is about nothing on the page", () => {
    expect(spotBeside(undefined, SIZE, ROOM)).toEqual({ left: 300, top: 70 });
  });

  it("regression: a dialog higher than its room begins at the room's top: its title is never under the bar above", () => {
    const tall = { width: 400, height: 900 };
    expect(within({ left: 100, top: 50 }, tall, ROOM)).toEqual({ left: 100, top: 0 });
    expect(spotBeside(about(100, 400), tall, ROOM).top).toBe(0);
    expect(within({ left: -300, top: -20 }, SIZE, ROOM)).toEqual({ left: 0, top: 0 });
  });
});

describe("where the dialog stands when it is about no place", () => {
  it("regression: is under the button that opened it, as a menu is, and not over what stands beside that", () => {
    expect(spotUnder(about(300, 20), SIZE, ROOM)).toEqual({ left: 300, top: 82 });
    // At the right edge it is moved into the room, and still under the button.
    expect(spotUnder(about(900, 20), SIZE, ROOM)).toEqual({ left: 600, top: 82 });
  });

  it("is under it however high it would be — what is too much for that scrolls —, unless too little is left there", () => {
    expect(spotUnder(about(300, 20), { width: 400, height: 900 }, ROOM)?.top).toBe(82);
    expect(spotUnder(about(300, 400), SIZE, ROOM)).toBeUndefined();
  });

  it("is at the top of its room where the button has been scrolled away", () => {
    expect(spotUnder(about(300, -200), SIZE, ROOM)).toEqual({ left: 300, top: 0 });
  });
});

describe("how far the page is scrolled for a sheet over its lower part", () => {
  /** Between the host's bar, which stays at the top, and the sheet. */
  const LEFT = { top: 68, bottom: 240 };

  it("regression: until the place it is about stands above the sheet", () => {
    expect(scrollFor(about(0, 600, 300, 80), LEFT)).toBe(600 + 80 + 12 - 240);
  });

  it("no further than its beginning, where it is higher than what is left", () => {
    expect(scrollFor(about(0, 300, 300, 900), LEFT)).toBe(300 - 80);
  });

  it("regression: nor under what stays at the top besides the bar: inside a card the way back to the page", () => {
    expect(scrollFor(about(0, 300, 300, 80), { top: 156, bottom: 240 })).toBe(300 - 12 - 156);
  });

  it("not at all where it is above the sheet already", () => {
    expect(scrollFor(about(0, 100, 300, 60), LEFT)).toBe(0);
    expect(scrollFor(about(0, 20, 300, 600), LEFT)).toBe(0);
  });
});

describe("how large the dialog is", () => {
  beforeEach(() => localStorage.clear());

  it("is no smaller than what can be read, and no larger than its room", () => {
    expect(sized({ width: 10, height: 10 }, ROOM)).toEqual(LEAST);
    expect(sized({ width: 5000, height: 5000 }, ROOM)).toEqual(ROOM);
    expect(sized({ width: 500.4, height: 300.6 }, ROOM)).toEqual({ width: 500, height: 301 });
    // A window smaller than that: it is as small as can be read, and no smaller.
    expect(sized({ width: 500, height: 500 }, { width: 100, height: 100 })).toEqual(LEAST);
  });

  it("regression: is kept in the browser", () => {
    saveSize({ narrow: 500, first: 420 });
    expect(loadSize()).toEqual({ narrow: 500, first: 420 });
  });

  it("regression: a height is kept for what was shown when it was pulled, not for a form of another length", () => {
    const kept = pulled({ choose: 600 }, "first", SIZE, { width: 0, height: 60 }, ROOM);
    expect(kept).toEqual({ choose: 600, first: 360 });
  });

  it("regression: pulled along one side only that one is the person's: the other stays as large as what is in it", () => {
    expect(pulled({}, "first", SIZE, { width: 16, height: 0 }, ROOM)).toEqual({ narrow: 416 });
    expect(pulled({}, "more", SIZE, { width: 90, height: -5 }, ROOM)).toEqual({ wide: 490 });
    expect(pulled({ first: 350 }, "first", SIZE, { width: 3, height: 7 }, ROOM)).toEqual({ first: 350 });
  });

  it.each([null, "", "{", "7", "[]x", '{"narrow":"wide"}', '{"narrow":-5}', '{"first":null}'])(
    "is its own where something else is written there: %s",
    (text) => expect(readSize(text)).toEqual({}),
  );

  it("is its own, and nothing breaks, where the browser keeps nothing", () => {
    const refuse = () => {
      throw new Error("no storage");
    };
    const reads = vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    const writes = vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    expect(() => saveSize({ narrow: 500 })).not.toThrow();
    expect(loadSize()).toEqual({});
    expect([reads.mock.calls.length, writes.mock.calls.length]).toEqual([1, 1]);
    vi.restoreAllMocks();
  });
});
