# ADR-0030: An MCP server for Wirework — what is registered, what a check says and what a person gets, as tools an agent calls

- **Status:** Accepted — partly built (the server and its five read tools, for the demo application)
- **Deciders:** the product owner

## 1. Decision

The value is in three answers: what may this page use, is this draft
right, what does a role's person get. They cut what an AI agent reads to
a quarter, from a command as well as from a server. The server is for an
agent without a shell. Built: the protocol and five tools that only
read. Proposed: the rest. A running page is left to a browser server. A
stored application gets proposals, never writes.

## 2. Problem

**Goal.** We want to know, in numbers, whether an MCP server would make
AI assistants better at building Wirework pages — faster, cheaper, right
more often — before we spend time building one.

**Context.** MCP (Model Context Protocol) is a standard way to give an
AI assistant extra abilities:

- **tools**: functions it can call, such as "check this page";
- **resources**: documents it can read;
- **prompts**: ready-made instructions a person can pick.

A server runs on the developer's machine or on the internet, and most AI
assistants can use one.

Without such help an assistant that works with Wirework can only read
files and run commands. To learn which widgets exist it reads the
library's source code: about fifty thousand tokens before it writes
anything. To check a page it has to start the application. An MCP server
sounds like the answer. It is also one more thing to build and to
maintain, so the question is what it really adds.

**Scope.**

- In: what an MCP server could offer; how much it saves, measured; who
  benefits; what has to come first; security.
- Not in: building all of it. This record is the investigation and a
  proposal. A first part is built.

**Acceptance criteria.**

- The record says in numbers how much an assistant has to read with such
  help and without it.
- It separates what comes from the server itself from what a plain
  command gives just as well.
- It says who needs the server and who does not.
- It lists what the server would offer, and what it must never be
  allowed to do.
- It names the measurement that decides whether to build it.

What the question rests on:

- `CLAUDE.md` is the one file with the facts. It lists every e2e step
  and what every demo page shows. Every session loads it, whether the
  work needs it or not.
- What a role sees is computed by pure functions from the base, the
  roles and the person's own settings. Nothing outside a page can call
  them.
- A running page says much (`data-*` on everything,
  `wirework.requests()`), and only the e2e suite reads it.
- A shell command is approved by its text. `CLAUDE.md` needs a page of
  rules to keep an agent's commands from stopping the work, and every
  small question becomes a script file.

ADR-0014 put a server off until a second host embeds Wirework. ADR-0029
makes an agent the usual author of a client's page, and that is the
second host.

## 3. Details

"What is built" says what exists. "The rest of the design" says what is
proposed. The other topics hold for both.

### What it is worth, in numbers

One task was compared in four ways: "an invoices page with a grid table,
its own cell, a row action and a filter in the filters menu". The
question is what the agent reads before it writes. The sizes of files
were measured in this repository, before ADR-0032 made a catalog from
the registries. A token is about four characters. The sizes of answers
are estimates.

- **A. The library's files.** 50,000 tokens: the tables' contracts
  (49,000 characters), the loader of the table view (37,000), the
  schemas of the page and its reactions (41,000), how things register
  (25,000), five READMEs (28,000), ADR-0024 (13,000) and one page as an
  example (8,000).
- **B. A guide and the catalog as files** (ADR-0014, ADR-0029). 11,000
  to 29,000 tokens: the guide (5,000), the whole catalog (15,000 to
  22,000) or the right parts of it (4,000 to 6,000), and an example page
  (2,000).
- **C. The answers, by a command.** 11,000 to 13,000 tokens: the guide,
  eight answers of a few hundred tokens each, and the page.
- **D. The answers, by a server.** 13,000 to 16,000 tokens: the same,
  and the descriptions of twelve tools in every session.

What follows:

- From A to C is the saving: about four times less, some 40,000 tokens a
  task. An agent sends its whole context again at every step. Over forty
  steps these tokens are carried forty times. At a cached price that is
  a dollar or two a page.
