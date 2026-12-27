# ADR-0014: Documentation for page authors — people and, above all, AI agents

- **Status:** Proposed — partly built, by ADR-0030 and ADR-0032
- **Deciders:** the product owner

## 1. Decision

Proposed: somebody who writes a page, a person or above all an AI agent,
gets five things. One file to start from, a short guide, a list of what
the application offers, the demo's pages as examples, and a command that
checks a page. One rule: what an author must get exactly right is made
from the code or proven by a test. ADR-0030 and ADR-0032 have built
parts of it in another form. The rest is not built.

## 2. Problem

**Goal.** Somebody working in a customer's application — more and more
often an AI assistant — is told: "add a page that shows the open
incidents, with a filter and a Retry button". They produce a working
page on their own, without asking the people who make Wirework.

**Context.** What a new page costs a customer is the time until it
works. Today an author has to read the library's code and its long
design records to learn what a page even is. A person pays that price
once. An AI assistant pays it at the start of every session. All the
knowledge exists — but it is written for the people who build the
library, not for somebody who starts from "I need a page".

**Scope.**

- In: one obvious file to start from; a short guide; a list of
  everything THIS application offers (its widgets, actions, checks),
  produced automatically; working example pages; a command that checks a
  page before it is handed in.
- Not in: people who build pages in the builder without code — the
  builder is their tool; how the library works inside; how a page's own
  code is written (ADR-0029).

**Acceptance criteria.**

- An AI assistant given only the starting file, the guide's folder and a
  one-sentence request produces a page that passes the check at the
  first or second try.
- Anything an author must get exactly right — names, settings, types —
  is produced from the code, not typed by hand. If it goes out of date,
  the automated build fails.
- The list shows what this application really has, the customer's own
  widgets and actions included, and nothing else.
- The check explains a mistake in a plain sentence and names the file.
- Each rule is written in one place only.

What the decision rests on:

- The READMEs list what a package exports, and the records explain why.
  Neither says "a page is this JSON, and you check it like so".
- `CLAUDE.md` is for agents that work on this repository. It does not
  travel with the packages.
- The code already knows what an author must get right. Contracts,
  actions and checks have descriptions, settings have types and
  defaults, and the check at the start says in sentences what is wrong.
- A page is a file already (ADR-0011).

Three kinds of reader: an agent in a customer's repository, who needs
short and exact text; a developer who sets up Wirework; a tester who
reads a page's file beside a scenario.

## 3. Details

### What other records have built

- The list of what the application offers: `describeCatalog` makes it
  from the registries, and `doc/ai/catalog.json` holds it. The guide,
  for an agent: `doc/ai/instructions.md`. `pnpm ai:check`, a part of
  `pnpm check`, fails when either is out of date (ADR-0032).
- The check of a draft, and the examples: the MCP server's tools
  `page_check` and `page_get` (ADR-0030).

Not built: the file to start from, a guide for people, the JSON Schema
of a page file, the examples as files, and a check by a command. The
rest of this section is the design of these.

### The one rule and the three guarantees

What an author must get exactly right is made from the code or proven by
a test. Prose carries only how the parts fit, and the rules no schema
states. A sentence that repeats a setting's description is a mistake. A
rule stands in one place, and others link to it.

Without these three it is not documentation:

- The generated files equal a fresh generation. A stale one fails the
  build.
- Every example can be read, merged and checked without an error.
- Every cell the comments name exists.

### Where it lives

```
AGENTS.md                              the door
doc/authoring/
  page-authoring.md                    the guide, written by hand
  catalog.md                           generated
  wirework-page.schema.json            generated
  examples/<page>.page.json            generated, one for each demo page
  examples/README.md                   a paragraph for each, by hand
```

What is generated is committed, so nobody must run anything to read it,
and is never edited by hand. The folder describes the playground. A
customer's application, the host, makes the same folder from its own
registries, with functions of the engine and a short script it copies.

### `AGENTS.md` (the door)

At most sixty lines. The first says who it is for: an author of pages.
It sends people who work on this repository to `CLAUDE.md`. Then:

1. What Wirework is, in five sentences.
2. What to read, in which order: the guide, the catalog, the example
   closest to the page wanted. Then write the file and run the check.
3. The rules no schema states, a line each, and each held by the check
   or a test. Most are now in the guide of ADR-0032
   (`packages/engine/src/ai-guide.ts`). It does not yet say these:
   - A widget inside a card is addressed as `card-1/button`.
   - A path never leads into `viewModels` or `userViewModels`. `route`
     may only be read; what the router found is at `route.params.*`.
   - What is under `app.*` survives a change of page. A page's own data
     starts anew at every visit.
4. The two commands, one to make the folder and one to check a page, and
   what a failure looks like. It says that the check decides, not the
   JSON Schema.
5. Where the code is for what a page cannot say: actions, checks,
   routes, a page's first data.

### `page-authoring.md` (the model)

A page and a half, for a reader with the catalog beside it. It describes
no widget. A few lines and one piece of JSON for each: the smallest page
that works, a cell, a widget's template, the store, reactions,
conditions, the layout engines and when to choose which, containers,
views and roles (which an author does not write), and how to check and
hand in.

### The JSON Schema

Made from the schema of the page file, with the layouts of the
registered engines. It cannot check a widget's settings, because their
shape depends on the widget. It says so itself, and says "run the
check". It needs one development dependency, in the host's script only.

### The check command

`pnpm pages:check <file>…` reads each file, merges it into the
application's pages and checks the result with the application's own
registries and roles. It prints the sentences the start would print,
with the file's name and no stack trace. An error ends it with code 1.
An agent runs it after writing; the build runs it on the examples and on
all pages of the host.

### The examples

Each demo page is written to a file by the same function as Export page
(ADR-0011). So the page a reader sees and the file they read are one
thing. The README names the cells that show a feature, such as a table
described by a server, a widget under a condition or a role's view.

### How it would be accepted

By a trial, not by reading the text. An agent gets only `AGENTS.md`, the
folder and a request of one sentence. It must hand in a page that passes
the check at the first or second try. This is done once, by hand.

### Phases

1. The door, the guide, the examples and the check command.
2. The generated files, their check, and the trial.
3. What the trial shows: rules the agent missed go into `AGENTS.md`, and
   unclear messages are made clearer.

Later, only when needed: the guide and the script inside the published
engine package, and a longer description of a contract (a field `docs`)
where `.describe()` is not enough.

### Risks

- A file that fits the JSON Schema is not yet a correct page. The schema
  and the door both say that the check decides.
- An agent that works on the library itself also reads `AGENTS.md`. So
  the first line says who it is for.

## 4. Options weighed

How does an author learn to write a page that works, in an application
they have never seen? The design uses all of the first five.

- A handbook in prose. Kept only for how the parts fit, a page and a
  half. As the whole answer it goes out of date, cannot know an
  application's own widgets, and an agent will not read it to the end.
- A catalog made from the registries. Chosen as the reference. The
  builder's form is made from the same source, so they cannot disagree,
  and it lists the application's own widgets.
- A JSON Schema and a check. Chosen. The schema helps an editor to
  complete and an agent to see a wrong shape early. The check says what
  the start would say, so it decides.
- The demo's pages as examples. Chosen. An agent learns fastest from an
  example. It says what is, not what else is possible. A test loads
  each, so they cannot go out of date.
- An `AGENTS.md`. Chosen. It is what coding agents look for. Without it
  an agent opens the test data first.
- Tools in place of documents, an MCP server. Not first, in this design:
  files serve people too, and a server would use the same functions.
  ADR-0030 has since built the server.
