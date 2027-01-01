# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this repo is

`web/` is the whole app — a PWA bullet journal in four source files (`index.html`,
`styles.css`, `app.js`, `sw.js`) plus the manifest and icons. **No build step, no
dependencies, no framework, no test runner.** Adding any of those is a design decision
to raise with the user, not a convenience to reach for.

Read `web/README.md` before changing behavior: it is the maintained description of the
model, the gestures and the stored JSON shape, and it is user-facing. Keep it true when
behavior changes.

Ignore as dead weight: `bujo.db` and `__pycache__/` are leftovers from a retired Python
CLI that no longer exists in the tree. `web/SPEC-dates.md` is a historical design doc
for that earlier, *dated* version of the app — its line references are stale and its
proposals were superseded; do not read it as current intent.

## Running and verifying

```sh
cd web && ./serve.sh        # prints the LAN URL; ./serve.sh 9000 for another port
```

`serve.sh` sends no-store headers deliberately — plain `python3 -m http.server` lets iOS
Safari heuristically cache `app.js`/`styles.css`, so a refresh silently shows an old
build.

Over the LAN it is a plain-http origin, so anything gated on a secure context is simply
absent there: the service worker, Add to Home Screen, and `navigator.wakeLock` (the
**⋯ → Screen** row hides itself rather than offering a switch that could do nothing).
All three come back on `localhost` and on the deployed site, so drive the headless
browser at `127.0.0.1` when any of them is what you are testing.

There is no test framework, and the logic is almost all DOM-coupled (render, gestures,
sheets), so unit tests would cover very little. Verify by driving the real page:

- serve `web/`, launch `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`
  with `--headless=new --remote-debugging-port=N --user-data-dir=<scratch>`, and drive it
  over the CDP WebSocket from a node script (node has global `WebSocket`/`fetch`, so
  nothing to install).
- Top-level `const`s in `app.js` (`db`, `S`, `goTo`, `pagesIn`, …) are reachable from
  `Runtime.evaluate` in the same realm, so assertions can call the app's own functions.
- **Handle `Page.javascriptDialogOpening`.** Several paths call `prompt()`/`confirm()`;
  an unanswered native dialog blocks the page and every later `Runtime.evaluate` hangs
  until the browser is killed.
- Screenshots: `Emulation.setDeviceMetricsOverride` at 390x844 @2x, and set
  `Emulation.setEmulatedMedia` `prefers-color-scheme` explicitly — headless Chrome
  defaults to **dark**, so "light" shots come out dark otherwise. Call `hideToast()`
  before capturing or a transient toast lands in the frame.
- Clear `localStorage` and reload between runs.

Syntax check: `node --check web/app.js`.

## Architecture

**One array, three filters.** The whole journal is a flat `entries` array in
`localStorage` under `bujo.v2`. What is on screen is decided by, in order: the notebook
(`db.book`), then the *type* of an entry (`event` → Calendar; `task`, `note`,
`observation` and `transaction` → Journal), then — on the Journal only — the page of
that notebook
(`db.page`), which also settles which of those types it is showing. A page carries
`kind`: absent for the page of work that holds tasks, `"notes"` for a page of notes,
`"profile"` for a page about one person, `"iou"` for a page
of what is owed — `isWorkPage` / `isNotesPage` / `isProfilePage` /
`isIouPage`, with `typeOn` mapping a page to the
one type it is written in. That mapping is one-to-one in both directions (`kindFor` is
the inverse), which is why a third kind of page needed a third type of line
(`observation`) rather than reusing `note`, and a fourth needed `transaction`:
`linkPages` tells an orphan where it belongs by its type alone.

**`isWorkPage` is the one to reach for**, never a `!isSomeOtherKindPage`. Most rules
here care
only whether a page can hold a *task* — the default page, the last page a notebook
cannot lose, where a stray line falls back — and asking it the other way round, one
kind at a time, let every kind it did not name through each of them. That was a real
bug, caught by a test. Nothing else filters anything, and **no filter ever rewrites an entry**.
That is why a notebook can be archived without touching what it holds.

`openPurge` is the one deliberate exception and not a filter at all: *Clear
settled lines* on a notebook's sheet deletes every `!isLive` entry of one
notebook (`settledIn`), archived pages included, because the only cost of a
finished line is the file's size and this is the one way to get it back. It
touches no page, group or notebook, so none of the invariants above are in
play. It asks in a second sheet rather than a `confirm` because what the moment
calls for is the export — a thing to do, not a thing to agree with — so
`writeExport` (the download split out of `exportJson`, which also closes the
sheet) sits one press above the delete.