- From C to D nothing is saved. A tool answers what the command answers,
  and the descriptions of the tools cost 2,000 to 3,000 tokens whether
  they are used or not.
- So tokens are no reason for a server, and money is no reason for any
  of it. A dollar a page does not pay for a week of work.

What is worth the work has no number yet:

- **Right at the first try.** A page that fails its check costs a round
  of minutes and one step for each mistake. A page that passes but uses
  another page's piece costs a review. The check of a draft and the
  names by page are for these. Nobody knows how many rounds they save.
  The five fixed requests of ADR-0029 measure it.
- **What is true of this application.** The library's files say what can
  be registered. Only the registries say what is registered, and under
  which name.
- **Room in the context.** An agent that has read 50,000 tokens forgets
  the beginning of its session sooner. In this repository `CLAUDE.md`
  alone has about 180,000 characters, some 45,000 tokens in every
  session, used or not.

By these numbers the catalog, the check and the command come first, and
the server after them, for those without a shell. It was decided
otherwise: the server is built before the command and before the
measurement, which is still owed.

### What a server adds, and what it does not

Whether a command or a tool gives them, the answers save an agent work:

- What exists: the entries that match, in place of reading the contracts
  and the READMEs.
- What this page may use: the common pieces and the page's own, in place
  of working it out from the host's files.
- Whether a draft is right: the problem and its place, in place of a
  start of the application or a test.
- What a manager gets: the view, the widget template of each cell, and
  where each came from, in place of signing in as a manager to look.
  This answer is not built.

The server adds three things to a command:

- The tools are listed with their inputs when a session starts. A
  command is found only by an agent that has read about it.
- It works without a shell: for a desktop assistant, a chat or the
  assistant of an editor.
- A person allows a tool by its name, and a tool that only reads says so
  and is allowed once. A shell command is approved by its text, each
  time.

It gives an agent with a shell nothing that a command and a good guide
do not give. It is a shorter road, not a new place.

**It is no control.** An agent with a shell goes around a tool. What
stops a wrong change is the checks in CI, the review and CODEOWNERS
(ADR-0029, "Security"). The server only makes a right change more likely
at the first try.

Its price is one more public surface. As soon as somebody's guide names
a tool, its name and the shape of its answers are depended on.

### Who it helps

- An agent that adds a client's page (ADR-0029): the catalog by page,
  the check of a draft, the tools that write a skeleton.
- A reviewer: what a page uses, what a role gets, who names a piece.
- A tester who writes a scenario and no code: which steps exist, and
  whether a scenario uses only those.
- Whoever builds Wirework in this repository: the steps and the facts
  about the demo are asked for, not loaded.
- An administrator with an assistant and no repository: a stored
  application is read, and a change is proposed.

### What is built

**The protocol** is the package `@wirework/mcp`.

- `createMcpServer({ name, version, instructions, tools, resources })`
  gives `handle(message)`, a pure function. `serveLines` carries the
  messages over standard input and output, one JSON message a line.
- It speaks `initialize`, `ping`, `tools/list`, `tools/call`,
  `resources/list` and `resources/read`, in three versions of the
  protocol. It has no dependency. The official SDK was not needed for
  six methods, and is one package less to trust.
- A tool that throws gives an answer (`isError`), so the model reads
  why.
- Arguments are checked against the names the tool declares, and only
  those names. An argument is a text, a number, a flag or an object,
  never a list.
- A wrong request is refused with the code JSON-RPC has for it. A
  failure of the server itself is an internal error (-32603). A batch,
  which one of the three versions lets a client send, is answered as a
  list.
- Data goes out as JSON on one line, because every session pays for an
  indent.

**The tools** are plain functions over what the instructions of ADR-0032
are made of (`apps/playground/src/ai/tools.ts`):

