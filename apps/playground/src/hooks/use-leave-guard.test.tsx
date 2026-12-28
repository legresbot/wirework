// @vitest-environment jsdom
/**
 * What ends an edit from outside the bar asks first (use-leave-guard.ts), under the REAL router, whose loader opens a
 * visit on every navigation, also one to the page that is shown (host/router.tsx).
 */
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { createMemoryRouter, RouterProvider, useLoaderData } from "react-router";
import { afterEach, beforeEach, expect, it } from "vitest";
import { useLeaveGuard } from "./use-leave-guard";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

/** The visits opened, by page, and who signed in. */
let opened: string[] = [];
let signedIn: string[] = [];
let router: ReturnType<typeof createMemoryRouter>;
let root: Root;

/** A page in an edit with `changes`: `Sign in` asks for the session, and opens the page again once that has answered. */
function Page({ changes }: { changes: number }) {
  const [editing, setEditing] = useState(true);
  const toolbar = { editing, pendingChanges: editing ? changes : 0, changedIn: [], cancel: () => setEditing(false) };
  const guard = useLeaveGuard(toolbar, false);
  const signIn = () => {
    signedIn.push("somebody else");
    setTimeout(() => void router.navigate("/settings"), 0);
  };
  return (
    <>
      {guard.holder}
      <button onClick={() => guard.guarded(signIn)}>Sign in</button>
    </>
  );
}
const Visit = ({ changes }: { changes: number }) => <Page key={useLoaderData<number>()} changes={changes} />;

const settled = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 40)));
const press = async (name: string) => {
  const button = [...document.querySelectorAll("button")].find(({ textContent }) => textContent === name);
  if (button === undefined) throw new Error(`no button "${name}"`);
  act(() => button.click());
  await settled();
};
const navigate = async (path: string) => {
  act(() => void router.navigate(path));
  await settled();
};
const questions = () => document.querySelectorAll('[role="dialog"]').length;

/** The page of settings opened, in an edit with so many changes. */
async function open(changes: number) {
  const pages = ["/settings", "/runs"].map((path) => ({
    path,
    loader: () => opened.push(path),
    element: <Visit changes={changes} />,
  }));
  router = createMemoryRouter(pages, { initialEntries: ["/settings"] });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  act(() => root.render(<RouterProvider router={router} />));
  await settled();
}

beforeEach(() => {
  opened = [];
  signedIn = [];
});
afterEach(async () => {
  act(() => root.unmount());
  await settled();
  document.body.replaceChildren();
});

it.each(["/settings", "/runs"])("with changes unsaved, %s asks before it is opened, once", async (path) => {
  await open(1);
  await navigate(path);
  expect([questions(), opened]).toEqual([1, ["/settings"]]);
  await press("Keep editing");
  expect(opened).toEqual(["/settings"]);
  await navigate(path);
  await press("Discard changes");
  expect(opened).toEqual(["/settings", path]);
});

it("with nothing changed, the page that is shown is opened anew without a question", async () => {
  await open(0);
  await navigate("/settings");
  expect([questions(), opened]).toEqual([0, ["/settings", "/settings"]]);
});

it("signing in as somebody else asks once, and the page is opened again as them", async () => {
  await open(1);
  await press("Sign in");
  expect([questions(), signedIn]).toEqual([1, []]);
  await press("Discard changes");
  expect([signedIn.length, opened]).toEqual([1, ["/settings", "/settings"]]);
});