Two of the four pages are the exceptions that prove it. The **Index** holds no entries
at all, listing `db.pages` for the current notebook so you can turn to one. It is also
the only place a page is made, renamed or deleted — its composer names a new page
instead of writing a line, and grows a segment (`S.indexKind`) that both narrows the
list to one `kind` and sets the kind a new page will be — one statement, not two
controls — so page handling lives in one view rather than being spread across a header
strip and a sheet. That filter is on the *page list* only: `db.pages` keeps its order,
the default keeps its place, and no entry is touched. It initialises from `curPage()`
so the Index never opens hiding the page you came from. A page's kind is settled when it
is named and can only change while the page is empty: the four kinds are read by
different renders, so switching a page that holds lines would not move them, it would
hide them.

**There was a fifth kind of page, `"qa"`, and it is gone.** It held questions, each
carrying its own `answer` under the words; it went because it was not used — a question
worth keeping the answer to is a note. The feature is **migrated and never refused**,
in the funnel rather than once on a flag, because the other phone's cached build can
still write one: `withPages` reads a `"qa"` page as `"notes"`, and `adopt` names
`question` → `note` *before* `TYPES` is asked (an unrecognised type becomes a task,
which would have carried off neither the answer nor the page) and folds the `answer`
into the words with a blank line between, which is the fold it already did for a note's
stray `notes`. `answer` then dies with `goal`, `tag` and `backlog` in the retired-field
block, which is the one place a **known** field is dropped rather than kept by the
unknown-keys rule. Do not bring the kind back and do not leave either half of the
migration out: a page read as notes whose lines are still questions shows an empty
page. A note carries
no `notes` and an observation none either: any that arrive are folded into the words by
`adopt`. `linkPages` then carries
any line to the **default** live page of its own kind in its notebook — never an
archived one, which is the page you cannot turn to — falling back to a task on
the default page of work when there is none.

A page is also archived from there — `archived` is the notebook's own filter one level
down, gated by `canArchive` on there being no open task left (`openWorkOn`), which is
why every other kind of page is always free to go, a page of notes' own default
included. `livePages` is what every reader but the
Index's own archive fold means by "the pages of this notebook". Groups are read there and nowhere else, and they are
a *name a page carries*, not a record: `groupsIn` derives them from `db.pages`, so there
is no fourth array, no invariant to keep and nothing to orphan when a page or a notebook
goes. A group never filters — it is a heading over the Index's rows and the list order
is untouched, because the default page is unaffected by it. Choosing one is
`openPageGroup`, **a second sheet and not a block in the page's own**: the list of
groups is the one thing in that sheet that grows with the notebook, and it sat directly
above Archive and Delete, which is the complaint `foldBlock` answers one tier down. A
fold would have answered it too; a screen is right here because a group is picked from a
*list* rather than being a value put on the thing in front of you, and because the list
then has the card to itself. It `commitSheet`s on the way in — the rename typed above it
is saved, the courtesy `turnTo` and `openPurge` pay — and every row comes back via
`openPage`, so `setGroup` writes and says so and closes nothing.

A **page about a person** and a **page of what is owed** are the kinds with no default
(`hasDefault`): nothing resolves to either by absence, so `openPage` keeps them out of
the role rather than letting `defPage`'s first-of-its-kind fallback name one. A profile's lines are read under the day each was written
(`madeDay`, off `created` — a day nobody sets and nothing can contradict), newest day
first, and like a note an observation is never owed on a day, never reaches Today
and has no done to flip. `madeDay` is a function declaration rather than a const
because `adopt` calls it from the top-level `load()`, above where it sits in the file. `PROSE`/`isProse` is the set of kinds written in prose — note and
observation — which is what the four rules that used to list both of them now
ask; `FINISHED`/`canFinish` is the other half of that question, the two kinds with a
done to flip (task, event).