| Tool           | Takes             | Answers                                                                                       |
| -------------- | ----------------- | --------------------------------------------------------------------------------------------- |
| `guide`        | nothing           | how a page works, the rules, the recipes: the instructions without the catalog                |
| `catalog_find` | `query?`, `sort?` | at most twenty entries, a line each, `more` with the number left out, and the sorts there are |
| `catalog_get`  | `sort`, `name`    | the whole entry, such as a widget's inputs, events and settings, or the route of a page       |
| `page_get`     | `page`            | the page's file from its folder                                                               |
| `page_check`   | `page`, `file`    | `{ ok, warnings }` or `{ ok: false, problem }`                                                |

- The sorts are `widget`, `action`, the id of an extension point such as
  `table/row-actions`, `predicate`, `appearance`, `layout-engine`,
  `recipe` and `page`.
- For an entry of an extension point, `catalog_get` also answers which
  widgets accept it.
- The resources, whole documents for a client that wants them, are
  `wirework://instructions`, `wirework://catalog` and
  `wirework://pages/<page>`.
- Every tool only reads, and says so (`readOnlyHint`).

**`page_check` is the application's own check**, not a second one: the
engine's `importPageFile`, which Import runs, against the registries the
host booted.

- A draft is checked before it is on disk, and that is the main reason
  to have the tools. Nothing is written.
- It is checked like a file from somebody else. It must be this page,
  hold only what a page may write, and have no error the page did not
  have before.
- It takes the whole page file, not the four files of the page's folder.
- It answers the first thing wrong, not all, in the engine's own
  sentence.
- A page whose source cannot be read is an error. A draft is never
  checked against an empty page in its place.

**The process** is `node apps/playground/scripts/mcp.mjs`, named in
`.mcp.json` at the root of the repository.

- It loads the host's own modules into Node through Vite (`host.mjs`,
  ADR-0032) and calls the same `boot` as the browser. Nothing is
  rendered and no page is opened. The modules' own code does run, see
  "Security".
- It has no package script. pnpm writes lines of its own to the standard
  output, which must carry the protocol alone.
- It opens no port. Vite runs in middleware mode with its WebSocket
  server off (`ws: false`). Without that setting Vite would listen even
  here, for a browser's hot updates.

**The answers follow the source.** An agent asks, writes a page file and
asks again. The second answer must be about the file it wrote.

- `freshServer(current)` asks for the application's server at every
  message. Vite watches the files it loaded and loads a module anew once
  a file under it changed, one of a workspace package too. Only then
  does the host boot again.
- It follows a moment after the write, when the file watcher has told of
  it.
- A source that cannot be loaded, such as a broken JSON file, gives an
  answer that names the file. Once it is mended the server answers
  again. The part that carries the messages
  (`apps/playground/src/ai/serve.ts`) imports nothing of the
  application, so a broken page cannot end the process.
- When a file under the playground is added or removed, every module is
  forgotten, and the host boots again at the next message. This takes a
  second or two. It also happens when an editor saves through a
  temporary file. Hot updates would forget fewer modules, but they are
  off together with the port they open.
- A file added outside the playground's folder is not watched. It
  matters only once a loaded file imports it, and that is a change.

**Where it departs from the design below.** `@wirework/cli` does not
exist, so the server is a package and a script of the application. The
tools, the script at build time and the builder's export call the same
functions, but no `--json` command does. A problem has a sentence and no
code. An answer's size has no cap, since a page's file is as long as the
page.

### How it is tested

- Unit tests of `@wirework/mcp` cover the protocol and the transport.
- `apps/playground/scripts/mcp-check.mjs` meets the server as a client.
  It starts the process, greets it and calls every tool: with a page of
  the application, a draft that works and drafts that do not. The tools'
  descriptions must stay under a budget of 4,000 characters, because
  every session pays for them. An answer later than a minute, or a
  server that does not end with its input or ends badly, fails the
  check. It only reads.
- `apps/playground/scripts/host-check.mjs` checks that the answers
  follow the files. The function that serves the application
  (`serveFollowing` in `serve.mjs`) serves a small application of the
  check's own, in `.claude-tmp/host-check/`. A file is changed, broken,
  mended, added and removed. This never happens in the real source: a
  running dev server, an agent's own MCP server and a test suite all
  watch those files.

Both checks are part of `pnpm ai:check`, and so of `pnpm check`.

Designed for the rest: a parity test calls every tool and its command
and compares the answers. The fixture application of ADR-0029 gives
every code through `page_check`. A size test holds every answer under
its cap.

### Security

- **The local server runs as the developer.** It brings no new package
  to trust: `@wirework/mcp` has no dependency, and in the design the
  server ships inside `@wirework/cli`, pinned by the lockfile.
  `.mcp.json` is code. It belongs under CODEOWNERS, and each person
  approves a repository's server once.
- **What a tool answers is data.** A piece's description is written by
  its author, and that may be an agent. It is plain text in a field. In
  the design its length is capped too. A tool's own description is fixed
  text, never made from an application's data.
- **The source server opens no port, and itself uses no network and no
  secret.** It renders no component and calls no action: they are
  registered, no more. But as built it loads the application's modules
  in Node, with the rights of the developer who started it: the
  developer's files, network and environment. A changed module is loaded
  again at the next message. So the top level of every `page.ts`, of
  every `pieces.ts` and of all they import runs. This also happens when
  an agent has just written the file and nobody has read it.
- **The remote server** for a stored application, which is not built,
  acts as the person who is signed in, never as an account of its own.
  The application's server is the judge (ADR-0028). The `cause` of a
  proposal says that an assistant made it.
- **A browser server** is for a development build with development data,
  never for a production session somebody is signed in to.
- **None of it is a control.**

### The rest of the design: more tools

`wirework mcp` would be a part of `@wirework/cli`, and a client would
start it in the repository: its `.mcp.json` would name the command
`pnpm exec wirework mcp`. `AGENTS.md` (ADR-0014) would say both ways
once: with the server, ask it; without, the same answers are
`wirework … --json` and `doc/authoring/`. The server would read the
pages' folders, and what the application has registered.
`wirework check` would take the second from registries built like the
host's, and for that `pieces.ts` runs. Rule 4 below proposes that the
server does not do so, and point 7 for the owner decides it. These eight
tools would come beside the four that look up and check:

| Tool             | Takes                                          | Answers                                                                                         |
| ---------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `page_resolve`   | `page`, `roles`, `view?`                       | the view; for each cell its widget, template, settings and `when`, and the layer each came from |
| `pieces_check`   | `page?`                                        | what `wirework check --json` says                                                               |
| `piece_usage`    | `name`                                         | the pages, templates and roles that name it, its scope, and whether a use needs a wider one     |
| `steps_find`     | `query`                                        | the steps of scenarios that match: the words, the file, a line that uses it                     |
| `scenario_check` | a feature's text or path                       | the steps that do not exist, and the nearest that do                                            |
| `page_new`       | `page`                                         | writes the files, and names them                                                                |
| `piece_new`      | `sort` or extension point, `name`, `template?` | writes the files and the line in `pieces.ts`                                                    |
| `piece_move`     | `name`, `to`                                   | moves the folder and changes the lists                                                          |

`page_resolve` is the engine's own resolution. It answers "what does the
manager see" and "why is this cell's template `admin`" without a
browser.

The tools that exist would also do more. `catalog_find` takes a `page`
and answers what that page may use. `catalog_get` also says which
services an action `uses`, and, for an extension point, what its
component is given and may do. `page_get` also gives the page's list of
pieces and the path of its scenario. `page_check` takes a draft of any
of the four files and answers every problem as
`{ code, severity, at, sentence, fix }`: `at` is a file and a JSON
pointer, `fix` is one sentence. For example: "WW-V031 at
`widgets.json#/widgets.invoices.table/default/filtersMenu/0`: the filter
`invoices-overdu` is not registered; the page may use
`invoices-overdue`".

Twelve tools, and no more without a reason: the description of each is
in the context of every session.