A **page of what is owed** (`"iou"`, type `transaction`) is the one page read as a sum
rather than as a list. A line carries a signed `amount`, absent meaning nought, and the
day it changed hands in the event's `date` field — absent meaning the day it was
written, which `amountDay` is the one reader of, because an amount is usually entered
after the fact. `ledgerBuckets` runs the balance oldest-first by that day (`created`
settling a shared one) and hands the rows back newest-first,
each with the balance *after* it, `balanceHeading` stands the total over the page, and
`balanceOn` is what the Index prints beside the page's name in place of a count. It is
the only page of lines with no drag on it — a running balance is true only in the order
the amounts arrived — and striking a line out is what takes a figure out of the sum.
Every sum goes through `hundredths`, because a column of tenths added as fractions
drifts; `money` is the only door an amount comes in through, so what is summed is what
was typed.

**One default per kind.** `defPage(book, kind)` is the live page of that kind carrying
`def`, falling back to the notebook's first live page of that kind — so an old journal
reads back unchanged. Asked with no kind it is the default page **of work**, which is
what the rest of the app means by "the default page" and the only thing a missing `page`
resolves to; that one always exists, while the other two come back `undefined` when the
notebook has no page of the kind, which is the answer their callers want. `landingPage`
is the thin alias that asks it by *entry type* rather than page kind, via `kindFor` —
the inverse of `typeOn`. `withPages` guarantees every notebook has a live page of work,
creating one past `PAGE_KEEP_MAX` if it must, because the invariant outranks the
ceiling — and that whole-list cap is the only one there is: a notebook holds as
many pages as it is given.

Where `def` and `archived` collide the kinds part company, and the reason is which of
them absence points at. A page of **work** carrying `def` never keeps `archived` —
dropping `def` instead would leave every page-less task pointing at a page nobody can
turn to. A page of **notes** is the other way round: the archive wins and the
page stops being the default, because nothing resolves to it by absence and a new note
landing out of sight is the worse outcome. That is also why `canArchive` blocks only the
work default — gating both would strand a notebook holding exactly one page of
notes, default by having no rival and so unputtable-away for ever. `archivePage` deletes
`def` itself as well as `withPages` doing it on load, so the answer does not depend on
whether the journal has been reloaded since.

`setDefaultPage` is the only thing that moves either of the two. For the work it writes
every page-less task in that notebook down on the page it was already on before it flips
the flag: absence means the default, so moving it without that would quietly empty one
page into another. For the notes it moves nothing at all, because a note always names
its page — all that changes is where the next one lands.

**Today** is the other, and the sharper one: it is the only page that filters by *when*
rather than by where, so it reads straight past all three filters above — every
notebook (bar archived ones) and every page, tasks and events alike — never a
note, which carries no deadline and whose star is a lift rather than a claim on a
day, because nothing on a page of notes is owed on one. (`star` is the one
reading that does take it, and the rest of that paragraph says why.) That is also why it
has no tab: the tab strip switches between pages *of the notebook*, and Today belongs
to none, so it is reached by tapping the date in the header instead — the one other
thing up there that no notebook owns. It is still only a
read; `onToday`/`todayBuckets` in `app.js` select, and nothing is copied or moved.