More resources: `wirework://playbook` (the playbook of ADR-0029, the
same text and no copy), `wirework://schema/page` (the JSON Schema of a
page file), `wirework://codes/<code>` (what a refusal means and how to
mend it) and `wirework://runtime` (what a running page says of itself).

Prompts, of which a person picks one: `add-page`, `add-piece` and
`change-page`. They are "What an agent does" of ADR-0029 with the page
filled in.

The rules of the server:

1. **One core, two faces.** Every tool is a function the command has
   too. The server holds no logic of its own, so the two cannot
   disagree.
2. **Answers are small.** Entries and characters have a cap, `more` says
   there is more, and the fields are named. An answer is data, not
   prose.
3. **The codes are the command's** (`WW-P012`), and stable in both.
4. **A tool that only reads says so**, and is one: it writes no file,
   uses no network and runs no code of a page. The last is proposed, and
   point 7 for the owner decides it. What is built does not keep it
   ("Security").
5. **The three that write** write what the skeleton command writes. The
   path is made from a name that passed the grammar, and lies inside the
   application's `src/`. They name every file they touched.
6. **Names and answers of tools are a public surface**, a part of the
   source-layout surface of ADR-0017. They are experimental at first,
   and then never changed in a patch.

In this repository the tools for steps, with the facts about the demo as
a resource, would let `CLAUDE.md` shrink to rules. A new step is still a
tester's to approve (ADR-0029).

### The rest of the design: a running page

What is on the screen, what the store holds and which events fired is
known only by a running page. That is not this server's work. Browser
servers exist, such as Playwright's and Chrome DevTools'. They open a
page for an agent, press, and read the accessibility tree and the
console. Wirework's part is to be readable to them:

- Every fact is an attribute or a role already, because the e2e suite
  reads them: `data-page`, `data-view`, `data-when`, `data-problem`,
  `data-loading` and the test ids.