**It is read five ways, and `LENS` is the whole of them**: `today`, `late`, `star`,
`who`, `soon` — a name, a `pick`, a `sort`, and whether the rows stand under
headings. Four of them are one deadline and one star read four ways; `who` is the
fifth and the only one about no day at all — every live task carrying `who`, under the
person holding it. **Each reading is named for the mark it reads**, in one short word
that has to live in a fifth of a phone's width: `star`, not "starred"; `who`, not
"waiting on". `LENS_ORDER` runs from the work that is most yours today to the work
that is least, which is why `soon` is last — it is the one reading you could close the
app on and lose nothing by. Two of the five head their runs (`days` for Soon's dates,
`people` for Who's names) and `renderLens`'s `runs()` is both: a key off the line, a class,
a label. A heading is not a bucket — it is derived from the run beneath it and stops
printing when the last line leaves. Where a heading already says something, the row
does not repeat it: `day: !lens.days` and `who: !lens.people`.
There is no record of a reading anywhere — not in `db.pages`, nothing on disk — the
same trick groups play one level up, so there is nothing to create, nothing to orphan
and `db.page` can never come to name one. `S.lens` says which, session-only like every
other filter in `S`, and **tapping the date always puts it back on the day**.
`isLensView()` is "no page of a notebook under me" and is what nearly every caller
wants; `isTodayPage()` is now the narrower `isLensView() && S.lens === "today"`, asked
by the composer and by the pen beside the date. Only the day keeps buckets and a Done fold: a day has a record of
what it came to, while a claim is something a line stops making the moment it is
settled, so on the other four a settled line simply leaves. Nothing drags on them
either — the deadline orders three and Star has nothing to say about which starred
line leads. **The composer writes on none of the five**: `renderComposer` hides the field
and its button on `isLensView()`, leaving the segment as the whole of the bar, and the
submit handler returns straight away if one ever reaches it. These pages are nowhere —
no notebook, no page — so a line the composer wrote on one would have to be sent to a
page you were not looking at and then announced, which is a line you wrote and had to
read a receipt for.
**The day is the exception and `addDayTask` is the whole of it.** `#stampAdd` — the `+`
in the slot `.stamp-p` leaves empty on the stamp row, shown on `isTodayPage()` and
nothing else — opens a one-field sheet, and what it writes is a task on
`defPage(db.book)` carrying `today: TODAY()`. The field wears the composer's
`.send`, armed while it holds a word, which is the app's one shape for "what
you typed is ready, take it" and the search's button already: a sheet that
saves on close has to say when it is finished with you, and a backdrop the
keyboard is covering does not. No cancel — every sheet here commits what is in
it, and one would make dismissing mean two things. Both halves are what make the day
writable where the other four are not: the default page of work is the landing that
default exists for (never `db.page`, which from here is an accident of where you were),
and the hand mark — not a star — is what puts the line on the page you are standing on,
so there is nothing to announce and the mutation is silent. It is on the day alone
because on the other four a new line would have to claim to be late, or starred by
being written, or held by nobody. A sheet rather than the field unfolding at the foot:
the bar is one height across all five readings, and growing it on one would jump the
list every time you changed which reading you were on. The marks remain the way an
*existing* line reaches any of them, each done where the line already lives: the sun,
the star, a due date, a reminder, a name.

**`who` is whose hands a task is in**, absent meaning yours, and it is a mark on a
task in the same family as `due`, `wake` and `star` — never a sixth type of line,
which would have demanded a sixth kind of page and let `linkPages` carry your chases
off the page of work. Only a task has one: an event happens on its day whoever is
chasing it, nothing in `PROSE` is a job, and an amount's person is the page it is on.
Its block in the sheet is folded while the task is yours, which `foldBlock`
is the whole of — see below. It is a **name and never an id** pointing at a `profile` page — a page can be renamed
or deleted and a line holding an id would outlive what it pointed at, the same reason
a group is a name a page carries. `cleanWho` is the only door one comes in through
(the sheet and the funnel both), so a non-string arrives as no name rather than as the
name `"42"`. `knownWho(book)` derives the sheet's chips from live tasks and that
notebook's pages about people — nothing stored, nothing to prune — matched without
case so one person spelled two ways is one chip. The row says it in `rowMeta`,
leading that line (`Ravi, 21 Nov, work · log`) because it is the one
thing there that is not about a day — **not** as a tag before the words, which was
tried and took the first line away from what the line actually says. It is the bare
name, and the row's whole second line is **divided by a comma and labelled by
nothing**: a bare date is the deadline, which is the day nearly every dated line
carries, and only `back` keeps a word, two bare dates being untellable apart. A
`with` before the name, a `by` before the deadline and a `|` between the pieces were
all tried and all went — each a fifth thing on the line saying what the values had
already said. The comma is the one mark left and it is drawn in the CSS, off every
piece but the last, so `rowMeta` appends nothing and the order of the pieces is the
whole of what it decides; it is quieted to `--dim` there too, because the accent on
that line is lateness and nothing else.

**Four blocks of the entry sheet fold, and `foldBlock` is all of them**: Who,
Follow up and the two moves — every block that is an *invitation* rather than
a fact about the line — a name nobody is holding, a next line nobody has
written, a page the line is not on — and between them the tallest things in
the sheet, which put Mark done and Delete under the card's fold on a phone.
The icon and the word never move; only the control goes. **What the block
holds decides how it opens** and nothing else does: `!!e.who`,
`!!followUpOf(e)` — a sheet that folded away the name a task is waiting on
would be one you could not trust to be telling you everything — and
Follow up opens too where it *leads* the sheet, that being the one place the
block is the question the sheet was opened to answer. The two moves are the
other end of that rule and are **always** shut: a destination is an offer, so
there is nothing in either that could be true of the line and hidden. They are
also the only blocks that grow with the notebook, a row per page of the kind,
which is why a journal worked in for a year pushed Delete further off the
bottom every time a page was named. A destination carries **no icon** — the
heading has the mark and a row does not repeat what its heading said, the rule
the readings of the day keep — and is indented by exactly the icon and its gap
so it begins in the column every row's words begin in; `.s-block-b:has(>
.s-act)` is the whole of that. Nothing is stored
anywhere: the state is read off the entry each time the sheet is built, which
is the rule `S` keeps one tier down, so pressing one is not a `mutate` and
`render()` is never called — the sheet is built once and holds fields
committed on close. The field stays in the DOM when the block shuts, which is
what makes folding not a cancel: a word typed and then folded away is still
written when the sheet closes, because there is no cancel anywhere in this
app. A textarea measured while it was `display:none` measured nothing, so
`autoGrow` hangs its `fit` on the node as `refit` and the fold calls it on the
way open rather than calling `autoGrow` twice and leaving two listeners on one
field.

**`db.hideWaiting`** is ⋯ → Theirs → Hide, the valve `hideLogged` is one shelf
along: `hiddenWaiting(e)` drops live tasks carrying a `who` from `journalBuckets` and
`todayBuckets` and from nowhere else. Settled ones stay (the state it names has
ended), the readings of a claim are untouched (they list lines making a claim, not
the work in front of you), and **`pendingOn`/`openWorkOn` are untouched on purpose** —
the Index must go on counting hidden chases or a page full of them would look
archivable when `canArchive` will refuse. `journalBuckets` returns `held` so the empty
state can say how many are hidden instead of calling the page empty; that sentence is
what squares the count with the page, and it is the reason this is a safe thing to
hide at all. Never the accent,
which is lateness and nothing else; the bullet stays the dot. The search hit says the same thing in the same place,
which is why its second line is now joined as HTML — the name has to carry a
`<mark>`. Delegated lines are **not** penned
off on the Journal or on Today — splitting them would overrule the one ordering tier
that is the user's (the drag), and `pendingOn` would stop matching what the page
shows. `who` is where they gather.

**A follow-up is an ordinary task carrying one field, `from`.**
`followUp(id, text)` sits beside `duplicateEntry` and writes a plain task off
the back of another; the *Follow up* field in the sheet of **any task or
event**, whatever its state (`canFinish`, and nothing more), is its only door,
and it commits on close with `text`, `notes`, the amount and `who`. The parent
is not touched at all — not finished, not marked, nothing written on it —
because what comes of a thing is a new line and not a change to the record of
this one. It was once on settled lines alone, the argument being that while
the work is open the next thing is the composer's job; the composer writes a
line and not a thread, and what comes next is usually known in the middle of a
thing rather than after it. **Where the block stands is what carries the old
rule's half-truth**: `!isLive(e)` puts it at the head of the rows, because a
line that has ended is opened to answer exactly this; `isLive(e)` puts it
after the Star row and above Mark done, because an open line is opened to put
a mark on it and a third empty box between the notes and the marks would be
one to read past on the way — and because the next thing is the thought you
have as you reach for Mark done, which the one close then writes with it.
`upBlock(lead)` is built once and appended at one of the two places, so the two
can never say different things; `lead` is the one that heads the sheet, and it
is the one that opens.
`from` is the id of the line it came off and **the only entry-to-entry pointer
in the file**, which an earlier build refused to write at all. Two things
bought the exception: without it the field reopened empty over a follow-up
already written, so the only way to know you had answered that question was to
remember, and a follow-up read on its own is half a thought. It is held by the
**new** line and never by the finished one, so there is one direction to keep
and deleting a follow-up takes the thread with it — a pointer the other way
round would be a finished line naming something that had gone, which is the
objection that keeps `who` a name rather than an id. The one thing it cannot
survive is `openPurge` clearing the parent, and `linkThread` — the fifth step
of the funnel — drops a `from` that names no line on the way in, leaving an
ordinary task, which is what it always was. `adopt` drops a `from` that is not
a string or that names the line itself; `duplicateEntry` drops it too, a copy
being the same line again and not a second answer to the finished one.
**One to a line.** `followUpOf(e)` finds it (read, never stored, so nothing can
disagree with the file), `followUp` refuses a second, and the sheet shows the
one that exists in place of the field, a `threadRow` printing its words with
a chevron under the same *Follow up* heading — the heading names what the
block is about and does not change tense with the line, which on an open one
would be claiming something about this line rather than pointing at another. Two phones can still write one
each; the first is the one read and the other is a plain task that says where
it came from, because the cap belongs at the door and not in the file. The
follow-up's own sheet carries the mirror block, *Follow-up to*, and both rows
go through `turnTo(id)` — the page-and-sheet jump lifted out of the search hit,
which now calls it too, and which `commitSheet`s on the way past so a word
fixed in one sheet is not lost by turning to the other. Do not give the thread
a reading of its own, do not print it on the row, and do not add a second
pointer going the other way.
The new line takes the notebook and the page and nothing else: open,
unstarred, no `due`, no `wake`, no `who`, no `notes` and **not on Today** —
a line reaches the day by being chosen there. Its page is `pageOf(parent)`,
or the default page of work when the parent sits on an archived page
(`onArchivedPage`) — the refuge `linkPages` already gives a line with nowhere
to be — and an event has no page, so `pageOf` lands its follow-up on that
default anyway. It is labelled (`mutate("Followed up", …)`) for Duplicate's
reason: from Today, Search or the Index the new line lands on a page you are
not looking at, so it has to announce itself and leave a way back.
That label is also why `onSheetClose` writes it **after** the silent commit of
this line's own fields and as its own mutation — the Undo has to take the new
line back without unpicking a word fixed beside it. The two early returns there
(the sheet emptied, nothing changed) became tests for the same reason: neither
is a statement about a line that does not exist yet.

**Three claims put a line on Today**: `due === t`, the day it is owed on,
`e.today === t`, the day it was put there by hand, and `e.wake <= t`, the day you
asked for it back. **All three are a day, and none is a flag.** It was four claims once and then three; `e.star` and `due < t` were the two
that went, and they went the day they were given readings of their own. Taking them
off the day is the whole point of those pages: while they landed here too, the morning
opened holding last month's slipped deadline and everything ever called important, and
a page that can never be emptied is a page you stop reading to the end. **Do not put
them back.** The sun on every row of `late`, `star`, `who` and `soon` is the way across,
and that it is a *decision each morning* rather than a standing rule is the feature.
The hand mark was a flag once and the page it filled was every
morning's choices at once, which is the page nobody reads; as a day it lapses on its
own, so there is nothing to sweep and nothing to rewrite. An old `today: true`
from the build where the mark was briefly retired is not a date, so `adopt` drops it
the way it drops any malformed field.
`madeDay(e) === t` — the day the line was written — **was a fourth claim and is
deliberately not one**. It put every task of the day on the page wherever it was
written, and most of what a notebook is given is put down to be got to later, so the
page became a copy of the journal rather than a plan for the day. Nothing survives of
it: `onToday` never asks when a line was written, and `madeDay` now only serves profiles
and `amountDay`. The pen on the day writes the hand mark because you asked for the line
*on the day* — `addDayTask` saying so in a field, which is the statement the sun makes —
and never because the line is new. Do not reinstate the `created`-based claim in
`onToday`: a line written anywhere else is still not on the day, which is the whole of
what was wrong with the fourth claim.
`onToday` is only ever asked about a task — `e.type !== "task"` returns false straight
after the event clause — because a star on a note or an amount is the lift it is
everywhere and not a claim on a day. **Neither of the first two rolls forward**, which
is why the page can be emptied: a deadline speaks on the one day it names and is Late's
business after that, and the hand mark says which day you chose the line, so the day
turning over ends it. The hand mark reads `isLive(e) || settledDay(e) === t`, so a line you
chose holds the page until it is settled and for the rest of the day it was settled
on; `due === t` stands on its own, because a line owed today is owed today whatever
became of it.
`e.wake` — **the reminder** — is the one claim that *does* stand past its day, and the
only one, which is why it is read `<=` and not `===`. It is a day you asked for the
line back on, and a reminder you were away for is a reminder that failed, so it holds
the page from that morning on. That is precisely the shape `due < t` and `e.star` were
taken off the day for, and it is allowed to because **the sun is a snooze here**.
`onToday` tests nothing against the dismissal: `notToday` is read once, at the top of
the function, and it names a single day — so a reminded line taken off the page is off
for that morning and asks again the next. That is what the user wanted of it, said
plainly: snooze it a day, see it tomorrow. **Nothing is deleted and no day is moved.**
Two earlier builds got this wrong in the two available directions — one deleted `wake`
on the sun, which emptied the page and lost the day you had typed; one read the
dismissal as a lasting answer (`notToday >= wake`), which emptied it for good and left
no way to be reminded again tomorrow. A reminder ends by the work being done or struck
out, or by Clear on its row in the sheet, and those are the only three. Do not add a
fourth that writes something to the line to silence it. The sheet's writer carries the
one guard: setting `wake` drops a `notToday` that already covers it, because asking for
a line back *today* after snoozing it *today* would otherwise be hidden until tomorrow
on the very morning you asked for it — every other way of writing one puts it in the
future, so that is the single case where the two days arrive in the wrong order. It is a *reminder and not a
deadline*, which is the whole reason it is its own field: no reading but Today takes
it, so a line is never late for one. `rowMeta` is the one other thing that looks —
printing `back <day>` under the words while the day is still ahead, after the deadline
and never in the accent — and it stops the morning the reminder arrives, because a past
day sitting under a line is what a missed deadline looks like and that is the one thing
a reminder is not. The lit sun is the cue from then on. Do not
give it a reading of its own, do not let Late or Soon see it, and do not fold it back
into `due`.
`e.notToday` is the mirror of `e.today`: the day you took a line *off*. It exists
because the deadline is not the view's to drop — a line owed today has to be
dismissable for the day without `due` being rewritten. So `toggleToday`
lifts the hand mark first and only then asks whether the line is *still* on, writing
`notToday` when a deadline or an unanswered reminder is what is holding it — and touching `due` and `star`
never. Outside
Search it is the one view that crosses notebooks, so its rows print where a line
actually lives.

**"Absent means the default."** `book` is absent for the first notebook, `page` for its
notebook's default page **of work** — and only that one, so a note on its own default
page still writes the page down: absence has exactly one meaning in the file, and the
other phone's cached build already reads it that way — `group` for a page under no group, `kind` for a page of work,
`archived` for a page you have not put away, `who` for a task that is yours,
`due`/`wake`/`backlog` when they do not apply, `from` for a line that was
simply written rather than written off another. This is the migration
strategy, not an optimisation: a journal written before notebooks or pages existed gains
a record and not one entry is rewritten. Writing an explicit default (`putPage` guards
this) breaks the invariant that makes old files load untouched.

**The invariant funnel.** `load()` → `normalise()` → `withBooks()` / `withPages()` /
`adopt()` per entry / `linkPages()` / `linkThread()`. Import runs the same path, so the two can never
drift. `withBooks`/`withPages` guarantee what every reader assumes: at least one
notebook, at least one page *of work* per notebook, and `db.book`/`db.page` naming real
ones. `linkPages` is where a line and its page are reconciled: a task naming a page of
notes loses the field and falls back to the default, and a note naming anything else is
carried to its notebook's default live page of notes — or becomes a task when the
notebook has none, which is also how a free-standing note from the v1 journal still
lands. It reads `def` straight off the raw array rather than calling `defPage`, because
it runs before there is a `db` to ask, and it runs after `withPages`, so there is at most
one claim per kind to honour. Nothing is ever left somewhere it cannot be read.
`linkThread` is the same idea one field along: a `from` naming a line that is
no longer in the array is dropped, because `openPurge` and an ordinary delete
can both take the line a follow-up came off.
`adopt()` spreads `...raw` first, so **unknown keys survive** — a file from a newer build
round-trips through an older one without losing fields.

**The timer is not journal content.** `db.timer` is `{mins, end}` and absent
unless one is running — an interval to work in, nothing more: no breaks, no
tally, nothing written to a page. It sits in `db` beside `theme`/`text`/`awake`
(the things that describe this screen) rather than in `S`, because on a phone
the page is thrown away the moment you look elsewhere and a timer that could
not survive that could only be had by watching it. What is stored is the
**absolute end**, never a remaining count, so the figure is worked out from the
clock on every tick and cannot drift; `normalise` drops one that has already
run out, because the app was not open to ring it and a late chime is a lie
about the moment. Starting one is **not a `mutate`** — there is nothing to undo
— and `paintTimer` writes one text node rather than calling `render()`, which
is the only redraw in the app that is not a full one: a full redraw every
second would restart every animation and fight the drag. `setTimer` is also the
only place the chime's `AudioContext` can be unlocked, because iOS only allows
that inside a gesture.

**Held is the one departure from that**, and `{mins, left}` is its whole shape:
`holdTimer` swaps `end` for the milliseconds owed and back again, the two fields
are **exclusive**, and each other's absence is what says which this is — a clock
that is not running has no moment it arrives at, so there is nothing truthful to
keep in `end`. A held one is never dropped by `normalise` however long it has
sat (nothing was missed while it was held) and is rewritten to `{mins, left}`
there, so the pair can never both survive a load; `armTimer` counts only while
one is running, so the hold takes the tick with it. The press is the **figure
beside the date**, which used to open the menu and no longer does — the menu is
eight pixels along under the ⋯, so that only ever saved one press, and a control
for a running clock belongs on the one piece of the header that comes and goes
with one. Setting the length and `off` stay in the menu: holding is not ending,
and nothing on this path touches `mins`.

**One way to change state.** `mutate(label, fn)` snapshots for Undo, runs `fn`, saves and
re-renders; `label` makes it undoable, `null` makes it silent. `render()` is a full
redraw from `db` + `S`. There is no partial update and no component state. `S` is
session-only view state (fold flags, ids to animate) and is deliberately never
persisted — a filter or a fold you did not set this session is a trap.

**Build stamps.** `__BUILD_ID__` (index.html, sw.js) and `__BUJO_VERSION__` (app.js) are
literal placeholders when run locally and are `sed`-replaced in CI
(`.github/workflows/pages.yml`). Do not "fix" them. The version shows in the menu footer
— the fastest way to tell whether a phone is running the build you just deployed or a
cached one. Pushes to `main` touching `web/` deploy to GitHub Pages automatically.

## Conventions

- **Comments carry the design reasoning**, in prose, in a consistent voice: they say
  *why* a thing is the way it is, not what the line does. Removing or changing a feature
  means rewriting the comments around it, not just the code — a stale comment here is a
  worse defect than a stale line. Match the density and voice of the surrounding file.
- **Dates read `dd MMM`** everywhere ("21 Nov"), with **no weekday** and never
  "Today"/"Tomorrow"/"Yesterday", so a line means the same thing whenever it is read
  back. `dmy` is the one place that shape lives and `dayLabel`/`writtenLabel` are its
  two doors. A weekday is worked out from a date when it is wanted, and it is wanted
  on the day you are standing in rather than on every row — so the **header stamp**
  keeps its `Wed`, being the one place in the app where a date is the thing being read
  rather than a fact about something else. There is one other exception: the day
  headings inside the Journal's Done fold read `MM/dd` (`shortDay`) because there the
  date is a stamp repeating down the page rather than a day being named. Still
  absolute, which is the half of the rule that carries the reasoning.
- **Portrait, one thumb, phone widths.** The layout is portrait-locked by design. The
  notebook's 5-character name cap is the feature, not a limit to work around: it shares
  the header row with three tabs and a menu, and a tab that gets truncated is not a tab.
  A page name is uncapped — it is read on rows of its own, which clamp it with an
  ellipsis instead. The row has room for three and no more: a fourth tab once cost the
  tab icons their `rem` sizing, and moving Today off the strip and onto the date is
  what bought it back. Anything new up there takes the width from the notebook's name.
- Every type size is `rem` so the text-size setting scales the whole app at once.
  `TEXT_STEPS` is the ladder — seven, a tenth apart — and it sits above `normalise`
  rather than beside the menu that draws it, because `normalise` reads it from the
  top-level load (the `madeDay` reason). `snapText` pulls any other value onto it on
  the way in, rounding up on a tie, so the control can never be dark while the app is
  drawn at a size nobody chose; the previews are worked out from the step, so the row
  cannot drift from the ladder, and `textRow` is the slider that sets it — the one
  control here that is not a row, a segment or a field, because a size has no name to
  put on a column, only a position on a scale. Every
  colour is a token on `:root` redefined in one dark-mode block. Three things are fixed
  pixels, all furniture rather than type: `.icon-btn svg`, because the menu button is;
  `.sep-fold svg`, the chevron on every fold heading, which stands in the 14px of
  left margin a plain `.sep` spends on padding — in `rem` it would grow out of that
  margin and walk the word off the column the headings share; and `.s-slider*`, which
  is a *ruler* and would otherwise grow under the thumb dragging it and carry the notch
  you were aiming at off the end of the row.
  `.tab svg` was the same for as long as there were four tabs, which ate the notebook's
  name at the top step; with three it is `rem` again, and a fourth would undo that.
- The user commits and deploys themselves — leave changes in the working tree unless
  asked otherwise.