- The console's `wirework` has `requests()` and `loaded()` today. It
  would also get `problems()` (the page's problems and warnings),
  `plan()` (the resolved page), `events()` (the log) and `state(path)`.
  It would move to a `devtools/` folder of the host's template, only in
  a development build, and that folder stays deletable.
- `wirework://runtime` lists these attributes and calls. It is made from
  the code that sets them.

The browser server runs the one approved browser, without a window,
against a development server with a port of its own, never the e2e
suite's.

### The rest of the design: a stored application

When ADR-0028 is built, a second, remote server stands beside the
application's own server. It works over the `AppStorage` port, signed in
as the person.

- **It reads** with `app_list`, `app_read`, `app_history`, `app_diff`,
  `upgrade_report` (the rehearsal: which documents upgrade clean and
  which are locked) and `name_usage` (the stored pages that name a
  piece, which ADR-0029 needs before a piece is removed).
- **It has one write, `app_propose`.** It takes a document and the
  revision it was made from. The server runs the plan of Import
  (ADR-0028) and keeps it as a proposal with a link. A person opens the
  link in the application, reads the plan and applies it there, through
  `write` with its compare-and-swap and every rule.
- **It never** writes a revision, restores one, or runs `upgradeAll` or
  `rollbackAll`.

So a request that needs only JSON, such as "a Due date column for the
managers", is done with no developer and no release. The assistant must
not write, because a stored page holds other people's text: titles,
labels, notes. An assistant that reads such text and may write live can
be led by it. Reading and proposing keeps a person between.

### Phases, each measured

0. **The baseline of ADR-0029**, the five fixed requests on today's
   structure. It also counts the context spent and the commands that
   stopped for an approval.
1. **The core with `--json`** (phase 2 of ADR-0029). It is needed with a
   server or without.
2. **The tools that read, and the steps.** The five requests again. The
   server is kept only if it moves the numbers: checks green at the
   first try, context spent, times a person had to take over.
3. **The tools that write, the prompts, the console's `wirework`.**
4. **The server for a stored application**, after ADR-0028.

What is built is the first part of phase 2, ahead of phases 0 and 1.

### Not built, and not in this record

Everything under "The rest of the design" is not built, nor are the
parity test and the measurement. Not in this record:

- An assistant inside the builder, a panel that changes the page being
  built. That is a product of its own. `app_propose` is the door it
  would use.
- A hosted server for Wirework's own documentation, for when the
  packages are public.
- A tool that asks the person a question, or asks the client's model for
  text.

### For the owner to decide

1. **Whether to build it.** Decided: yes, and the first part is built.
   The measurement is still owed.
2. **Where it lives.** `wirework mcp` inside `@wirework/cli` (proposed),
   or a package of its own. Today the protocol is `@wirework/mcp` and
   the server a script of the application.
3. **The tools that write a skeleton.** Offered (proposed, since they
   write what the command writes), or a server that only reads.
4. **A running page.** A browser server and a console that says more
   (proposed), or a bridge of Wirework's own.
5. **`CLAUDE.md`'s steps and facts about the demo.** Moved to where the
   tools read them (proposed). It changes how agents work in this
   repository.
6. **A stored application.** Proposals only (proposed), or no server
   there at all.
7. **What the server runs.** No code of a page (proposed, rule 4 of the
   design), or the application's modules, as today.
   - No code of a page: this needs another source for what a page
     registers, because `pieces.ts` is code. It can be the catalog that
     `pnpm ai:instructions` writes. That file is only as new as its last
     writing. It lists the settings but does not hold all their checks,
     so `page_check` needs more.
   - The application's modules: this needs nothing new. The code of
     every page then runs with the developer's rights, also before
     anybody has read it, and rule 4 loses its last part.

## 4. Options weighed

**Whether a server is needed.**

- No server, only the command and the files (ADR-0014). Dropped. It is
  the cheapest, and right until a measurement says otherwise. It leaves
  out whoever has no shell, and spends context on whole files.
- The server as the only door. Dropped. CI needs the command, and an
  agent without MCP would have nothing.
- Both, with one core. Chosen. The command is for CI and scripts, the
  tools for a conversation.

**What it serves.**

- Documents only, the catalog as a resource and no tools. Dropped. An
  agent reads whole files again. No question is answered and no draft
  checked.
- One server for each package, such as `@wirework/ag-grid`. Dropped.
  There would be several to set up, and the catalog from the registries
  holds every package already.
- The guide as a skill or a file, in place of a server. Chosen for how
  to work: steps and rules cost nothing to serve. It cannot say what
  this application registered, or check a draft. So the guide is a text,
  and the facts are tools.
- The JSON Schema in an editor. Not enough. It completes and catches a
  wrong shape. It cannot follow a widget template (ADR-0014) or know a
  scope.
- A language server. Dropped. It gives the same facts to an editor.
  People build pages in the builder and agents in a conversation. Nobody
  types the JSON long enough to need it.

**A running page.**

- A bridge of Wirework's own, through which the server talks to the open
  page. Dropped. It is a second remote control into a running
  application, to secure and to keep, for what a browser server gives
  already.
- Nothing. Dropped. An agent would check its page by the tests alone.
  The scenario is the proof, but a look at the page finds what a
  scenario did not think of.
- A browser server and a readable page. Proposed.

**A stored application.**

- Tools that write a revision. Dropped. One misled assistant would reach
  everybody's page. The history would undo it, the proposal prevents it.
- Reading only, with no proposal. Dropped. It is safe, but the
  assistant's work ends in a JSON file that somebody pastes into Import:
  the same plan, by hand.
- Reading and proposing. Proposed.

**Risks accepted.**

- Two faces must be kept in step. The parity test is the answer.
- A dozen descriptions are in the context of every session. They are
  short, and a test counts them.
- People will take it for a control. "What a server adds" and "Security"
  both say it is none.
- The protocol still changes. The server is an adapter of a few hundred
  lines over a core that does not know the protocol.
