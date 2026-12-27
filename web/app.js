/* bujo — a pocket bullet journal, in three pages.
 *
 * One file, no build, no dependencies. The whole journal is a flat array of
 * entries in localStorage; the notebook narrows it, and then the *type* of an
 * entry decides which page it belongs to. Nothing else filters anything.
 *
 *   Journal   tasks, on one of the notebook's pages; a due date is optional.
 *   Calendar  events. Every event has a date, grouped by day.
 *   Index     the pages of this notebook, to turn to one. The only page that
 *             holds no lines of its own — it is the notebook's own contents.
 *
 * That split is the whole model: a task is something to do whenever, an event
 * is something that happens on a day. A line never moves between the two
 * pages, because changing what kind of thing it is would be writing a
 * different line.
 *
 *   entry = { id, type, text, state, star, notes, book, page, created,
 *             settled, pos }
 *   type  = task                   → Journal, may carry a day it is due by
 *         | event                  → Calendar, carries the day it falls on
 *   due   = a deadline on a task, optional and usually absent. Not `date`: an
 *           event falls *on* its day, a task only has to be reached *by* it —
 *           and the Calendar reads `date`. A task with no due date is not late
 *           and never will be, so it sorts below the dated ones.
 *   state = open | done | dropped  (dropped = struck out, still on the record)
 *   notes = long-form scratch hung off a task or an event, absent when
 *           empty — the questions and the detail behind a line. Never
 *           rendered in the list — a line stays one line — only marked with a
 *           glyph. Neither prose kind carries one: a note's words and a
 *           question's answer are already the place the detail goes, so a box
 *           under them held a note about a note.
 *   book  = which notebook the entry is in, absent for "the first one".
 *   page  = which page of that notebook a task sits on, absent for "the
 *           default one". Only a task carries it: the Calendar reads a
 *           notebook whole, so an event belongs to the book and not to any one
 *           page of it.
 *   created = when it was written. Never printed on the row — a line stays
 *           its words — only in the line's sheet and in search.
 *   settled = when the line was finished or struck out, absent while it is
 *           open. It both groups the Done stack into the days it happened on
 *           and orders it back from the most recent — the one thing a
 *           finished line can be arranged by that you did not have to set:
 *           it is a record of what happened, so it reads in the order it
 *           happened. The days are read off the lines and stored nowhere.
 *           Absent on an older journal too, and that is the whole
 *           migration — such a line falls back to `created`, the way it
 *           sorted before this field existed.
 *   pos   = where a task sits after it has been dragged, absent until then.
 *           One order per line, not one per page: the Journal and Today both
 *           read it, so arranging a day arranges the page too. It shares a
 *           scale with `created` and `settled` (see rankOf), so a line
 *           written after a reorder still lands on top.
 */

/* A phone has no console, so a thrown error used to mean a white screen and
   nothing else — no name, no line, no version, nothing to tell a crash apart
   from a stale cache. This paints whatever went wrong onto the page instead,
   with the build it happened on, and is deliberately the first thing in the
   file so it is already listening before anything can fail. It uses raw DOM
   and no helper, because the helpers are what it may have to report on. */
function crash(where, err) {
  try {
    const was = document.getElementById("crash");
    if (was) was.remove();
    const e = err || {};
    const box = document.createElement("div");
    box.id = "crash";
    box.className = "crash";
    const h = document.createElement("h1");
    h.textContent = where;
    const pre = document.createElement("pre");
    pre.textContent =
      (e.name ? e.name + ": " : "") +
      (e.message || String(err)) +
      "\n\n" +
      (e.stack || "no stack") +
      "\n\nbuild " +
      VERSION_LABEL +
      (navigator.standalone ? " · installed" : " · browser");
    const b = document.createElement("button");
    b.textContent = "Reload";
    b.onclick = () => location.reload();
    box.append(h, pre, b);
    (document.body || document.documentElement).append(box);
  } catch {}
}
addEventListener("error", (ev) => crash("bujo hit an error", ev.error || ev));
addEventListener("unhandledrejection", (ev) => crash("bujo hit an error", ev.reason));

const KEY = "bujo.v2";
/* The dated journal this app replaces. Read once, migrated, and then left
   alone forever — it is the only backup of the old shape, so nothing here
   ever writes to it or clears it. */
const OLD_KEY = "bujo.v1";
/* Stamped from `git describe` at deploy time (see .github/workflows/pages.yml);
   stays the literal placeholder when run locally. Shown in the menu footer —
   the quickest way to tell whether the phone is running the build you just
   saved or a cached one. */
const VERSION = "__BUJO_VERSION__";
const VERSION_LABEL = VERSION.startsWith("__") ? "dev" : VERSION;

const $ = (s, r = document) => r.querySelector(s);
const el = (t, c, h) => {
  const n = document.createElement(t);
  if (c) n.className = c;
  if (h != null) n.innerHTML = h;
  return n;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const safeHtml = (s) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
const buzz = (ms) => navigator.vibrate?.(ms);

/* ── dates ─────────────────────────────────────────────────────────── */

const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const TODAY = () => iso(new Date());
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
const DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = "January February March April May June July August September October November December".split(" ");

/* "21 Nov", with the year only when it isn't this one. Every date in the app
   reads this way — dd MMM, never "Today" or "Tomorrow", so a line means the
   same thing whenever you read it back.
   No weekday. It was there for as long as a date was read as a sentence —
   "Sat 21 Nov" — and what it cost was the width of two more characters on
   every row carrying a day, in the one line of a row where three things
   already compete: whose it is, when it is wanted, where it lives. A weekday
   is a thing you work out from a date when you need it, and you need it on
   the day you are standing in rather than on every line of the page. That one
   is still named in full, in the header, which is the one place in the app a
   date is the thing being read rather than a fact about something else. */
const dmy = (d) =>
  `${d.getDate()} ${MON[d.getMonth()].slice(0, 3)}` +
  (d.getFullYear() === new Date().getFullYear() ? "" : ` ${d.getFullYear()}`);
function dayLabel(s) {
  return dmy(parse(s));
}

/* The same day as a stamp rather than a sentence: "11/05". For a heading that
   repeats down the page — the days inside Done — where the month's name is a
   word saying what a number already says. It is the
   one place in the app a date is not read as dd MMM, and it is still absolute:
   the reason for that rule is that a line should mean the same thing whenever
   it is read back, and a number for the month keeps that promise. The year
   joins it when it is not this one, the way every other date here earns its
   year. */
function shortDay(s) {
  const d = parse(s);
  return (
    `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}` +
    (d.getFullYear() === new Date().getFullYear() ? "" : `/${d.getFullYear()}`)
  );
}

/* When a line was written, for a search hit's second line. The same shape as
   every other date, off a stamp rather than a written day — which is the only
   difference between the two, now that neither names a weekday. */
function writtenLabel(ms) {
  return Number.isFinite(ms) ? dmy(new Date(ms)) : "";
}

/* ── money ─────────────────────────────────────────────────────────── */

/* A page of what is owed is the one page whose lines are numbers as well as
   words, and this is the only arithmetic the app does. Two rules hold it
   together.
   An amount is rounded to the two places money is written in on the way in,
   and `money` is the only door it comes through — so a hand-typed "12.345" is
   12.35 from then on, and what a page sums is exactly what its rows show.
   And every sum is done in whole hundredths. A page is added up on every
   render, and a column of tenths added as fractions drifts, because 0.1 and
   0.2 are not 0.3 in binary — the balance would eventually print a number
   nobody wrote. Integers cannot drift, and a hundredth is the smallest thing
   one of these pages can hold.
   There is no currency anywhere in here, by the same restraint the rest of
   the app shows about what it does not need to know: the page is a note of
   what is owed between two people who both know what they are counting in. */
const money = (v) => (Number.isFinite(+v) ? Math.round(+v * 100) / 100 : 0);
const amountOf = (e) => (Number.isFinite(e.amount) ? e.amount : 0);
const hundredths = (e) => Math.round(amountOf(e) * 100);
const sumOf = (list) => list.reduce((n, e) => n + hundredths(e), 0) / 100;

/* An amount in words. The grouping is the phone's own, because a number is
   read the way the hand holding it writes numbers and — unlike a date — there
   is nothing ambiguous about a thousands mark to protect. The decimals print
   only where there are any: a page of whole amounts should read as whole
   amounts and not as a column of ".00".
   The sign is always printed, the plus as much as the minus. Which way an
   amount went is most of what it says, and a bare number would leave that to
   the colour — which is not a thing you can read out loud, or in the dark. */
const fmtMoney = (n) => {
  const a = Math.abs(n);
  const d = Number.isInteger(a) ? 0 : 2;
  return a.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
};
const signed = (n) => (n < 0 ? "−" : n > 0 ? "+" : "") + fmtMoney(n);
/* And the one thing the colour says that the sign does not: which way a
   column of them went, without reading any of it. */
const signClass = (n) => (n > 0 ? " is-plus" : n < 0 ? " is-minus" : "");

/* ── notebooks ──────────────────────────────────────────────────────── */

/* Several journals in one app — work, private, whatever else — with one open at
 * a time. This is a *filter* rather than a restructure: entries carry an
 * optional `book`, and one accessor decides what its absence means. So a
 * journal written before notebooks existed upgrades by gaining a notebook
 * record, and not one entry is rewritten.
 *
 *   book = { id, name, archived? }
 *
 * Theme, text size and Hide-logged stay device-wide — they describe this
 * screen, not this journal.
 *
 * Archiving is the same trick one level up: `archived` is a *filter* on the
 * notebook list, not a deletion. An archived notebook keeps every entry it ever
 * had, drops out of the picker and the move-a-line rows, and stops counting
 * against BOOK_MAX — so a finished quarter can step aside without anyone having
 * to empty it first.
 */

/* And one level down, pages — the tabs down the edge of a paper notebook.
 *
 *   page = { id, book, name, kind?, group?, def?, archived? }
 *
 * The same filter trick a third time: a task carries an optional `page`, and
 * its absence means the notebook's *default* page — the first live page of
 * work for that book, which always exists. So a journal written before pages
 * existed gains a page record per notebook and not one entry is rewritten.
 *
 * `kind` says what the page holds: absent for the page of work it has always
 * been, `"notes"` for a page of notes, `"qa"` for a page of questions — a
 * spelling kept for the reason given beside PAGE_KINDS — and `"profile"` for a
 * page about one person. And `archived` is the notebook's own
 * trick one level down — a filter on the page list rather than a deletion. An
 * archived page keeps every line it holds, leaves the Index for a fold at its
 * foot, and drops out of the move-a-line rows and out of Today, so a project
 * that is finished can step aside without being emptied first. It is the one
 * page you cannot turn to: restore it and it is an ordinary page again.
 *
 * Only the Journal narrows to a page. The Calendar reads the whole notebook,
 * because a day is something you want to see across every page at once —
 * splitting it would mean checking five pages to find out what is on today.
 * The Index is the first of the three: the list of these pages themselves, and
 * the one place a page is turned to, named, made or deleted.
 *
 * And a fourth time, but only as far as a heading goes: a page carries an
 * optional `group`, and its absence means it is under none. A group is that
 * name and nothing else — no record, no id, no list of them anywhere — so
 * groupsIn() derives the set from the pages that carry it. It is read in the
 * Index and read nowhere else: a group narrows nothing, holds nothing, and
 * never reorders db.pages, whose first entry is still the default page.
 */

/* How many notebooks you can have *open* at once. Archived ones are outside
   this — that is the whole point of archiving one. */
const BOOK_MAX = 6;
/* The whole list, archive included, is capped too. */
const BOOK_KEEP_MAX = 40;
/* A ceiling on the page list as a whole, as BOOK_KEEP_MAX is for the shelf.
   There is no per-notebook one, and deliberately so: a page is cheap — a name
   and a filter — and the Index is a list you scroll like any other, so a
   ceiling there only ever stopped a notebook being kept the way its owner
   wanted. What is capped is the size of the file, not how one journal is
   written, which is why the number is far past anything reached by hand. */
const PAGE_KEEP_MAX = 160;
/* Five for a notebook: it shares one header row with three tabs and a menu,
   so every character it takes is one the rest cannot have. */
const BOOK_NAME_MAX = 5;
/* Twelve for the person a task is waiting on. It is read as a tag at the head
   of the line's own words, which clamp to one row, so every character of the
   name is a character of the task you can no longer read — and what belongs
   there is what you would say out loud when you chased them, which is a given
   name. Capped rather than refused, like the notebook's: a longer one is
   trimmed to fit and the line still says whose it is. */
const WHO_NAME_MAX = 12;
/* A page has no such ceiling. The notebook's does its work because the name
   sits in a header row it shares with three tabs and a menu; a page is read on
   a row of its own in the Index, on the stamp above the Journal and in the
   move-a-line rows, and every one of those can give a long name the width or
   trail it off. Short is still the better name — it just is not enforced. */
/* What the first notebook and its first page are called, for a journal that
   has never been opened before. */
const BOOK_FIRST = "bujo";
const PAGE_FIRST = "log";

/* What a page holds, and there are five. Absent means tasks — the page of
   work a page has always been, so the field is one more thing that means the
   default by not being there, and no journal ever written needs touching to
   gain it. `"notes"` is the page of notes: lines you wrote down to keep, the
   words on the row being the whole of what was kept. `"qa"` is the page of
   questions: you write what you want to know, and the answer goes on the same
   line when you have it. `"profile"` is a page about one person: its name is
   their name, its lines are what you have noticed about them, and they are
   read under the day each was written. It is a page of a notebook like any
   other and not an address book — there is no field on it for anything, and
   nothing on it is a contact detail. `"iou"` is a page of what is owed
   between you and whoever the page is named after: its lines are amounts,
   each one signed, and what the page is for is the number they come to. It is
   the only page here whose lines are read as a sum rather than as a list,
   which is why it is also the only one you cannot reorder — see renderLedger.
   A page holds one of the five and never two, because the field at the foot
   of the screen asks nothing — the page you are on is what decides what you
   are writing, and a page holding more than one kind would have to start
   asking.
   `"notes"` means on disk exactly what it has always meant, so not one page
   already written changes hands; the page of questions took the new spelling
   because it is the new thing. That matters more than it looks: this journal
   is read on two phones that each cache their own copy of the app, and a build
   that has not updated still reads a notes page as a notes page. */
const PAGE_KINDS = new Set(["notes", "qa", "profile", "iou"]);
const isNotesPage = (pg) => !!pg && pg.kind === "notes";
const isQuestionPage = (pg) => !!pg && pg.kind === "qa";
/* A page about one person. The page *is* the person — its name is their name,
   which is why it needs no field for one and holds none of the things a
   contact holds. What is on it is what you noticed, and the only thing a line
   there has to know about itself is the day it was written. */
const isProfilePage = (pg) => !!pg && pg.kind === "profile";
/* A page of what is owed. Named for the note you would have written on paper
   and not for a ledger, because that is the whole of what it is: one page to
   a person, every amount that has passed between you on it, and the balance
   at the head of it. */
const isIouPage = (pg) => !!pg && pg.kind === "iou";
/* The page of work, which is the one a page is when it says nothing. Worth a
   name of its own because what most of the rules below care about is not which
   of the other two a page is but whether it can hold a task — the default
   page, the last page a notebook cannot lose, the page a line falls back to.
   Asking "not a page of questions" would have quietly let a page of notes
   through every one of them. */
const isWorkPage = (pg) => !!pg && !pg.kind;
/* The kind of line a page is written in: the one thing its composer writes,
   its render reads and its count counts. */
const typeOn = (pg) =>
  isNotesPage(pg)
    ? "note"
    : isQuestionPage(pg)
      ? "question"
      : isProfilePage(pg)
        ? "observation"
        : isIouPage(pg)
          ? "transaction"
          : "task";
/* And what that kind is called out loud, for the one place a page has to name
   its own kind: there are three defaults now, so "the default page" no longer
   says which. */
const kindWord = (pg) =>
  isNotesPage(pg)
    ? "notes"
    : isQuestionPage(pg)
      ? "q&a"
      : isProfilePage(pg)
        ? "people"
        : isIouPage(pg)
          ? "iou"
          : "work";

/* Whether anything can land on a page of this kind by *absence* — which is
   the whole of what being the default means, and so the whole of whether the
   kind has one to offer. Work, notes and q&a do: a task that names no page, a
   note or a question carried off a page that cannot hold it. A page about a
   person and a page of what is owed do not, and for the same reason — an
   observation is written on that person's own page or not at all, and an
   amount on the page of the person it passed between. Nothing else writes
   either kind, so a flag saying which one was the default would be a flag you
   could set and watch decide nothing. */
const NO_DEFAULT = new Set(["profile", "iou"]);
const hasDefault = (pg) => !!pg && !NO_DEFAULT.has(pg.kind);

const newBook = (name) => ({ id: uid(), name });
const newPage = (book, name, kind) => {
  const p = { id: uid(), book, name: cleanPage(name) || PAGE_FIRST };
  if (PAGE_KINDS.has(kind)) p.kind = kind;
  return p;
};

/* Display labels, for a notebook, a page and the person a task is waiting on.
   Trimmed, collapsed and never empty; `max` caps the length where there is a
   ceiling, and a page passes none, so `slice(0, undefined)` keeps the whole
   name. Normalise, or return null.
   Trimmed again after the cut, because the cut can land in the middle of a
   space: "Bartholomew Alexander" at twelve characters is "Bartholomew " and
   the name would have carried a trailing space into every row that printed
   it. Only the longer caps ever reach the case, and a second trim is cheaper
   than every reader having to remember it. */
const cleanLabel = (s, max) => {
  const t = String(s || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
  return t || null;
};

/* A page's name is lower case, always and everywhere. It is a tab down the
   edge of the notebook rather than a title: "Work", "work" and "WORK" name the
   same page by any reading a person would give them, and allowing all three
   would put three of them in the Index and leave you guessing which one a line
   went to. The notebook keeps whatever case you gave it — that name is the
   journal's, and it is read on its own in the header. This runs in the funnel
   as well as at the keyboard, so a journal written before the rule, or
   imported from one, comes into line on the next load. */
const cleanPage = (s) => {
  const t = cleanLabel(s);
  return t && t.toLowerCase();
};

/* The person a task is waiting on, as it is written down. Whatever case you
   typed, unlike a page's: this is somebody's name and not a tab down the edge
   of the notebook, and a name is spelled the way its owner spells it. Which
   means two spellings of one person are two names here, and that is the cost
   of the field being a name at all — see `who` in adopt for why it is not an
   id. The chips in the sheet are what keep you from paying it.
   It is also the only door a name comes in through — the sheet's field and the
   funnel both — the way `money` is the only door an amount comes in through,
   which is why the string check is here rather than at either end of it. A
   file carrying a number where a name should be arrives as no name at all,
   not as the name "42": every other field of words in this app is read
   `typeof === "string"` and this one is a field of words. */
const cleanWho = (s) =>
  typeof s === "string" ? cleanLabel(s, WHO_NAME_MAX) : null;

/* Guarantees the one invariant every reader depends on: at least one notebook
   exists, and db.book names a real one. Called by load() and by import, so the
   two can never drift apart. */
function withBooks(raw) {
  let books = Array.isArray(raw.books) ? raw.books : [];
  books = books
    .filter((b) => b && typeof b === "object" && cleanLabel(b.name, BOOK_NAME_MAX))
    .slice(0, BOOK_KEEP_MAX)
    .map((b) => {
      /* "journal" was the default name back when one could be 14 characters.
         Truncating it would leave every journal in the world reading "journ",
         so the old default becomes the new one; a name someone picked for
         themselves is only ever shortened. */
      const name = b.name === "journal" ? BOOK_FIRST : cleanLabel(b.name, BOOK_NAME_MAX);
      const out = { id: typeof b.id === "string" && b.id ? b.id : uid(), name };
      if (b.archived) out.archived = true;
      return out;
    });
  if (!books.length) books = [newBook(BOOK_FIRST)];
  // never leave every notebook archived — there would be nothing to open
  if (!books.some((b) => !b.archived)) delete books[0].archived;
  raw.books = books;
  const live = books.filter((b) => !b.archived);
  if (!live.some((b) => b.id === raw.book)) raw.book = live[0].id;
  return raw;
}

/* The page half of the same invariant: every notebook has at least one page,
   its first one is the default, and db.page names a real page of db.book.
   Called by load() and by import, right after withBooks — it needs the book
   list already settled, since a page with no notebook is not a page. */
function withPages(raw) {
  const known = new Set(raw.books.map((b) => b.id));
  const kept = [];
  (Array.isArray(raw.pages) ? raw.pages : []).forEach((p) => {
    if (!p || typeof p !== "object" || !known.has(p.book)) return;
    const name = cleanPage(p.name);
    if (!name) return;
    /* The one ceiling is on the list as a whole, archived pages counted with
       the rest: a notebook holds as many pages as it is given, so there is no
       per-notebook tally here and nothing an archived page makes room for. */
    if (kept.length >= PAGE_KEEP_MAX) return;
    const pg = { id: typeof p.id === "string" && p.id ? p.id : uid(), book: p.book, name };
    /* What the page holds, absent for the ordinary page of work. */
    if (PAGE_KINDS.has(p.kind)) pg.kind = p.kind;
    /* A group is a label a page carries, not a record of its own, so there is
       no list of them to keep straight and nothing here to orphan. Absent
       means ungrouped, which is how a journal written before groups needs no
       migration — the same trick as `book` and `page` one level down again. */
    const group = cleanPage(p.group);
    if (group) pg.group = group;
    /* One default to a notebook *per kind*: a page of work where a task
       lands, a page of notes where a note does, a page of q&a where a question
       does. A file claiming two of a kind has the first honoured and the rest
       dropped, rather than leaving `defPage` to pick by an order that is not
       the question being asked. The kinds do not compete, so a notebook can
       carry three of these and they say three different things. */
    const wantsDef =
      p.def === true &&
      !kept.some((k) => k.book === p.book && (k.kind || null) === (pg.kind || null) && k.def);
    /* Put away — but never the default page of *work*, which is where a line
       that names no page lives and so has to stay readable. A file claiming
       both loses the archive rather than the flag: dropping `def` instead
       would leave every page-less task in the notebook pointing at a page
       nobody can turn to. This is why `defPage(book)` can trust what it finds.
       The other two kinds are the other way round, because nothing resolves to
       them by absence — a note always names its page. There the archive wins
       and the page simply stops being the default, which costs nothing: the
       role falls to the notebook's next live page of that kind, and a new note
       landing on a page you cannot turn to would be the worse outcome by far. */
    if (p.archived === true && !(wantsDef && !pg.kind)) pg.archived = true;
    if (wantsDef && !pg.archived) pg.def = true;
    kept.push(pg);
  });
  /* A page of work for any notebook without one — the notebook of a journal
     written before pages existed, which has no pages at all, and the one whose
     pages are all notes, which has nowhere for a line that names no page to
     live. Both are the same hole: absence has to go on meaning exactly one
     page, and that page has to be able to show a task. This runs past
     PAGE_KEEP_MAX on purpose — a notebook with nowhere to put the lines it
     already holds is worse than a notebook over the ceiling. */
  raw.books.forEach((b) => {
    if (!kept.some((p) => p.book === b.id && !p.kind && !p.archived))
      kept.push(newPage(b.id, PAGE_FIRST));
  });
  raw.pages = kept;
  /* And db.page naming a page you can actually be on: an archived one is not,
     which is what makes archiving the page you are reading safe. */
  const here = kept.filter((p) => p.book === raw.book && !p.archived);
  if (!here.some((p) => p.id === raw.page)) raw.page = here[0].id;
  return raw;
}

const liveBooks = () => db.books.filter((b) => !b.archived);
/* An entry with no `book` belongs to the first notebook — which is how a
   journal written before notebooks needed no migration. */
const bookOf = (e) => (db.books.some((b) => b.id === e.book) ? e.book : db.books[0].id);
const curBook = () => db.books.find((b) => b.id === db.book) || db.books[0];
const bookName = (id) => db.books.find((b) => b.id === id)?.name || BOOK_FIRST;
/* Every entry in the notebook you are looking at. Page-blind on purpose: the
   Calendar reads a notebook whole, and the Journal is the one that narrows
   further — see journalBuckets. */
const mine = () => db.entries.filter((e) => bookOf(e) === db.book);

/* The pages of one notebook, in order — archived ones included, because the
   Index has to list those too and withPages has to count them. */
const pagesIn = (book) => db.pages.filter((p) => p.book === book);
/* The ones that are not put away: what every reader but the Index's own
   archive fold means by "the pages of this notebook". */
const livePages = (book) => pagesIn(book).filter((p) => !p.archived);
/* The default page of one kind: where a line of that kind lands when nothing
   else has been said about where it goes — the page of that kind that says it
   is, else the notebook's first. `def` is absent on every page of a notebook
   nobody has chosen for, which is how a journal written before the default
   could be moved reads back exactly as it did — the same trick as `book`,
   `page`, `group` and `kind`, one level along.
   Asked with no kind it is the default page of *work*, which is the one the
   rest of the app means by "the default page" and the one thing a missing
   `page` resolves to. That one always exists, because withPages guarantees a
   live page of work; the other two can come back undefined, and that is the
   answer their callers want — a notebook with nowhere to put a note is better
   off not offering the kind than refusing it once the words are typed. */
const defPage = (book, kind = null) => {
  const of = livePages(book).filter((p) => (p.kind || null) === kind);
  return of.find((p) => p.def) || of[0];
};
/* Pages are sorted by kind and lines by type, and the two are the same three
   things under different names. `typeOn` reads a page's kind as a type; this
   reads a type as a kind, which is what you need to ask where a line lands. */
const kindFor = (type) =>
  type === "note"
    ? "notes"
    : type === "question"
      ? "qa"
      : type === "observation"
        ? "profile"
        : type === "transaction"
          ? "iou"
          : null;
const landingPage = (book, type) => defPage(book, kindFor(type));
/* The groups of one notebook, in the order their first page appears. This is
   the whole existence of a group: write the name on a page and the group is
   there, take it off the last page carrying it and the group is gone. There is
   nothing to create first and nothing left behind, which is why a group can
   never be empty and never needs deleting. */
const groupsIn = (book) => [...new Set(livePages(book).map((p) => p.group).filter(Boolean))];
/* The pages of one group — `null` for the ones in no group at all. An archived
   page is in none of them: a heading over a page you cannot turn to would be a
   heading over nothing, and the archive is one list at the foot rather than a
   thing scattered through the groups. */
const inGroup = (book, g) => livePages(book).filter((p) => (p.group || null) === g);
/* Everyone one notebook is already waiting on, for the chips in the sheet.
   Derived exactly as a group is and kept nowhere: the names come from the
   lines that carry them and from the pages about people, so there is no list
   to add to, none to prune, and nothing that can name somebody this journal
   has no line about any more.
   Live tasks lead, most recently written first, because the person you are
   about to chase is nearly always the person you last chased. The pages about
   people come behind them — a page whose name is somebody's name is this
   notebook saying it knows them, which is exactly the suggestion wanted here.
   Their names arrive lower case, because a page's name is, and they are
   offered as they are written rather than capitalised on the way out: this
   journal already calls that person `ravi`, and a chip that quietly retitled
   them `Ravi` would make two spellings of one person out of the one place that
   knew their name.
   Matched without case so the same person offered from both ends is one chip,
   and the spelling kept is the one already on a line. Six at most — it is a
   row of suggestions under a field you can always type into, and a seventh
   would wrap it. */
const knownWho = (book) => {
  const seen = new Map();
  const add = (n) => {
    const k = n.toLowerCase();
    if (!seen.has(k)) seen.set(k, n);
  };
  db.entries
    .filter((e) => e.who && isLive(e) && bookOf(e) === book)
    .sort((a, b) => b.created - a.created)
    .forEach((e) => add(e.who));
  livePages(book)
    .filter(isProfilePage)
    .forEach((pg) => add(pg.name));
  return [...seen.values()].slice(0, 6);
};
/* A task with no `page` is on its notebook's default page — which is how a
   journal written before pages needed no migration. A page that belongs to
   another notebook is no page of this entry's, so it falls back too. */
const pageOf = (e) => {
  const book = bookOf(e);
  const p = db.pages.find((x) => x.id === e.page);
  return p && p.book === book ? p.id : defPage(book).id;
};
const curPage = () => db.pages.find((p) => p.id === db.page) || defPage(db.book);
const pageName = (id) => db.pages.find((p) => p.id === id)?.name || PAGE_FIRST;
const onPage = (e) => pageOf(e) === db.page;
/* A line on an archived page is put away with it, the way a line in an
   archived notebook is. Only a line that names a page can be: an event has
   none, and the page a bare task falls back to is the default, which is never
   archived — so the question is always about an explicit `page`. */
const onArchivedPage = (e) => {
  if (e.type === "event" || !e.page) return false;
  const p = db.pages.find((x) => x.id === e.page);
  return !!p && !!p.archived;
};
/* Where a line goes when it lands on a page: absent for the default page of
   work, so the stored shape stays the same whether or not anyone made a second
   page. Deliberately only that one, now that notes and q&a have defaults of
   their own — a note on its default page still writes the page down. Absence
   has exactly one meaning in the file and it is the one every older build and
   every older journal already reads it with; teaching it a second, kind-
   dependent one would have the other phone's cached build re-home every note
   it found with no page. So the three defaults are alike in where a new line
   lands and unalike in what is written to disk, and that is the right place
   for them to differ. */
const putPage = (e, pid) => {
  if (pid === defPage(bookOf(e)).id) delete e.page;
  else e.page = pid;
};

/* ── store ─────────────────────────────────────────────────────────── */

/* The first journal teaches the app with its own lines. The star marks the ones
   that should also be waiting on the page a fresh install opens on — the two
   gestures and the line explaining the mark itself — so Today is not an empty
   page the first time it is seen, and the gestures are learnable right where
   you land. */
const WELCOME = [
  { type: "task", text: "Swipe a line left for its actions, right to finish it", star: true },
  { type: "task", text: "Hold a line, then drag it to reorder", star: true },
  { type: "task", text: "Star a line to put it on Today, or give it a day it is due", star: true },
  { type: "task", text: "Tap the text for notes, a due date and the rest", star: false },
  { type: "event", text: "Events live on the Calendar" },
  { type: "task", text: "The Index turns to another page of this notebook", star: false },
];

function fresh() {
  const now = Date.now();
  const first = newBook(BOOK_FIRST);
  const firstPage = newPage(first.id, PAGE_FIRST);
  return {
    v: 2,
    theme: "auto",
    text: 1,
    hideLogged: false,
    hideWaiting: false,
    awake: false,
    view: "today",
    books: [first],
    book: first.id,
    pages: [firstPage],
    page: firstPage.id,
    entries: WELCOME.map((w, i) => {
      const e = {
        id: uid(),
        type: w.type,
        text: w.text,
        state: "open",
        star: !!w.star,
        created: now + i,
      };
      if (w.type === "event") e.date = TODAY();
      return e;
    }),
  };
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && Array.isArray(raw.entries)) return normalise(raw);
  } catch {}
  /* Nothing in the new shape. If the dated journal is still on this device,
     this is the one moment we bring it across. */
  try {
    const old = JSON.parse(localStorage.getItem(OLD_KEY));
    if (old && Array.isArray(old.entries)) {
      const next = migrateV1(old);
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    }
  } catch {}
  return fresh();
}

/* ── the one-time migration ────────────────────────────────────────── */

/* The old journal put a date on everything and paged by it. The new one keeps
 * dates only where they mean something — an event — so the migration is mostly
 * about *dropping* a field rather than translating one:
 *
 *   task         → Journal. The date goes; `created` already records when the
 *                  line was written, which is what the row now prints.
 *   note         → Journal, as a task. The old journal had a third kind of
 *                  line; notes now hang off an entry instead, so a
 *                  free-standing one arrives as the task it always half was.
 *   event, dated → Calendar. The date is kept, the time of day is not: an
 *                  event is placed on a day here.
 *   event, no date (the old Someday collection) → it cannot sit on a calendar,
 *                  so it becomes a task. The words are the part worth keeping.
 *   state "moved" → dropped entirely. A `›` stub is the shadow a migration
 *                  between dated pages left behind; with no dated pages there
 *                  is nothing for it to point at.
 *   state "doing" → open. Board pages are gone, and that was the only place
 *                  in-flight could be set or seen.
 *   repeat rules  → the rule is stripped and the line stays as one ordinary
 *                  task. Generated occurrences were never stored, so most of a
 *                  series simply evaporates; the ones you had actually touched
 *                  are real entries and are kept.
 *   Someday tasks → ordinary tasks on the page. The old collection was a
 *                  place to put what you were not doing yet, and this app
 *                  has no such place: an open task is an open task, and the
 *                  page is where it waits.
 *   tags         → dropped. A tag was a group to read on a page this app no
 *                  longer has, so the label goes and the words of the line —
 *                  the part anyone would miss — stay.
 *
 * Notebooks, stars, per-entry notes, text size and `created` all carry over as
 * they are.
 */
function migrateV1(old) {
  const next = withPages(withBooks({
    v: 2,
    theme: ["auto", "light", "dark"].includes(old.theme) ? old.theme : "auto",
    text: Number.isFinite(old.text) ? old.text : 1,
    hideLogged: !!old.hideLogged,
    awake: false,
    view: "today",
    /* Page size was a notebook property and is gone; everything else about a
       notebook survives. */
    books: Array.isArray(old.books)
      ? old.books.map((b) => {
          const out = { id: b?.id, name: b?.name };
          if (b?.archived) out.archived = true;
          return out;
        })
      : [],
    book: old.book,
    /* The dated app had no pages, so every notebook gets its default one and
       every line lands on it — withPages fills them in. */
    pages: [],
    entries: [],
  }));
  const books = new Set(next.books.map((b) => b.id));

  /* One line per repeating series is enough: every occurrence of a repeat
     carries the same words, and undated they would land on the page as a pile
     of identical tasks. Finished ones are real history and all stay. */
  const seenSeries = new Set();
  const out = [];

  for (const raw of old.entries) {
    if (!raw || typeof raw !== "object") continue;
    const text = typeof raw.text === "string" ? raw.text.trim() : "";
    if (!text) continue; // a line with no words was never an entry
    if (raw.state === "moved") continue;

    /* The dated app had a third kind of line, the free-standing note. Its
       words are worth keeping, so it arrives as a task — visible on the page
       where it can be struck out or deleted, rather than quietly filed
       somewhere it would never be read again. */
    let type = ["task", "note", "event"].includes(raw.type) ? raw.type : "task";
    if (type === "note") type = "task";
    const dated = isDate(raw.date);
    const state = raw.state === "done" ? "done" : raw.state === "dropped" ? "dropped" : "open";

    const e = {
      id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
      type,
      text,
      state,
      star: !!raw.star,
      created: Number.isFinite(raw.created) ? raw.created : dated ? parse(raw.date).getTime() : Date.now(),
    };
    if (typeof raw.notes === "string" && raw.notes.trim()) e.notes = raw.notes.trim();
    if (books.has(raw.book)) e.book = raw.book;

    if (type === "event") {
      /* The old time of day is dropped — a day is enough — and an undated
         event cannot sit on a calendar, so its words carry on as a task. */
      if (dated) e.date = raw.date;
      else e.type = "task";
    } else {
      /* One occurrence of a repeat is enough once the dates are gone. */
      if (state === "open") {
        const series = typeof raw.from === "string" && raw.from ? raw.from : raw.repeat ? e.id : null;
        if (series) {
          if (seenSeries.has(series)) continue;
          seenSeries.add(series);
        }
      }
    }
    out.push(e);
  }

  next.entries = out;
  return next;
}

/* Every entry gets the same defaults a fresh one gets, so a file saved by any
   build loads. Unknown keys are kept — a file from a *newer* build is still
   someone's data, and dropping fields we don't recognise would quietly destroy
   it on the next export. */
const TYPES = new Set(["task", "event", "note", "question", "observation", "transaction"]);
/* The kinds written in prose rather than as a checklist: a thought you kept, a
   thing you want to know, a thing you noticed about someone. None of them is
   owed on a day, none is ever carried out, and none carries a second box under
   its words — what each has to say, it says in them. Worth one name because
   four separate rules used to ask the same question by listing the kinds, and
   a fifth kind would have had to find all four. */
const PROSE = new Set(["note", "question", "observation"]);
const isProse = (e) => !!e && PROSE.has(e.type);
/* The kinds that are carried out, which is the other question four rules used
   to ask by listing types: a task is done when you have done it, and an event
   when the day it falls on has been. Nothing else in the notebook has a
   finish to flip — a note is kept, a question is answered, an observation
   happened, and an amount that changed hands changed hands. Those are struck
   out when they stop being worth keeping and deleted when they were never
   worth writing, which is the pair of moves every line has. */
const FINISHED = new Set(["task", "event"]);
const canFinish = (e) => !!e && FINISHED.has(e.type);
/* The pages, in the order you travel through them: swipes and arrow keys step
   this list, and the slide comes in from the side it says. Today leads — it is
   the only page that answers the question you open a notebook with. Behind it
   the notebook's own three — the Index the way a contents page comes first,
   being a read of the notebook's shape and the way you turn to a page of it,
   then the two pages a line can live on. Only those three have a tab: Today is
   not a page of the notebook, so it is reached from the date in the header
   instead. It keeps its place at the head of this list all the same, because a
   swipe still has to know which way the page it leaves should go. */
const VIEWS = ["today", "index", "journal", "calendar"];
/* What each page is called, for the toast that names it on arrival — the tabs
   themselves are icons only. */
const VIEW_NAME = { today: "Today", journal: "Journal", calendar: "Calendar", index: "Index" };
const STATES = new Set(["open", "done", "dropped"]);

function adopt(raw, i, books) {
  if (!raw || typeof raw !== "object") return null;
  const text = typeof raw.text === "string" ? raw.text.trim() : "";
  if (!text) return null;
  const e = {
    ...raw,
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    /* "goal" is a kind of line this app no longer has — it was a task with a
       deadline all along, and arrives as the task it half was. */
    type: TYPES.has(raw.type) ? raw.type : "task",
    text,
    state: STATES.has(raw.state) ? raw.state : "open",
    star: !!raw.star,
    created: Number.isFinite(raw.created) ? raw.created : Date.now() + i,
  };
  if (e.type === "event") {
    /* An event with no usable date would be invisible — the Calendar has no
       page for it — so it lands on today rather than vanishing. */
    e.date = isDate(raw.date) ? raw.date : TODAY();
    delete e.time; // an event is placed by its day, never by a clock
    /* An event already says which day it is on, so every mark a task can
       carry about a day — on this one, not on this one, back to me on this
       one — would either repeat its date or argue with it. Only a line owed
       on a day it did not name itself has anything to dismiss, nothing to be
       put on a day it is already on, and nothing to be brought back to a day
       it is standing on. */
    delete e.today;
    delete e.notToday;
    delete e.wake;
    /* And nobody is waiting on an event. What `who` says is that a line is not
       yours to carry out, and an event is nobody's to carry out — it is a
       thing that happens on its day, which arrives whoever is or is not
       chasing it. A meeting with someone is still your own line to keep. */
    delete e.who;
  } else if (isProse(e)) {
    /* None of them is owed on a day. Nothing a deadline brings with it belongs
       to one, and that includes the dismissal, which exists only to argue with
       a deadline that is not there, and the reminder, which brings a line back
       to a day — there being no day here for either to be about. The star stays — on these pages it is the
       lift it has always been, and never a claim on a day, because Today reads
       no line but a task. */
    delete e.due;
    delete e.today;
    delete e.notToday;
    delete e.wake;
    delete e.date;
    delete e.time;
    /* And nobody is waiting on any of them either, for the reason none of them
       has a done to flip: a thought you kept, a thing you noticed and a thing
       you want to know are not jobs, so there is no job here to be in anyone
       else's hands. A question comes nearest and still is not one — what a
       question waits for is its answer, and the empty field *is* that state. */
    delete e.who;
    /* Done is a task's ending. These are struck out when they stop being worth
       keeping, asking or remembering and deleted when they were never worth
       writing — there is no third thing to have been carried out, answering a
       question is filling it in rather than finishing it, and an observation
       is a thing that happened, which nothing can finish. A file saying one
       was done has the line put back on its page, which is the only state it
       can be read in. */
    if (e.state === "done") e.state = "open";
  } else if (e.type === "transaction") {
    /* An amount is not owed on a day and is not carried out: it is a thing
       that happened, so nothing a deadline brings with it belongs to one, the
       dismissal included. A file saying one was done has the line
       put back on its page: open is the only state an amount can be read in,
       and striking one out is how a figure that should never have counted
       stops counting. The hand mark goes with the dismissal: a page read as a
       sum is not a day's work, and none of those marks could ever be true of a
       line on it — the reminder least of all, a figure being a thing that has
       already happened rather than a thing still to be got to.
       The day it happened on is its own field, because an amount is usually
       written down after the fact — the receipt is in your pocket on Tuesday
       for the dinner on Saturday, and a page that filed it under Tuesday
       would be filing the wrong day and summing in the wrong order. It is the
       event's `date` and read the event's way, a day and never a clock.
       Absent means the day the line was written, which is the day nearly
       every amount happened on and the only day any amount in a journal
       written before this had — the same trick `book` and `page` play a level
       up, so there is nothing here to migrate and no entry to rewrite. A
       written day that arrives spelled out is dropped for that reason:
       absence has one meaning in the file, and writing it down would be
       writing the default. */
    delete e.due;
    delete e.today;
    delete e.notToday;
    delete e.wake;
    delete e.time;
    /* The person is the page here, not a field: a page of what is owed is one
       person's, and every line on it has already passed between the two of
       you. A name on one of these would be naming them twice. */
    delete e.who;
    if (isDate(raw.date) && raw.date !== madeDay(e)) e.date = raw.date;
    else delete e.date;
    if (e.state === "done") e.state = "open";
  } else {
    // a task's deadline is optional — most tasks are just things to do
    if (isDate(raw.due)) e.due = raw.due;
    else delete e.due;
    /* `today` — the day you put the line on Today by hand — and `notToday`,
       the day you took one off. A pair, and both of them days, because what
       each one answers is a question about one morning and no other.
       The hand mark was a flag once, a yes with no end to it, and the page it
       filled was mostly choices from mornings nobody remembered. A date is the
       whole of the fix: it says today and it means the day it was written on,
       so the claim lapses by itself and nothing has to sweep it. An old `true`
       from that build is not a date and so is dropped here, exactly as a
       malformed anything else is — it had already stopped being read, and
       leaving it to sit in the file would be keeping a word the app no longer
       speaks.
       The dismissal needs its own field because the thing it argues with is a
       deadline, and a deadline is not ours to move — a line owed since last
       week has to be dismissable without the date it is late against being
       rewritten. It ends at midnight for the same reason its opposite does:
       everything it argues with speaks again tomorrow — a deadline because it
       is still the day the line is owed by, a reminder because it was asked
       for and asking is not a thing one morning can finish. Which is what
       makes the sun a snooze on a reminded line: see `wake` below. */
    if (isDate(raw.today)) e.today = raw.today;
    else delete e.today;
    if (isDate(raw.notToday)) e.notToday = raw.notToday;
    else delete e.notToday;
    /* `wake` — the day you asked for the line back. A reminder and not a
       deadline, which is the whole reason it is its own field and not a second
       reading of `due`: a deadline is a claim the line makes on a day, so
       missing one puts the line on Late and prints its date in red for ever
       after, while a reminder makes no claim at all. Most of what a notebook
       holds is owed on no day — ring the plumber, look at the insurance in
       March — and before this the only way to have one of them back in front
       of you on a chosen morning was to give it a deadline it never had and
       then be nagged by it.
       So nothing but Today reads this, and `rowMeta` to print the day while it
       is still ahead. A line whose reminder has come is on the day; a line
       whose reminder has gone by is still on the day, because a reminder you
       were away for is a reminder that failed, and this is the one of the
       three a day turning over does not end. The sun does not end it either:
       the dismissal it writes speaks for one day, so taking a reminded line
       off the page is a snooze and the reminder asks again tomorrow. What
       ends it is the work, or clearing this field in the sheet — both of them
       things said about the line rather than about one morning. So the day you
       typed is never rewritten and never thrown away. */
    if (isDate(raw.wake)) e.wake = raw.wake;
    else delete e.wake;
    /* `who` — the person this line is waiting on, and absent means you. It is
       the one thing a task can say about itself that is not about a day: the
       two dates above say when it is wanted and when you want it back, and
       this says whose hands it is in meanwhile. Most of a notebook is your own
       work, so the common line says nothing here and no journal ever written
       needs a word of it added — the same trick `book` and `page` play a level
       up.
       It is a *name*, plain, and never an id pointing at a page about that
       person. A page can be renamed, archived or deleted, and a line holding
       an id would have outlived the thing it pointed at: the field would say
       someone is holding this and the app would have nobody to print. A name
       cannot be orphaned. That is the same reason a group is a name a page
       carries rather than a record, and the pages about people are read here
       only as the chips the sheet offers — a suggestion, never a link.
       Only a task carries one: see the three branches above for why none of
       the other kinds can be in anyone's hands. */
    const held = cleanWho(raw.who);
    if (held) e.who = held;
    else delete e.who;
    delete e.date;
    delete e.time;
  }
  if (typeof raw.notes === "string" && raw.notes.trim()) e.notes = raw.notes.trim();
  else delete e.notes;
  /* The answer to the question a line asks, and only a question has one.
     Absent means it has not been answered, which is the whole of how that
     state is kept: there is no flag to set and nothing that can fall out of
     step with the words, because the answer being there *is* the line being
     answered.
     It is its own field rather than the line's notes. `notes` means the same
     thing on every line in this app — the detail behind it — and a question
     can want both, the answer and something about the answer. Putting the
     answer in `notes` would also light the `≡` on every answered line, which
     is noise when the answer is already printed on the row beneath it. */
  const given = typeof raw.answer === "string" ? raw.answer.trim() : "";
  if (e.type === "question" && given) e.answer = given;
  else delete e.answer;
  /* A question has no notes of its own: what it has to say under its words
     *is* the answer, and a second field below that would only ever have held a
     note about the answer. Any that arrive are carried into the answer rather
     than dropped, an answer already written winning. */
  if (e.type === "question") {
    if (!e.answer && e.notes) e.answer = e.notes;
    delete e.notes;
  }
  /* And a note is the mirror of the question, the same reason read the other
     way round — an observation with it, which is a note about a person and
     keeps what it has to say in the same one place: a note's words *are* what
     you kept, so a box underneath them
     only ever held a note about a note — the same thought, written where the
     row cannot print it. Whatever arrives in either field is folded into the
     words with a blank line between rather than dropped: notes from a build
     written before the box went, the other phone's cached copy included, and
     an answer from one where this line was a question. `given` is read from
     `raw`, because the fold above has already taken `answer` off `e`. */
  if (e.type === "note" || e.type === "observation") {
    const under = [e.notes, given].filter(Boolean).join("\n\n");
    if (under) e.text += "\n\n" + under;
    delete e.notes;
  }
  /* What changed hands, signed: a positive amount adds to the page's balance
     and a negative one takes off it, which is the whole of what the two
     directions are. Only a transaction carries one, and absent means nought —
     a line someone wrote the words of and not the figure counts nothing until
     it has one, the same trick `book` and `page` play a level up, so there is
     nothing here to migrate and no journal to rewrite. */
  const amt = e.type === "transaction" ? money(raw.amount) : 0;
  if (amt) e.amount = amt;
  else delete e.amount;
  if (!(books && books.has(e.book))) delete e.book;
  /* The line this one was written off the back of, and absent on every line
     that was simply written. It is an id — the one place in this file where
     one entry points at another — and it is held by the *new* line rather
     than by the finished one on purpose: deleting a follow-up takes the
     thread with it and hands the finished line its empty field back, where a
     pointer kept the other way round would be left naming a line that had
     gone. A line naming itself, or naming nothing, is simply a line with
     nothing behind it: see `linkThread` for the half of that which can only
     be answered with the whole file in hand. */
  if (typeof raw.from !== "string" || !raw.from || raw.from === e.id) delete e.from;
  if (!Number.isFinite(raw.pos)) delete e.pos;
  /* Only a settled line has a time it was settled. An open one that arrives
     carrying the stamp has been reopened by an older build, which knew the
     state but not the field; dropping it here puts the line back among the
     work, where nothing reads it anyway. */
  if (!Number.isFinite(raw.settled) || e.state === "open") delete e.settled;
  if (e.type === "event") delete e.due;
  /* Fields of three features this app no longer has: the goal a task was a
     step towards, the tag that put a line in a group, and the backlog a task
     could be set aside in — every open task is now simply on its page.
     Dropped on load rather than carried along unread, so an export says what
     the app does. */
  delete e.goal;
  delete e.tag;
  delete e.backlog;
  return e;
}

/* A `page` only means something on a line that lives on one — anything but an
   event — and only when it names a page of that line's own notebook written in
   that same kind of line. Checked once every entry is adopted, because that is
   when the notebook a bare entry falls back to is known.
   A task that names a page of the wrong kind loses the field and lands on the
   default, exactly as a task naming a page that no longer exists always has.
   A note or a question has no such fallback — absence means the default page
   and the default page is work — so it is carried to the first page of its own
   kind in the notebook instead, and becomes a task on the default page when
   the notebook has none, which is also what a free-standing note from the
   dated journal does, since that journal had no pages to arrive on. Either way
   nothing is stranded off-page and nothing is left somewhere it cannot be
   read, which is the whole of what this pass is for. */
function linkPages(entries, pages, first) {
  const home = new Map(pages.map((p) => [p.id, p]));
  /* The default page of each kind in each notebook: where a line of that kind
     goes when the page it named cannot have it. The page that says it is the
     default wins, else the first of its kind — the same rule `defPage` reads
     at the keyboard, spelled out here because this runs on a raw file before
     there is a `db` to ask. withPages has already been through, so there is at
     most one claim per kind to honour.
     An archived page is no refuge: it is the one page you cannot turn to, and
     a line swept onto one would be a line put somewhere it cannot be read,
     which is the single thing this pass exists to prevent. A notebook whose
     pages of a kind are all put away has none, and the fallback below applies. */
  const refuge = new Map();
  pages.forEach((p) => {
    if (p.archived) return;
    const key = p.book + "/" + typeOn(p);
    if (!refuge.has(key) || p.def) refuge.set(key, p.id);
  });
  entries.forEach((e) => {
    if (e.type === "event") {
      delete e.page;
      return;
    }
    const pg = home.get(e.page);
    const book = e.book || first;
    if (pg && pg.book === book && typeOn(pg) === e.type) return;
    if (e.type === "task") {
      delete e.page;
      return;
    }
    const dest = refuge.get(book + "/" + e.type);
    if (dest) e.page = dest;
    else {
      e.type = "task";
      delete e.page;
      delete e.answer;
      /* And the figure with it, and the day it changed hands. A task is not a
         line that counts towards anything, so an amount left on one would be a
         number no page adds up and no sheet can edit, and the day under it a
         date nothing reads — both carried along unread, which is the one thing
         this pass exists to prevent. A task's own day is its deadline, which
         it keeps. */
      delete e.amount;
      delete e.date;
    }
  });
}

/* The other half of `from`: a follow-up whose line has gone. *Clear settled
   lines* takes exactly the finished lines a follow-up comes off, and a delete
   takes any line at all, so this is the one pointer in the file that can be
   left naming nothing. It is dropped here rather than asked about at every
   reader: a follow-up whose parent has been cleared is an ordinary task, which
   is all it ever was, and the sheet simply has nothing to show behind it.
   Nothing else is touched — the line stays where it is, on the page it is on.
   Two lines naming one parent are left alone and only the first is read, which
   is what two phones writing a follow-up each comes to; the one-to-a-line rule
   lives at the door that writes them, not in the file. */
function linkThread(entries) {
  const here = new Set(entries.map((e) => e.id));
  entries.forEach((e) => {
    if (e.from && !here.has(e.from)) delete e.from;
  });
}

function normalise(raw) {
  withBooks(raw);
  withPages(raw);
  const books = new Set(raw.books.map((b) => b.id));
  raw.entries = raw.entries.map((e, i) => adopt(e, i, books)).filter(Boolean);
  linkPages(raw.entries, raw.pages, raw.books[0].id);
  linkThread(raw.entries);
  raw.v = 2;
  if (!["auto", "light", "dark"].includes(raw.theme)) raw.theme = "auto";
  if (!Number.isFinite(raw.text)) raw.text = 1;
  raw.hideLogged = !!raw.hideLogged;
  raw.hideWaiting = !!raw.hideWaiting;
  raw.awake = !!raw.awake;
  /* The timer is a moment and not a setting, so what is kept is the absolute
     end of it: the countdown is worked out from the clock on every tick rather
     than counted down and written, which is what makes it survive a redraw, a
     screen going off and midnight alike. One that has already run out by the
     time the journal loads belongs to an earlier life of the app — the page was
     not open to ring it, and a chime for an interval that ended while the phone
     was in a drawer is a lie about the moment — so it is dropped without a
     word. Absent means no interval running, which is the one thing a journal
     that has never seen this build says.
     A held interval is the one state where there is no end to keep, because a
     clock that is not running has no moment it arrives at: `left` is what is
     owed to it and `end` is gone until it is let go. So the two are exclusive,
     each other's absence is what says which this is, and a held one is never
     dropped on the way in however long it has been sitting — nothing was
     missed while it was held, which is the whole of what holding it means. */
  const tm = raw.timer;
  const held = tm && Number.isFinite(tm.left) && tm.left > 0;
  if (!tm || !Number.isFinite(tm.mins) || tm.mins <= 0 || (!held && !(Number.isFinite(tm.end) && tm.end > Date.now())))
    delete raw.timer;
  else if (held) raw.timer = { mins: tm.mins, left: tm.left };
  if (!VIEWS.includes(raw.view)) raw.view = "today";
  return raw;
}

/* ── the vault ─────────────────────────────────────────────────────── */

/* The whole journal is one JSON blob, so it is sealed as one: AES-GCM under a
   random 256-bit key made the first time the app runs. That key is never
   stored bare — it is wrapped by a second key derived (PBKDF2) from the
   passphrase, and only the wrapped form touches localStorage. Without the
   passphrase the stored value is noise; there is no recovery, by design.
   `localStorage` then holds an *envelope* (`enc: 1`) where it used to hold the
   journal, and nothing else about the data model changes: `db` in memory is
   still the plain object, `save()` still takes no arguments, and every
   reader downstream is untouched. WebCrypto exists only in a secure context,
   so over the plain-http LAN URL the vault is simply absent and the journal
   stays as it was — the same rule the wake lock follows. */
const VAULT_ITER = 600000;
const vault = {
  can: !!(globalThis.crypto && crypto.subtle),
  key: null, // the unwrapped data key, non-extractable, held for the session
  salt: null,
  wrapped: null, // base64 of the data key sealed under the passphrase key
  wiv: null,
  ready: false, // false until the page is allowed to draw the journal
};
/* `btoa` wants a binary string, and the obvious way to build one —
   `String.fromCharCode(...bytes)` — hands over every byte as its own argument.
   The sealed journal is one argument per byte, so past about a hundred
   thousand of them the call overflows the stack and throws. That is not a
   hypothetical size: it is a journal of a thousand-odd lines, which is a year
   of two people using this, and a phone gives out sooner than a desktop
   because it has less stack to spend. A chunk at a time instead — the call
   never sees more than 8192 arguments however long the journal gets, and the
   string is built by the one thing that does grow without bound for free. */
const B64_CHUNK = 0x2000;
const b64 = (u) => {
  const a = new Uint8Array(u);
  let s = "";
  for (let i = 0; i < a.length; i += B64_CHUNK) s += String.fromCharCode(...a.subarray(i, i + B64_CHUNK));
  return btoa(s);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const utf8 = new TextEncoder();
function readEnvelope() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY));
    return o && o.enc === 1 && o.ct ? o : null;
  } catch {
    return null;
  }
}
async function passKey(pass, salt) {
  const base = await crypto.subtle.importKey("raw", utf8.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: VAULT_ITER, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );
}
/* The wrapped key and its iv default to this device's, which is what the gate
   asks about. An imported file brings its own: it is another device's
   envelope, and unwrapping it must not read ours. */
const unwrapData = (wrap, extractable = false, wk = vault.wrapped, wiv = vault.wiv) =>
  crypto.subtle.unwrapKey("raw", unb64(wk), wrap, { name: "AES-GCM", iv: wiv }, "AES-GCM", extractable, [
    "encrypt",
    "decrypt",
  ]);
/* The passphrase is asked once a session, and a session is an hour since you
   last had the journal in front of you. Once it has opened, the data key (not
   the passphrase) is kept with a deadline on it: inside the hour a reload, a
   return from the background and a fresh launch all open straight in; past it
   the key is dropped and the passphrase is asked again.
   The hour is wall clock and not the tab's life, which is what makes it an
   hour at all — sessionStorage, where this used to live, is emptied the moment
   an installed app is closed, so the session ended whenever iOS decided to
   reap the app and the passphrase was asked again a minute later. So the key
   sits in localStorage instead, beside the envelope it opens, and the deadline
   does the work the browser used to do.
   That is the cost, and it is worth saying plainly: for up to an hour the key
   to the journal is on disk in the clear next to the ciphertext, so a copy of
   this device's storage taken inside that hour reads the journal without the
   passphrase. Outside it, the stored key is gone and the envelope is noise
   again. The hour is the whole of the trade — long enough that putting the
   phone down does not cost you a passphrase, short enough that a phone left
   in a drawer is sealed by the afternoon.
   It slides rather than counting from the unlock: `touchKey` restamps it
   whenever the app is opened or put down, because what the deadline is about
   is how long bujo has been out of your hands, not how long since you typed
   the words. */
const SESSION_KEY = "bujo.sk";
const SESSION_MS = 60 * 60 * 1000;
function stampKey(raw) {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify({ k: raw, until: Date.now() + SESSION_MS }));
  } catch {}
}
function forgetKey() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {}
  /* An older build kept the key here, bare and with no deadline. Clearing it
     alongside is what stops it outliving the session it belonged to. */
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {}
}
/* The stored key, or null if the hour has run out — reading it is also what
   enforces the deadline, so a key nobody comes back for is cleared by the
   next launch rather than lingering. The bare string is the older build's
   way of writing it: it is honoured once, so updating in place does not lock
   the session you were already in, and the stamp written below carries it
   into the new shape. */
function takeKey() {
  let raw = null;
  try {
    const o = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (o && typeof o.k === "string" && Number.isFinite(o.until) && Date.now() < o.until) raw = o.k;
  } catch {}
  if (!raw) {
    try {
      raw = sessionStorage.getItem(SESSION_KEY);
      /* Taken as it is read, so the hour cannot be dodged: left where it is,
         a bare key would still be sitting there when the stamp beside it ran
         out, and a tab open since before the update would never lock. */
      sessionStorage.removeItem(SESSION_KEY);
    } catch {}
  }
  if (!raw) forgetKey();
  return raw;
}
// push the deadline out an hour from now, while the journal is open
function touchKey() {
  const raw = takeKey();
  if (raw) stampKey(raw);
}
async function rememberKey(key) {
  try {
    stampKey(b64(await crypto.subtle.exportKey("raw", key)));
  } catch {}
}
async function recallKey(env) {
  try {
    const raw = takeKey();
    if (!raw) return null;
    const key = await crypto.subtle.importKey("raw", unb64(raw), "AES-GCM", false, ["encrypt", "decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, key, unb64(env.ct));
    vault.salt = unb64(env.salt);
    vault.wiv = unb64(env.wiv);
    vault.wrapped = env.wk;
    vault.key = key;
    stampKey(raw); // opening it is the clock's starting point, as putting it down is
    return JSON.parse(new TextDecoder().decode(plain));
  } catch {
    forgetKey();
    return null;
  }
}
// first run: make the data key and seal it under the passphrase
async function vaultCreate(pass) {
  const key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt", "decrypt"]);
  vault.salt = crypto.getRandomValues(new Uint8Array(16));
  vault.wiv = crypto.getRandomValues(new Uint8Array(12));
  const wrap = await passKey(pass, vault.salt);
  vault.wrapped = b64(await crypto.subtle.wrapKey("raw", key, wrap, { name: "AES-GCM", iv: vault.wiv }));
  // hold it again non-extractable, so script can use the key but never read it
  const open = await unwrapData(wrap, true);
  await rememberKey(open);
  vault.key = await crypto.subtle.importKey("raw", await crypto.subtle.exportKey("raw", open), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
// returns the journal object, or throws on a wrong passphrase
async function vaultOpen(env, pass) {
  vault.salt = unb64(env.salt);
  vault.wiv = unb64(env.wiv);
  vault.wrapped = env.wk;
  const open = await unwrapData(await passKey(pass, vault.salt), true);
  const key = await crypto.subtle.importKey("raw", await crypto.subtle.exportKey("raw", open), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, key, unb64(env.ct));
  await rememberKey(open);
  vault.key = key;
  return JSON.parse(new TextDecoder().decode(plain));
}
/* Opening a *file* is not the same as opening this journal, and the whole
   difference is what is kept afterwards. `vaultOpen` above adopts the
   envelope it reads — salt, wrapped key, session key and all — because that
   envelope *is* this device's, and remembering the key is what lets a reload
   walk straight back in. An imported file is some other device's envelope
   under some other passphrase, so this one derives, decrypts and keeps
   nothing: the phone goes on being locked by its own passphrase and the next
   `seal()` writes the imported lines under that. Adopting the file instead
   would silently re-key the device to whatever the file was sealed with,
   which is a passphrase change nobody asked for and nobody was told about. */
async function readSealed(env, pass) {
  const key = await unwrapData(await passKey(pass, unb64(env.salt)), false, env.wk, unb64(env.wiv));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, key, unb64(env.ct));
  return JSON.parse(new TextDecoder().decode(plain));
}
/* Writes are queued and the newest wins: `save()` is called synchronously from
   `mutate`, sealing is not, so a burst of edits seals once, the last state. */
let sealing = false;
let sealAgain = false;
async function seal() {
  if (sealing) return void (sealAgain = true);
  sealing = true;
  try {
    do {
      sealAgain = false;
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, vault.key, utf8.encode(JSON.stringify(db)));
      localStorage.setItem(
        KEY,
        JSON.stringify({ enc: 1, salt: b64(vault.salt), wiv: b64(vault.wiv), wk: vault.wrapped, iv: b64(iv), ct: b64(ct) }),
      );
    } while (sealAgain);
  } catch (err) {
    /* The one failure in this app that costs you something trying again will
       not get back: `save()` does not await this, so a throw here is an
       unhandled rejection and the journal simply stops being written while it
       goes on looking saved — the loss only shows up on the next reload, by
       which time the lines are gone. So it says so, and says what to do:
       Export writes the journal that is still in memory, which is the whole
       of it, and importing that file back puts everything right.
       It stays thrown as well as announced, so nothing downstream mistakes a
       failed seal for a finished one. */
    toast("Couldn't save — export now, before reloading", false, 9000);
    throw err;
  } finally {
    sealing = false;
  }
}

/* A sealed journal cannot be read here, so `db` starts as a blank one that is
   never drawn or saved; the gate swaps the real one in before `start`. */
let db = readEnvelope() ? fresh() : load();
const save = () => {
  if (!vault.can) return localStorage.setItem(KEY, JSON.stringify(db));
  if (vault.key) seal();
};

/* ── view state ────────────────────────────────────────────────────── */

const S = {
  doneOpen: true, // starts open, as Done always was; folding it is per session
  todayDoneOpen: true, // Today keeps its own fold: it is a different day's worth
  struckOpen: true, // and a page of questions its own, over what it struck out
  /* The Index's archive, and the one fold in the app that starts closed. The
     rule the others follow — never persist a fold, because a fold you did not
     set this session is a trap — is about hiding something by accident. This
     hides nothing by accident: every page under it is one you deliberately put
     away, from its own sheet, and the heading prints how many there are. */
  archivedOpen: false,
  /* Which kind of page the Index is about: the pages it lists, and the kind
     the field at its foot will make. One control for both, because they are
     the same statement — you are working with the pages of work, or with the
     q&a pages — and a list that showed one kind while the field made the other
     would have been two controls disagreeing in the space of a thumb.
     It starts on the kind of page you are reading, so the Index opens showing
     the page you came from rather than hiding it behind a filter you did not
     know was there. After that it is yours for the session, like every other
     thing in S. */
  indexKind: curPage().kind || null,
  /* Which reading of the day you are standing in: the five lenses of the one
     page that belongs to no notebook — see LENS. Session-only like every
     other filter in here, and for the sharpest version of that reason: four
     of the five are not the day at all, so a lens left on from last week
     would be a page that says it is today while showing something else.
     Tapping the date puts it back on the day, every time. */
  lens: "today",
  /* Which way the next amount goes, on a page of what is owed: 1 adds to the
     balance, -1 takes off it. It is the one thing the field there cannot read
     off the page, the way the Calendar cannot read which day an event falls
     on, so the composer grows a control for it — and like the Index's kind it
     stays where you put it for the session, because entering what you are
     owed is usually entering several of them. It is never a guess you cannot
     see: the segment shows which way it is set, the row you just wrote shows
     its sign, and the balance above moves as you press. */
  sign: 1,
  foldedGroups: new Set(), // group headings put away this session, by name
  anim: new Set(), // ids whose state changed this tick — animate those only
};

const isCal = () => db.view === "calendar";
const isIndex = () => db.view === "index";
/* Standing on the page that belongs to no notebook. This is what nearly
   every caller means — not "the day" but "there is no page of a notebook
   under me", which is true of all five readings alike: nothing to name beside
   the date, and nothing a line could be written to, which is why the field at
   the foot is not on screen there at all. */
const isLensView = () => db.view === "today";
/* And the day itself, which is the narrower question: one of the five is the
   day you are standing in and the other four are read off something else.
   Named for the page,
   not the day — `isToday(e)` would read like a question about a line, and this
   one is only ever about where you are standing. */
const isTodayPage = () => isLensView() && S.lens === "today";

/* ── selecting what a page shows ───────────────────────────────────── */

const isLive = (e) => e.state === "open";
/* Whether a line is kept off the two pages that list your own work — the
   Journal and the day — by **⋯ → Theirs → Hide**. It is the valve
   `hideLogged` is, one shelf along: that one hides what is finished and this
   one hides what is not yours, and both exist because the one thing a page of
   work cannot be is too long to read to the end.
   Only a *live* line is hidden. A chase that came back is not waiting on
   anybody any more — the state this switch names has ended — and the Done
   fold is a record of what happened rather than a list of what there is to
   do, which is what this valve is about.
   Nothing is lost by hiding one, which is the whole reason it is safe: every
   line this takes off the page is gathered on `who`, one tap away, under the
   name of the person holding it. The readings of a claim are left alone —
   Late, Star and Soon list the lines making a claim rather than the work in
   front of you, and a deadline is a deadline whoever is holding the line.
   `pendingOn` and `openWorkOn` are left alone too, so the Index goes on
   counting every open line and a page full of hidden chases still cannot be
   archived. That is deliberate and it is the one place the number and the
   page are allowed to disagree: the count answers "is there work left here",
   a line somebody else is holding *is* work left, and the archive rule has to
   go on reading straight off the Index. What squares it for the reader is
   `renderJournal`'s empty state, which says how many are hidden rather than
   calling the page empty. */
const hiddenWaiting = (e) => db.hideWaiting && isLive(e) && !!e.who;
/* And what an empty page says when the switch is why it is empty. Both pages
   that hide lines say it in the same words, because it is the same thing that
   happened to them and the reader should not have to notice it twice. */
const heldWords = (n) =>
  `${n === 1 ? "One line is" : n + " lines are"} hidden by ⋯ → Theirs. ` +
  `${n === 1 ? "It is" : "They are"} on who, under the name of whoever is holding ` +
  `${n === 1 ? "it" : "them"}.`;
/* What the Journal shows is whatever the page it is reading is written in:
   the pages of work hold tasks, a page of questions holds questions. It was
   only ever
   "the tasks" because a page could only be the one thing. */
const onJournal = (e) => e.type === typeOn(curPage());

/* Where a line sits when no hand has moved it: when it was settled if it has
   been, else when it was written. The same clock for both, so a bucket of
   live work reads newest first and a bucket of settled work reads most
   recently settled first — each the order the lines in it arrived. A journal
   written before `settled` existed has none, and falls back to `created`
   exactly as it did. */
const stampOf = (e) => (Number.isFinite(e.settled) ? e.settled : e.created);

/* Where a task sits on the page: wherever it was dragged to, else its own
   stamp. One scale for both, so an untouched page is newest first — on an
   endless page the line you just wrote is the one you want under your thumb —
   and a fresh line still lands above anything that was dragged. */
const rankOf = (e) => (Number.isFinite(e.pos) ? e.pos : stampOf(e));

/* Deadlines, soonest day first and the overdue above all of them, with every
   undated task after. A date is the one order on this page you do not set by
   hand: the whole point of writing one is that the line climbs as the day
   comes, so it sorts the way the days arrive. A task with no due date is never
   late, so it waits below the ones that can be. Written out longhand because
   it has to cope with a missing date on either side. */
const byDeadline = (a, b) =>
  (a.due ? 0 : 1) - (b.due ? 0 : 1) ||
  (a.due && b.due ? (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) : 0);

/* The Journal: every task in this notebook, in two buckets — what is in
   progress (every open line on the page) and what is settled (done or struck
   out). Two, because those are the only two things a task can be to you: you
   have not finished with it, or you have. Live work reads by deadline:
   starred lines lead, then due date, then the order you dragged them into.
   Done is the record rather than the work, so neither of those sorts it: a
   star says what to do next and a deadline says when by, and a finished line
   has no next and nothing left to be late for. What orders it is the day it was settled on:
   the record reads back from the most recent day, and within a day from the
   line settled last — the order it actually happened in, unless you have
   dragged one somewhere else. */
function journalBuckets() {
  const all = mine().filter(onJournal).filter(onPage);
  const tasks = all.filter((e) => !hiddenWaiting(e));
  const star = (a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0);
  return {
    progress: tasks
      .filter(isLive)
      .sort((a, b) => star(a, b) || byDeadline(a, b) || rankOf(b) - rankOf(a)),
    done: db.hideLogged
      ? []
      : tasks.filter((e) => !isLive(e)).sort((a, b) => rankOf(b) - rankOf(a)),
    /* How much open work the switch above is keeping off this page, so a page
       that is bare only because of it can say so rather than call itself
       empty. It is counted here because this is where the filtering happens
       and the alternative was the render running the same pass again. */
    held: all.length - tasks.length,
  };
}

/* A page of questions, in two runs and a fold. What leads is what you have
   not answered — the same instinct the Journal has, that the lines still
   wanting something from you come first, and the reason a page like this is
   worth having open rather than filed away. Under them the answered, which is
   what the page is *for* once the asking is done: the reference it settles
   into. The fold at the foot holds what you struck off, as it does on a page
   of work.
   Being answered is the outer order and the star sits inside it, which is the
   one place this page parts with the Journal. There a star lifts a line above
   every unstarred one; here a starred answer jumping the unanswered would put
   something you already know above something you do not. The star still leads
   its own run.
   No deadline enters any of it, which is the whole difference from a page of
   work: nothing here is owed on a day, so inside a run the only order is the
   one you dragged it into. */
/* A page of notes: what is on it, and what you struck off it. Two buckets and
   no run between them, because a note has only the one state worth splitting
   on — a note is not answered or unanswered, it is simply kept. Starred first,
   then the order you dragged it into. */
function notesBuckets() {
  const notes = mine().filter((e) => e.type === "note" && onPage(e));
  const star = (a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0);
  const by = (a, b) => star(a, b) || rankOf(b) - rankOf(a);
  return {
    live: notes.filter(isLive).sort(by),
    struck: db.hideLogged ? [] : notes.filter((e) => !isLive(e)).sort(by),
  };
}

/* A page about one person, in days. The day a line was written is the whole
   of what orders this page: an observation is worth what it is worth *when* it
   was made — "moving teams" means one thing said last week and another said in
   March — so the day is a heading over its lines rather than a stamp repeated
   down the side of them. Newest day first, because a person is read backwards
   from what they are doing now.
   A struck observation leaves the days entirely for the fold at the foot. A
   day you struck everything off is a day you noticed nothing worth keeping,
   and a heading standing over an empty run would say otherwise. */
function profileBuckets() {
  const obs = mine().filter((e) => e.type === "observation" && onPage(e));
  const star = (a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0);
  const by = (a, b) => star(a, b) || rankOf(b) - rankOf(a);
  const days = new Map();
  obs.filter(isLive).forEach((e) => {
    const d = madeDay(e);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(e);
  });
  return {
    days: [...days.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([d, l]) => [d, l.sort(by)]),
    struck: db.hideLogged ? [] : obs.filter((e) => !isLive(e)).sort(by),
  };
}

/* A page of what is owed, as a running sum. Every other page of lines in
   this app is sorted by something you said about them — a star, a deadline,
   the order you dragged them into — and this one cannot be, because a figure
   printed beside a line means "where the page stood once this had happened",
   and that sentence is only true in the order the amounts actually arrived.
   So the one order here is the day each amount changed hands, with `created`
   settling the ones that fall on the same day — the order they were written
   in, which is the only answer left once the days agree. A backdated line
   lands among the days it belongs between rather than at the end of the page
   it was typed onto, and the balances below it say what the page came to on
   their own days. There is no drag on the page at all (see renderLedger), and
   a star is a mark on a line rather than a lift above its neighbours.
   The sum runs oldest first, which is the only way a sum can run, and the
   rows are then handed back newest first like every other list in the app:
   the line you just wrote under your thumb, and the balance you are standing
   on now at the top. That is the shape a bank statement has, and for this
   same reason.
   A struck-out amount leaves the sum entirely, for the fold at the foot.
   That is what striking one out is for here — a figure that should never have
   counted, kept in the record and out of the total — and it is the only way
   to take one off the balance short of deleting the line. */
function ledgerBuckets() {
  const all = mine().filter((e) => e.type === "transaction" && onPage(e));
  const seq = (a, b) => {
    const x = amountDay(a);
    const y = amountDay(b);
    return x === y ? a.created - b.created : x < y ? -1 : 1;
  };
  const live = all.filter(isLive).sort(seq);
  let run = 0;
  const rows = live.map((e) => {
    run += hundredths(e);
    return [e, run / 100];
  });
  rows.reverse();
  return {
    rows,
    total: run / 100,
    struck: db.hideLogged ? [] : all.filter((e) => !isLive(e)).sort((a, b) => seq(b, a)),
  };
}

function questionBuckets() {
  const qs = mine().filter((e) => e.type === "question" && onPage(e));
  const star = (a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0);
  const by = (a, b) => star(a, b) || rankOf(b) - rankOf(a);
  const live = qs.filter(isLive);
  return {
    asked: live.filter((e) => !e.answer).sort(by),
    answered: live.filter((e) => e.answer).sort(by),
    struck: db.hideLogged ? [] : qs.filter((e) => !isLive(e)).sort(by),
  };
}

/* The day a line was written, which is the day an observation is filed under.
   It is read off `created` and nothing else: the day you noticed a thing is
   not a field anyone sets, it is when the line arrived, so there is nothing
   here that can fall out of step with the words and nothing to migrate on a
   journal written before profiles existed. */
/* A declaration and not a const like its neighbours, because `adopt` reads it
   while the file is still being evaluated — the journal is loaded from the top
   level, above where this sits in the reading order. */
function madeDay(e) {
  return iso(new Date(e.created));
}

/* The day an amount changed hands: the one a page of what is owed sums in,
   prints on every row and files a hit under. The line's own `date` where it
   has one, and the day it was written where it has not — an amount entered
   the day it happened says nothing it does not have to, and one entered later
   says which day it was for. Derived in the one place because everything that
   reads this page has to agree about it: an order, a date on a row and a
   balance that is only true in that order. */
const amountDay = (e) => (isDate(e.date) ? e.date : madeDay(e));

/* The day a settled line is filed under. The same stamp that already orders
   the Done bucket, so the heading over a row can never disagree with the place
   the sort gives it — including on a journal written before `settled` existed,
   where both fall back to when the line was written. */
const settledDay = (e) => iso(new Date(stampOf(e)));

/* Done, as the days it happened on, most recent first. A read of the bucket
   and not a fourth filter: the lines arrive already sorted, nothing is
   rewritten, and the day a heading prints is derived from the line under it
   rather than stored anywhere. So there is no day to orphan when the last
   line settled on one is reopened or deleted — the heading simply stops
   having anything to head. */
function doneDays(done) {
  const days = new Map();
  done.forEach((e) => {
    const d = settledDay(e);
    if (!days.has(d)) days.set(d, []);
    days.get(d).push(e);
  });
  return [...days.keys()].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0)).map((d) => [d, days.get(d)]);
}

/* What is on today, shown at the head of the Journal. An event still belongs
   to the Calendar — this is a read of it, not a second home — but the one day
   you need without going looking is the one you are standing in. */
const todayEvents = () => {
  const t = TODAY();
  return mine()
    .filter((e) => e.type === "event" && e.date === t)
    .filter((e) => !db.hideLogged || isLive(e))
    .sort(
      (a, b) =>
        (b.star ? 1 : 0) - (a.star ? 1 : 0) ||
        (isLive(b) ? 1 : 0) - (isLive(a) ? 1 : 0) ||
        b.created - a.created
    );
};

/* ── Today, and the other four readings of it ──────────────────────── */

/* The one page that is not about a place. Every other page narrows the journal
   by where a line lives — which notebook, which page of it, which of the two
   kinds it is. Today narrows it by *when*, and so it reads straight across all
   of them: a day is one day whichever journal a line was written in, and
   having to visit four pages of two notebooks to find out what today holds
   would be a worse notebook, not a tidier one. It is still only a read of
   where lines live: nothing is copied and no line changes notebook or page
   here. What this page does write is yours either way — the mark that puts a
   line on the day, and the order you drag the day into, which is the line's
   one order and not a second one kept for this page.
   Archived notebooks are left out. Archiving is putting a journal away, and a
   page that reached in and lifted lines back out of it would make the one
   thing archiving promises untrue.
   It is one of five such readings now, and the day is only the first of them —
   see LENS, where the other four and the whole of what one is are written
   down. They share everything said above: no place, no notebook, no page, and
   a line written on any of them landing on the default page of work. */

/* A line is on today if it falls on today, you put it there, or you asked for
   it back today. **Three claims**: the day a line is wanted by, come round at
   last; the day you said so by hand; and the day you set it to come back to
   you.
   It was four for a while and then three, and what took the other two away was
   giving them pages of their own. A deadline that has gone is Late and a star
   is Star — both read from every notebook, both a tap from here — and while
   they were also landing here, the day was a page you could not empty: every
   morning it opened holding last month's slipped deadline and everything you
   had ever called important, and a page that is never empty is a page you stop
   reading to the end. The claims did not go anywhere. They are each a reading
   now, and the sun on every row of those readings is how a line crosses from
   one to this one — which is a thing you decide in the morning rather than a
   thing the file decides for you.
   The reminder is the newest of the three and the only one that is not about
   this morning at all: it is a day you named some other morning for a line to
   come back on, and it makes no claim on that day the way a deadline does —
   see `wake` in adopt for why that distinction earns a field of its own.
   What is left is the day itself: what is owed on it, and what you chose for
   it. Neither rolls forward. A deadline is a claim on one day here — the day it
   names — and after that it is Late's business; the hand mark is a *day* and
   not a flag, so a plan for Tuesday is spent by Wednesday whether or not the
   line was. A flag is a yes with no end to it, and what gathers under one is
   every morning's choices at once, which is the page nobody reads.
   The day a line was *written* is deliberately not a third claim. It was one
   for a while, and what it did was put every line of the day on the page
   wherever it had been written — but a notebook is where things are put down,
   and most of what you put down you put down to get to later, so a page that
   gathered all of it was a copy of the journal rather than a plan for the day.
   The reminder is the one exception, and deliberately: it does not lapse at
   midnight, because a reminder you were away for is a reminder that failed,
   and a line asked for on Tuesday is still a line you asked for on Thursday.
   That is the shape the other two are kept away from for good reason, so it
   has the one way off they do not need: the sun spends it outright instead of
   dismissing it for the day. A reminder is answered by being read, so the page
   it fills is still a page you can empty, and a line nobody reads it on comes
   back for as long as that is true.
   Any claim stays while the line is open, or while it was settled today —
   finishing it is what the day came to, so it lands in Done with the rest. The
   page empties by the work, by what you dismiss, and by the day turning over,
   and by nothing else. That is why the sun sits on every open row here and on
   every open row of the other four readings rather than in the sheet alone:
   putting a line on the day and taking it off again are both things done in
   passing, to a line in front of you. */
function onToday(e) {
  const t = TODAY();
  if (e.type === "event") return e.date === t;
  /* Every other kind is read where a day means nothing — a note, a question,
     an observation, an amount — so a star there is the lift it has always been
     and not a claim on this day. Only a task can be owed on one. */
  if (e.type !== "task") return false;
  /* Taken off by hand, today. It beats the deadline because it is the newer
     statement and the more specific one: the date says the line is owed today,
     you say not today, and nothing says it again tomorrow. */
  if (e.notToday === t) return false;
  /* Owed on this day — not a day gone by, which is Late's page now. */
  if (e.due === t) return true;
  /* Or put here by hand today: until the line is settled, and then for the
     rest of the day it was settled on. */
  if (e.today === t) return isLive(e) || settledDay(e) === t;
  /* Or asked for back on a day that has come, and on every morning after it
     until the line is settled or the day is cleared. `<=` and not `===` is the
     whole difference between a reminder and an alarm you slept through: a
     reminder you were away for has not happened yet.
     There is no test against the dismissal here, and that is the feature. The
     sun on a reminded line is a **snooze**: `notToday` is read once, at the
     top of this function, and it names one day — so taking the line off puts
     it off until tomorrow, when the reminder asks again. A reminder is a thing
     you asked for and a day is the shortest honest way to say "not now", which
     is what a thumb on the sun means on a morning that is already full.
     What ends it for good is the work — done, or struck out — or clearing the
     day in the sheet, which is the one place a reminder was ever made and the
     right place to unmake it. Nothing is written to a line to end it, so the
     day you typed stays the day you typed. */
  if (e.wake && e.wake <= t) return isLive(e) || settledDay(e) === t;
  return false;
}

/* The five readings of the page that belongs to no notebook, and the whole of
   what one is: a name, the lines it picks, and how those lines are read. There
   is no record of them anywhere — not in `db.pages`, not in a fourth array,
   nothing on disk at all — the same way a group is nothing but a name a page
   carries. So there is nothing to create before you can turn to one, nothing
   to orphan when a page or a notebook goes, no migration for a journal written
   before they existed, and `db.page` can never come to name one.
   They are not five new ideas either, which is why they cost so little. Four
   of them are one deadline and one star read four ways: the day it is owed on
   (**Today**), the day after it has gone (**Late**), the day before it arrives
   (**Soon**), and the mark with no day in it at all (**Star**). The fifth
   reads the one mark on a line that is about nobody's day — the name of
   whoever is holding it (**Who**).
   The day used to hold the lot. Late and Star were two of `onToday`'s own
   claims until they were given pages of their own, and taking them off the day
   is what the pages are *for*: a page that opens holding last month's slipped
   deadline and everything you ever called important is a page you stop reading
   to the end. Now the day holds the day, and the sun on every row of the other
   four is how a line crosses over — in the morning, by thumb.
   Only the day keeps a Done fold. A day has a record of what it came to, so a
   line settled today is part of what today was; the other four are claims a
   line stops making the moment it is settled, so a settled line simply leaves
   the page rather than piling up at the foot of it.
   And only the day is read in buckets. What splits Today into three is that a
   day holds things of different sorts — what falls on it, what is owed on it,
   what it came to — while a claim holds only the lines making it. Two of the
   four stand their lines under headings all the same, and a heading is not a
   bucket: it is derived from the run of rows beneath it, names what they have
   in common — a day on Soon, a person on Who — and stops printing when the
   last of them leaves. */
const LENS = {
  today: {
    name: "Today",
    pick: onToday,
  },
  /* What you have let slip, the furthest past first: `byDeadline` sorts the
     way the days arrive, so the oldest deadline leads. Tasks only — an event
     is a thing that happens on its day rather than a thing owed by it, so an
     event is never late, it is simply over. */
  late: {
    name: "Late",
    pick: (e) => e.type === "task" && isLive(e) && !!e.due && e.due < TODAY(),
    sort: (a, b) => byDeadline(a, b) || rankOf(b) - rankOf(a),
    empty: "<b>Nothing late</b>Every line with a day on it is still ahead of it.",
  },
  /* The one page that reads the star as itself. Everywhere else it is a lift
     above the lines beside it — first in its bucket, first on Today — and here
     it is the whole of what is on the page. Which is why this is the reading
     that crosses the kinds: a starred note is starred in the same sense a
     starred task is, and sorting them apart would be answering a question
     nobody asked of a page about one mark. Newest first, because within one
     mark there is nothing else left to say.
     An amount is the exception, for the ledger's own reason: a figure is only
     true inside the running sum it was read in, so a row of one on its own
     would be a number saying nothing. */
  star: {
    name: "Star",
    pick: (e) => !!e.star && isLive(e) && e.type !== "transaction",
    sort: (a, b) => rankOf(b) - rankOf(a),
    empty: "<b>Nothing starred</b>Star a line and it is the work until you say otherwise.",
  },
  /* What is coming, under the day it is wanted by. Tasks only again, and this
     time because the Calendar already holds the events: a second calendar that
     crossed notebooks would be two pages answering the one question. */
  soon: {
    name: "Soon",
    pick: (e) => e.type === "task" && isLive(e) && !!e.due && e.due > TODAY(),
    sort: (a, b) => byDeadline(a, b) || rankOf(b) - rankOf(a),
    days: true,
    empty: "<b>Nothing coming</b>Give a line the day it is wanted by and it waits here until then.",
  },
  /* What is in somebody else's hands, under their name. The one reading that
     is not about a day at all — the other four ask when a line is wanted and
     this one asks whose it is — and it is here rather than on the notebook's
     own pages for the reason every reading is: following somebody up is a
     round you make across the whole journal, and the lines you are chasing are
     scattered over every page you wrote them on.
     People and not days, because a chase is made by person: you have them on
     the phone once, and what you want in front of you then is everything of
     theirs, not the one line whose date came up. The deadline still sorts
     inside a name, so each person's own list leads with what is owed soonest.
     Tasks only, like Late and Soon — nothing else in the notebook can be in
     anyone's hands; see `who` in adopt. Live only, for the reason Late and
     Star are: a claim is something a line stops making the moment it is
     settled, and a chase that has come back is not a chase. */
  who: {
    name: "Who",
    pick: (e) => e.type === "task" && isLive(e) && !!e.who,
    sort: (a, b) =>
      a.who.localeCompare(b.who, undefined, { sensitivity: "base" }) ||
      byDeadline(a, b) ||
      rankOf(b) - rankOf(a),
    people: true,
    empty: "<b>Nothing waiting</b>Put a name on a task and it stands here until it is back with you.",
  },
};
/* The order the segment prints them in, which is also the order they slide
   past each other in, and it runs from the work that is most yours today to
   the work that is least: the day you are standing in, then what you have let
   slip, then what you have called the work, then what is in somebody else's
   hands — and last what has not come due yet, which is the only one of the
   five you could close the app on and lose nothing by. */
const LENS_ORDER = ["today", "late", "star", "who", "soon"];
const curLens = () => LENS[S.lens] || LENS.today;

/* Every line the current reading picks: the whole journal bar the notebooks
   you have put away and the pages you have put away inside them. */
function lensEntries() {
  const live = new Set(liveBooks().map((b) => b.id));
  const pick = curLens().pick;
  return db.entries.filter((e) => live.has(bookOf(e)) && !onArchivedPage(e) && pick(e));
}

/* The other four, as one run in the order their own claim gives them. */
const claimRows = () => lensEntries().sort(curLens().sort);

/* Today in three parts: what is on, what is wanted, and what the day came to.
   The live tasks read by deadline exactly as the Journal's do — starred first,
   then the day, then the order you dragged them into. The star no longer puts
   a line on this page, so up here it is only what it is everywhere else: a
   line you called the work, lifted above its neighbours. What the page holds
   is what is owed today and what you chose for today, and the dated lead
   without a heading of their own, the date on each saying all a heading
   would.
   Done drops both the star and the deadline for the same reasons it does
   there, reading back from the most recently settled line. */
function todayBuckets() {
  const here = lensEntries();
  const star = (a, b) => (b.star ? 1 : 0) - (a.star ? 1 : 0);
  const byAge = (a, b) =>
    star(a, b) || (isLive(b) ? 1 : 0) - (isLive(a) ? 1 : 0) || b.created - a.created;
  const task = (f) =>
    here
      .filter((e) => e.type === "task" && !hiddenWaiting(e) && f(e))
      .sort((a, b) => star(a, b) || byDeadline(a, b) || rankOf(b) - rankOf(a));
  const shown = (e) => !db.hideLogged || isLive(e);
  return {
    /* As on the Journal, and for the reason given there: a day that is empty
       only because the switch is on has to say so rather than report a clear
       morning you have not got. */
    held: here.filter(hiddenWaiting).length,
    events: here.filter((e) => e.type === "event").filter(shown).sort(byAge),
    now: task(isLive),
    done: db.hideLogged
      ? []
      : task((e) => !isLive(e)).sort((a, b) => rankOf(b) - rankOf(a)),
  };
}

/* The Calendar: events, newest day first. Descending throughout — the page
   reads back from the furthest date towards the oldest. */
function calendarDays() {
  const evs = mine()
    .filter((e) => e.type === "event")
    .filter((e) => !db.hideLogged || isLive(e));
  const days = new Map();
  evs.forEach((e) => {
    if (!days.has(e.date)) days.set(e.date, []);
    days.get(e.date).push(e);
  });
  return [...days.keys()]
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((d) => [
      d,
      days.get(d).sort(
        (a, b) =>
          (b.star ? 1 : 0) - (a.star ? 1 : 0) ||
          (isLive(b) ? 1 : 0) - (isLive(a) ? 1 : 0) ||
          b.created - a.created
      ),
    ]);
}

const byId = (id) => db.entries.find((e) => e.id === id);

/* ── mutation + undo ───────────────────────────────────────────────── */

let undoStack = null;
let toastTimer = null;
/* What the toast's button does when it is not Undo: { label, fn }. */
let toastAct = null;

/* Everything Undo has to be able to put back. The notebook list is in here as
   well as the entries: deleting a notebook is a labelled mutation, and an Undo
   button that only restored the entries would be lying about what it does. */
const snapshot = () =>
  JSON.stringify({
    entries: db.entries,
    books: db.books,
    book: db.book,
    pages: db.pages,
    page: db.page,
    view: db.view,
  });

function mutate(label, fn) {
  const before = snapshot();
  fn();
  save();
  if (label) {
    undoStack = before;
    toast(label);
  }
  render();
}

function toast(msg, act = null, ms = 4200) {
  const t = $("#toast");
  $("#toastMsg").textContent = msg;
  toastAct = act || null;
  const u = $("#toastUndo");
  /* `act === false` means a bare note: nothing to undo, nothing to press. */
  u.hidden = act === false;
  t.classList.toggle("bare", act === false);
  if (act) u.textContent = act.label;
  else if (act === null) u.textContent = "Undo";
  t.hidden = false;
  t.classList.remove("closing");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, ms);
}
/* A toast that only says a thing happened. Shorter than an undoable one: there
   is no button to reach for, so it only has to be read. */
const note = (msg) => toast(msg, false, 1500);
function hideToast() {
  const t = $("#toast");
  if (t.hidden) return;
  t.classList.add("closing");
  setTimeout(() => {
    t.hidden = true;
    t.classList.remove("closing");
  }, 190);
}
$("#toastUndo").onclick = () => {
  if (toastAct) {
    const fn = toastAct.fn;
    toastAct = null;
    hideToast();
    fn();
    return;
  }
  if (!undoStack) return;
  const was = JSON.parse(undoStack);
  db.entries = was.entries;
  db.books = was.books;
  db.book = was.book;
  db.pages = was.pages;
  db.page = was.page;
  db.view = was.view;
  undoStack = null;
  save();
  hideToast();
  render();
  buzz(8);
};

/* Leaving a line open or coming back to it, in one place: the stamp that puts
   it in the Done stack is written by the same move that settles it, and taken
   off by the move that puts it back among the work. Nothing sweeps for it
   later, and an open line never carries one. */
function setState(e, state) {
  e.state = state;
  if (state === "open") delete e.settled;
  else e.settled = Date.now();
}

/* Flip done. The same gesture both ways, so nothing can get stranded. */
function toggleDone(id) {
  const e = byId(id);
  // only a task and an event have a done to flip
  if (!e || !canFinish(e)) return;
  S.anim.add(id);
  buzz(e.state === "done" ? 6 : 11);
  mutate(null, () => setState(e, e.state === "done" ? "open" : "done"));
}

/* The same line again, beside where it lives: same notebook, same page, same
   words, notes, star and deadline, so the copy is the thing you meant to do
   twice and not a blank you have to fill back in. It starts open whatever the
   original's state — copying a finished task is how you set out to do it
   again. It takes a fresh `created` and no hand-dragged `pos`, so it lands at
   the head of its bucket the way a new line does rather than hiding in the
   original's slot. The spread carries keys this build does not know about,
   for the same reason `adopt()` keeps them. */
function duplicateEntry(id) {
  const e = byId(id);
  if (!e) return;
  const copy = { ...e, id: uid(), state: "open", created: Date.now() };
  delete copy.pos;
  /* And not the thread: a copy is the same line again, not a second answer to
     the finished one it came off. Carrying `from` over would hand one line two
     follow-ups and leave the sheet reading the older of them. */
  delete copy.from;
  delete copy.settled; // it starts open, so it was never settled
  S.anim.add(copy.id);
  buzz(7);
  mutate("Duplicated", () => db.entries.push(copy));
}

/* What came of a line, if anything did: the follow-up written off the back of
   it, and `undefined` on every line that has none. Read by the sheet at both
   ends of the thread, and read rather than stored — the finished line carries
   no field, so there is nothing on it to prune when its follow-up is deleted
   and nothing that can disagree with the file. The first match is the answer:
   two phones can each write one off the same line, and one of them is then an
   ordinary task that says where it came from, which is all a follow-up is. */
const followUpOf = (e) => (e ? db.entries.find((x) => x.from === e.id) : undefined);

/* The next line, written off the back of one that has ended. A follow-up is an
   ordinary task and nothing else: not a kind of line of its own, which would
   have wanted a kind of page to be written on, and nothing a finished line has
   to carry. What it keeps is one field of its own — `from`, the id of the line
   it came off — and that is the one entry-to-entry pointer in the file. It
   earns the exception twice over: without it the field at the head of a
   finished line's sheet opens empty every time, so the only way to know
   whether you had already said what came next was to remember, and the same
   next thing gets written twice; and a line that came out of something is
   half-read on its own, the thing it answers being on another page.
   The pointer is held by the new line, so there is one direction to keep and
   it keeps itself: delete the follow-up and the thread goes with it. What
   `openPurge` can leave behind is a follow-up naming a line it has cleared,
   which `linkThread` drops on the way in — an ordinary task, which is what it
   was all along.
   One to a line, and it is enforced here rather than at the sheet, which only
   hides the field: a second would make the first unreadable from the only
   place that shows it.
   Otherwise it takes the notebook and the page and nothing else — open,
   unstarred, no deadline, no reminder, nobody else holding it, and not on
   Today, because a line reaches the day by being chosen there and never by
   being written anywhere. The page is the parent's own, unless that page has
   been archived, which is the page you cannot turn to: then it is the
   notebook's default page of work, the same refuge `linkPages` gives a line
   with nowhere to be. An event has no page at all, so `pageOf` lands its
   follow-up on that default too — which is where a task written on Today
   goes, for the same reason.
   Labelled, as a duplicate is: from Today, from a search or from the Index the
   new line lands on a page you are not looking at, so it has to say so and
   leave a way back. */
function followUp(id, text) {
  const e = byId(id);
  const words = String(text || "").trim();
  if (!e || !words || followUpOf(e)) return;
  const book = bookOf(e);
  const next = {
    id: uid(),
    type: "task",
    text: words,
    state: "open",
    star: false,
    created: Date.now(),
    from: e.id,
  };
  if (book !== db.books[0].id) next.book = book;
  putPage(next, onArchivedPage(e) ? defPage(book).id : pageOf(e));
  S.anim.add(next.id);
  buzz(7);
  mutate("Followed up", () => db.entries.push(next));
}

/* A line written while you are standing on the day. The composer writes
   nothing on the five readings — there is no page under them to say where a
   line goes — but the day answers that itself, in two halves. Where it lives
   is the notebook's default page of work: that landing is what the default is
   for, and not the page the Journal happens to be left on, which is an
   accident of where you were and no answer to where this line belongs. What
   puts it in front of you is the hand mark, dated — the same mark the sun
   writes, because standing on the page and writing a line says exactly what
   choosing a line already there says, and it is spent by tomorrow morning with
   every other plan for today. Not a star: that is a claim with no day in it,
   and it would hold every morning after this one.
   Between them the line lands on the page you wrote it on, under the thumb
   that wrote it — which is the whole reason this can be written here at all.
   The composer that used to stand on Today had to send a line to a page you
   were not looking at and then announce it, and a line you have to read a
   receipt for is worse than no line. Nothing is announced here and the
   mutation is silent for the same reason: there is nothing to say about a line
   you can see, and what takes one back is the swipe that takes back any line
   you have just written.
   It takes nothing else — open, unstarred, no deadline, no reminder, nobody
   else holding it — because each of those is a thing you say about a line
   once it exists. */
function addDayTask(text) {
  const words = String(text || "").trim();
  if (!words) return;
  const e = {
    id: uid(),
    type: "task",
    text: words,
    state: "open",
    star: false,
    created: Date.now(),
    today: TODAY(),
  };
  if (db.book !== db.books[0].id) e.book = db.book;
  putPage(e, defPage(db.book).id);
  S.anim.add(e.id);
  buzz(7);
  mutate(null, () => db.entries.push(e));
}

/* Struck out: kept on the page, kept in the record, no longer wanted. */
function toggleDropped(id) {
  const e = byId(id);
  if (!e) return;
  S.anim.add(id);
  buzz(9);
  const back = e.state === "dropped";
  mutate(back ? "Restored" : "Struck out", () => setState(e, back ? "open" : "dropped"));
}

/* On Today and off it. The mark it writes is `today`, the day you said so —
   its own mark again, because putting a line in front of you for one morning
   and calling it the work you mean to be doing next are not the same statement,
   and for as long as they shared the star you could not make the first without
   also making the second. What killed the old mark was that it never ended, not
   that it existed; this one is spent by the morning.
   Putting one on is silent: it is a thing you just did to a line in front of
   you. Taking it off earns a toast, because from Today itself the row goes
   away as you press, and a row that vanishes should leave an Undo behind. */
/* The sun is whether the line is on Today, not whether you put it there — so
   tapping it off takes the line off the page whatever carried it on. Lifting
   the hand mark is enough for a line you put there yourself, and for one
   written on Today, which is the same mark. A line the calendar sent or one
   you starred needs saying out loud, because what put it there is still true
   and would simply put it there again — so the page is asked a second time
   once the mark is off, and `notToday` records the dismissal for the day.
   That one record is the whole of what the sun does to a reminded line, and
   it is why the sun is a **snooze** there: the dismissal names one day, so the
   line goes off this morning and the reminder asks again tomorrow. Nothing is
   deleted and no day is moved — the day you typed is still in the sheet, where
   it was always going to be the thing you edit if you want a different one.
   Ending a reminder for good is the work (done, struck out) or Clear on its
   row in the sheet, and both of those are things you say about the line rather
   than about this morning.
   Putting a line back **on** is the mirror: the mark goes on and the
   dismissal goes off, which is the way back the same day.
   What it does not do is touch the deadline. The day a line is owed by is a
   thing about the line and not about this morning, so a sun that quietly moved
   it would be two marks folded back into one — and the line is not late until
   its day has gone, at which point it is on Late's page whatever this sun
   said. The star is not this gesture's business either, and has not been on
   this page's business at all since Star became a reading of its own. */
function toggleToday(id) {
  const e = byId(id);
  if (!e || e.type !== "task") return;
  const on = onToday(e);
  buzz(on ? 9 : 7);
  mutate(on ? "Taken off Today" : null, () => {
    if (on) {
      delete e.today;
      if (onToday(e)) e.notToday = TODAY();
    } else {
      delete e.notToday;
      e.today = TODAY();
    }
  });
}

/* Drop a dragged line into a new place in its group. The group keeps the rank
   values it already had and hands them out again in the new order — so only
   the lines between the old and new place change, and no amount of dragging
   runs out of room between two neighbours. */
function reorder(ids, from, to) {
  if (from === to) return;
  const group = ids.map(byId).filter(Boolean);
  if (group.length !== ids.length) return;
  const slots = group.map(rankOf);
  const [moved] = group.splice(from, 1);
  group.splice(to, 0, moved);
  buzz(8);
  mutate(null, () =>
    group.forEach((e, i) => {
      if (slots[i] === stampOf(e)) delete e.pos;
      else e.pos = slots[i];
    })
  );
}

function removeEntry(id) {
  mutate("Deleted", () => {
    db.entries = db.entries.filter((e) => e.id !== id);
  });
}

/* ── icons ─────────────────────────────────────────────────────────── */

const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" class="fill"><path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.7 1.2 6.6L12 17.7 6.1 20.8l1.2-6.6L2.5 9.5l6.6-.9z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  /* the deadline's own calendar with a line carried forward across it: the day
     a task comes back to you. Deliberately not a bell. The timer does chime,
     but only because it ends while you are looking at the page; a reminder
     lands on a morning that may be weeks off and that the app may not be open
     on, so a bell here would promise a sound nothing can make then — a worse
     label than no label. The two rows sit one above the other in the sheet and
     are meant to read as a pair, which is why it is the same sheet. */
  wake: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M8 16h7M12.5 13.5l3 2.5-3 2.5"/></svg>',
  /* a head and shoulders: the person a task is waiting on. The plainest glyph
     in the app and deliberately — it stands over a field that holds somebody's
     name, and anything with more in it would have been saying something about
     them. */
  who: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.4"/><path d="M5.6 20.4a6.4 6.4 0 0112.8 0"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 4v12M6 11l6 6 6-6M4 20h16"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M12 20V8M6 13l6-6 6 6M4 4h16"/></svg>',
  text: '<svg viewBox="0 0 24 24"><path d="M4 7V5h9v2M8.5 5v14M6.5 19h4M14 13v-1.5h6V13M16.4 11.5V19M15 19h2.8"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2 12h2M20 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/></svg>',
  strike: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M4 9h9a5.5 5.5 0 010 11H7M4 9l4-4M4 9l4 4"/></svg>',
  notes: '<svg viewBox="0 0 24 24"><path d="M5 6.5h14M5 11.5h14M5 16.5h8"/></svg>',
  books: '<svg viewBox="0 0 24 24"><rect x="3" y="3.5" width="12" height="17" rx="2.5"/><path d="M18 6.5v12a2 2 0 01-2 2H7"/></svg>',
  /* the day you are standing in. A sun of its own rather than the menu's,
     which already means the light theme — two meanings on one glyph in one app
     is one too many. */
  today: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.4M12 19v2.4M4.35 4.35l1.7 1.7M17.95 17.95l1.7 1.7M2.6 12H5M19 12h2.4M4.35 19.65l1.7-1.7M17.95 6.05l1.7-1.7"/></svg>',
  /* a sheet with its corner turned: one page of a notebook */
  page: '<svg viewBox="0 0 24 24"><path d="M5.5 3.5h8L19 9v11.5H5.5z"/><path d="M13 3.5V9h5.5"/></svg>',
  pencil: '<svg viewBox="0 0 24 24"><path d="M4 20h4L20.5 7.5l-4-4L4 16z"/><path d="M14.5 5.5l4 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  /* the composer's own arrow, for a field that is writing a line somewhere
     other than the bar at the foot. The search wears a tick on the same button
     instead, because what is ready there is a word to go and look for and not
     a line to write down. */
  send: '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>',
  move: '<svg viewBox="0 0 24 24"><path d="M3 8.5h13l-3.5-3.5M21 15.5H8l3.5 3.5"/></svg>',
  /* an arrow turning out of a line and carrying on: the next thing, written
     off the back of the one that has ended */
  next: '<svg viewBox="0 0 24 24"><path d="M4 5v7a4 4 0 004 4h12"/><path d="M16 12l4 4-4 4"/></svg>',
  /* two sheets, one laid over the other: the line and its copy */
  copy: '<svg viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 00-2.5-2.5H6A2.5 2.5 0 003.5 6v7A2.5 2.5 0 006 15.5h2.5"/></svg>',
  eye: '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  /* a padlock, shut: the journal as the file carries it */
  lock: '<svg viewBox="0 0 24 24"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 018 0v3"/></svg>',
  /* a lidded box: the notebook is put away, not thrown out */
  archive: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="4.5" rx="1.5"/><path d="M5 8.5v10.5a1.5 1.5 0 001.5 1.5h11a1.5 1.5 0 001.5-1.5V8.5M10 13h4"/></svg>',
  /* a phone throwing light, rays off its corners as well as its sides — two
     bars alone read as a phone buzzing, which is a thing this app also does */
  awake: '<svg viewBox="0 0 24 24"><rect x="7.5" y="3.5" width="9" height="17" rx="2.5"/><path d="M3.1 7.4l1.5 1.5M20.9 7.4l-1.5 1.5M2.4 12.5h2.1M19.5 12.5h2.1M3.1 17.6l1.5-1.5M20.9 17.6l-1.5-1.5"/></svg>',
  /* a coin face on, with the two strokes of a sum across it: the row in a
     sheet that asks for a figure, and nothing else in the app asks for one */
  coin: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M8.5 10h7M8.5 14h7"/></svg>',
  /* a clock face with its hands at a quarter past: the interval you are in
     the middle of, and the one thing in this app that does ring */
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M12 7V12l3.2 2"/></svg>',
  /* A phone with a plus on the glass: this app put on another one. The awake
     icon is a phone as well and throws its rays off the edges — the two are
     told apart by what is *on* the screen, which is what each row is about:
     light on the one, a second copy of the journal on the other. */
  install: '<svg viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M12 8.5v7M8.5 12h7"/></svg>',
  /* A box with an arrow coming up out of it: Safari's share button, which is
     the one press an iPhone hides Add to Home Screen behind and the whole
     reason the install sheet exists. */
  share: '<svg viewBox="0 0 24 24"><path d="M12 14.5V3M8.5 6.5L12 3l3.5 3.5"/><path d="M7.5 9.5H5.5A1.5 1.5 0 004 11v8.5A1.5 1.5 0 005.5 21h13a1.5 1.5 0 001.5-1.5V11a1.5 1.5 0 00-1.5-1.5h-2"/></svg>',
  /* Three dots standing up: Chrome's menu on Android. This app's own ⋯ lies
     down, so the glyph tells the two menus apart the way the phones do. */
  kebab: '<svg viewBox="0 0 24 24" stroke-width="3.2"><path d="M12 5h.01M12 12h.01M12 19h.01"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
};

/* a bullet in a fixed-width gutter, so mixed shapes still line up */
const bwrap = (cls) => {
  const w = el("span", "lb");
  w.append(el("i", cls));
  return w;
};

/* A struck-out entry keeps its own bullet (dimmed) — what it *was* is still
   part of the record. Done is the one state that takes a mark of its own,
   because it is the one that is no longer about the kind of line this is: a
   × says the thing was carried out, where a struck dot still says what the
   line was before you decided against it.
   Every line carries one, the ordinary task included: the dot is what the
   column is for, and the mark that is not a dot only reads as a departure
   from it if the dot is there to depart from. It is also the tap that
   finishes a line, which a column with nothing in it cannot be. */
/* A dot for a task, a ring for an event, a dash for a note, a square for an
   observation, a `?` for a question and a `±` for an amount — one mark to a
   kind, so a line says what it is wherever it turns up. A page of questions
   prints none of them (see row): there every line is a question and the
   column would only repeat itself. */
const bulletClass = (e) =>
  e.state === "done" ? "b b-done" : e.type === "question" ? "b b-ask" : `b b-${e.type}`;
/* The same marks read off a *page* rather than off a line, for the Index —
   where choosing a page is choosing what you are about to write, so which
   kind it is cannot be something you find out by arriving. The pages of work
   carry theirs too rather than only the other four, for the reason every line
   in this app carries a bullet: a mark that is not a dot only reads as a
   departure from the dot if the dot is there to depart from. */
const PAGE_MARK = { notes: "note", qa: "ask", profile: "observation", iou: "transaction" };


/* ── render ────────────────────────────────────────────────────────── */

function render() {
  renderHead();
  renderComposer();
  if (isLensView()) renderLens();
  else if (isCal()) renderCalendar();
  else if (isIndex()) renderIndex();
  else if (isProfilePage(curPage())) renderProfile();
  else if (isIouPage(curPage())) renderLedger();
  else if (isQuestionPage(curPage())) renderQuestions();
  else if (isNotesPage(curPage())) renderNotes();
  else renderJournal();
  S.anim.clear();
}

function renderHead() {
  $("#bookName").textContent = curBook().name;
  [...$("#tabs").children].forEach((b) => {
    const on = b.dataset.view === db.view;
    b.classList.toggle("is-on", on);
    b.setAttribute("aria-selected", String(on));
  });
  /* The current date, on every page — the one thing a paper journal always has
     at the top. The Journal needs it because its lines carry no date of their
     own; the Calendar needs it because its headings name every day the same
     way, so nothing on the page says which one is now.
     The day is clipped to three letters like every other date in the app: the
     header reads "Tue 18 Oct", the same words a due date or a day heading
     reads, so the date up here is recognisably the same kind of thing as the
     dates below it rather than a spelled-out title of its own. */
  const d = new Date();
  $("#stampDow").textContent = DOW[d.getDay()].slice(0, 3);
  $("#stampDmy").textContent = `${d.getDate()} ${MON[d.getMonth()].slice(0, 3)}`;
  /* The date is also the way to Today and to the four other readings of it,
     and standing on any of them it is the only thing that can say you are
     there: no tab belongs to that page and the page mark beside the date is
     hidden on it, so the day takes a tint of its own colour the way a tab takes
     the card. Which of the five you are reading is said by the segment at the
     foot, where you set it. A screen reader is told in words as well, because
     "you are here" is not something you can see your way to. */
  const td = $("#todayBtn");
  td.classList.toggle("is-on", isLensView());
  if (isLensView()) td.setAttribute("aria-current", "page");
  else td.removeAttribute("aria-current");
  /* And which page of the notebook those lines are on — on the Journal only,
     because that is the only page a page narrows. The Calendar reads every
     page of the notebook at once, Today reads every page of every notebook,
     and the Index is the list of them, so naming one on any of the three
     would say something untrue about what is below it. */
  $("#stampPageName").textContent = curPage().name;
  $("#stampPage").hidden = isCal() || isIndex() || isLensView();
  /* And the pen, in the slot that mark leaves empty — on the day itself and on
     none of the other four, where there is nothing a line written now could
     truthfully claim. */
  $("#stampAdd").hidden = !isTodayPage();
  /* And the interval, if one is running. Unlike everything else up here it is
     true of the app rather than of the page, so it is painted on every view
     alike and the tick repaints it between renders. */
  paintTimer();
}

/* A day inside Done, over the lines settled on it. Shaped like a bucket
   heading and not like the Calendar's day — it sits *under* a heading rather
   than closing off the lines before it, and the date is a stamp here, so it
   reads short and stays quieter than the fold it belongs to. */
function dayHeading(d, n) {
  const h = el("li", "sep sep-settled");
  h.append(el("span", null, shortDay(d)), el("span", "sep-n", String(n)));
  return h;
}

/* A bucket heading that folds its lines away. `key` names the S flag.
   The chevron is the state and nothing else — it says which way this heading
   is turned and turns with it — which is why only Done has one. It is the
   one pile you put away; the work itself has no heading at all and cannot be
   folded, so there is nothing for a second mark to say. */
function foldHeading(label, n, key) {
  const h = el("li");
  const b = el("button", "sep-fold" + (S[key] ? " open" : ""), ICON.chev);
  b.append(el("span", null, label), el("span", "sep-n", String(n)));
  b.setAttribute("aria-expanded", String(S[key]));
  b.onclick = () => {
    S[key] = !S[key];
    render();
  };
  h.append(b);
  return h;
}

function renderJournal() {
  const list = $("#list");
  list.textContent = "";

  const today = todayEvents();
  const { progress, done, held } = journalBuckets();

  /* Today's events lead the page, directly under the date stamp that names the
     day they fall on — so they read as that heading's content and need no
     heading of their own. */
  today.forEach((e) => list.append(row(e, { sun: true })));

  /* Every bucket row can be lifted and dragged — but only among the rows the
     sort would leave it beside, because it would be put straight back if it
     crossed a line the sort draws. In the work those lines are the star and
     the due date; undated tasks share the one empty date, so the ordinary
     page still drags end to end. In Done the line is the day: a row drags
     among the ones settled beside it and no further, because carrying it
     across a heading would say it was finished on a day it was not. */
  const put = (e, bucket, sorted = true) => {
    const li = row(e, bucket === "progress" ? { tray: true, sun: true } : { sun: true });
    li.dataset.group =
      bucket + (sorted ? (e.star ? ":star" : "") + (e.due ? ":" + e.due : "") : "");
    liftable(li);
    list.append(li);
  };

  /* The work itself carries no heading and no fold. It is what the page is —
     naming it only told you that the lines under the name were the lines you
     were already looking at, and a fold over it was a way to hide the one
     thing you opened the Journal to see. So it leads, always, every open line
     of the page, in one stack: a task you are not getting to this week is
     still a task you have, and a second bucket for the ones you had admitted
     that about only ever moved the deciding from the line to the pile. The
     one heading below it is the exception to it rather than its equal: what
     you have finished with.
     A hairline stands in for the heading where today's events run into it,
     because without one the day's events and the undated work would read as
     a single stack. Where there are no events the page simply starts with
     the work, and where there is no work the next heading closes them off. */
  if (today.length && progress.length) list.append(el("li", "sep-rule"));
  progress.forEach((e) => put(e, "progress"));

  /* Done reads as the days it happened on: one fold over the whole record, and
     a dated heading inside it for each day, most recent first. The day is the
     one thing a finished line still has to say — it has no next and nothing
     left to be late for — so it is what the record is arranged by, and a
     month's worth of ticks stops being one undifferentiated stack. */
  if (done.length) {
    list.append(foldHeading("Done", done.length, "doneOpen"));
    if (S.doneOpen)
      doneDays(done).forEach(([d, items]) => {
        list.append(dayHeading(d, items.length));
        items.forEach((e) => put(e, "done:" + d, false));
      });
  }

  const empty = $("#empty");
  const bare = !progress.length && !done.length && !today.length;
  empty.hidden = !bare;
  if (bare) {
    /* The page says its own name: with several in a notebook, "empty" on its
       own leaves you wondering which one you are looking at. */
    /* And it does not say "empty" when it is not. A page whose whole open
       list is somebody else's to carry is being hidden, not empty, and
       telling you to write a task on it would be answering a question you did
       not ask with work you do not need. So it says what is there and where
       the switch is.
       The settled lines want no such sentence, which is the difference between
       the two valves: what they hide is finished, so a page holding nothing
       else really has no work left on it. */
    empty.innerHTML = held
      ? `<b>${safeHtml(curPage().name)} is all with other people</b>` + heldWords(held)
      : `<b>${safeHtml(curPage().name)} is empty</b>` +
        "Write a task below. It needs no date — that is what the Calendar is for.";
  }
}

/* A page of questions. Nothing at the head of it: what is on today is work,
   and this is the page you keep things on rather than one you work from — an
   event printed over it would be the day interrupting the one place in the
   notebook that is not about a day at all.
   Neither run carries a heading. Naming them would have told you that the
   lines under "Unanswered" were the ones without answers beside them, which
   the mark at the head of every row and the empty line beneath it already
   say twice over — so a hairline closes the first run off from the second,
   the same stroke the Journal uses where today's events run into the work.
   The one heading is the struck-out fold, where Done sits on a page of work:
   the same shape in the same place, because it is the same thing — what the
   page used to ask, put away but not thrown out. */
/* A page of notes. Nothing at the head of it: what is on today is work, and
   this is a page you keep things on rather than one you work from. One run of
   notes and the struck-out fold beneath, which is the whole shape — a note has
   no second state to divide it, the way a question has being answered. */
function renderNotes() {
  const list = $("#list");
  list.textContent = "";

  const { live, struck } = notesBuckets();

  const put = (e, bucket) => {
    const li = row(e, { tray: true });
    li.dataset.group = bucket + (e.star ? ":star" : "");
    liftable(li);
    list.append(li);
  };

  live.forEach((e) => put(e, "notes"));

  if (struck.length) {
    list.append(foldHeading("Struck out", struck.length, "struckOpen"));
    if (S.struckOpen) struck.forEach((e) => put(e, "struck"));
  }

  const empty = $("#empty");
  const bare = !live.length && !struck.length;
  empty.hidden = !bare;
  if (bare) {
    empty.innerHTML =
      `<b>${safeHtml(curPage().name)} is empty</b>` +
      "Write a note below. Nothing here is owed on a day — it is what you want to keep.";
  }
}

/* A page about one person: what you have noticed, under the day you noticed
   it. The headings are the Calendar's, and they read `dd MMM` for the reason
   every date in this app does — a day named in full means the same thing
   whenever the page is read back, and this page will be read back years
   later, which is the whole of what it is for.
   Nothing at the head of it and nothing owed on a day: what is on today is
   work, and nothing you noticed about a person is a job you are late with. */
function renderProfile() {
  const list = $("#list");
  list.textContent = "";

  const { days, struck } = profileBuckets();
  const today = TODAY();

  const put = (e, bucket) => {
    const li = row(e, { tray: true });
    li.dataset.group = bucket + (e.star ? ":star" : "");
    liftable(li);
    list.append(li);
  };

  days.forEach(([d, seen]) => {
    const h = el("li", "sep sep-day" + (d === today ? " is-today" : ""));
    h.append(el("span", null, dayLabel(d)));
    list.append(h);
    /* A drag stays inside the day it was written on, the way every other run
       in this app holds one: the day is not the view's to move, and a line
       dropped under another heading would be claiming you noticed it then. */
    seen.forEach((e) => put(e, "day:" + d));
  });

  if (struck.length) {
    list.append(foldHeading("Struck out", struck.length, "struckOpen"));
    if (S.struckOpen) struck.forEach((e) => put(e, "struck"));
  }

  const empty = $("#empty");
  const bare = !days.length && !struck.length;
  empty.hidden = !bare;
  if (bare) {
    empty.innerHTML =
      `<b>Nothing about ${safeHtml(curPage().name)} yet</b>` +
      "Write what you noticed below. It is filed under the day you write it.";
  }
}

/* A page of what is owed: the balance standing over it, then every amount
   with where the page stood once it had happened, newest first.
   Nothing lifts here, and this is the one page of lines where nothing does.
   Everywhere else a line can be dragged into the order you want it read in;
   here the order is the order it happened, because the figure beside each row
   is the sum of the rows below it and dragging one up would make every
   balance under it a lie. There is no second order to offer, so there is no
   gesture for one — the swipe tray and the sheet are untouched, which is
   where everything you can do to one of these lines already lived.
   Nothing at the head of it in the way of today's events, either: nothing on
   this page is owed on a day. */
function renderLedger() {
  const list = $("#list");
  list.textContent = "";

  const { rows, total, struck } = ledgerBuckets();

  if (rows.length) list.append(balanceHeading(total));
  rows.forEach(([e, bal]) => list.append(row(e, { tray: true, bal })));

  if (struck.length) {
    list.append(foldHeading("Struck out", struck.length, "struckOpen"));
    /* No balance beside a struck line — it counts towards nothing, which is
       the whole of what striking it did. Its own amount still prints: what
       the line says is what it was for and how much, and a figure you have
       taken out of the sum is still the figure you took out. */
    if (S.struckOpen) struck.forEach((e) => list.append(row(e, { tray: true })));
  }

  const empty = $("#empty");
  const bare = !rows.length && !struck.length;
  empty.hidden = !bare;
  if (bare) {
    empty.innerHTML =
      `<b>Nothing owed on ${safeHtml(curPage().name)}</b>` +
      "Write what it was for below, with the amount — plus adds to the balance, minus takes off it.";
  }
}

/* The balance, standing over the page it is the whole point of: what every
   line below comes to. Shaped like any other heading and it does not fold,
   because what it heads is the page itself — there is nothing under it to put
   away, and a number you had to open a fold to read would be the one number
   this page exists for, hidden.
   The top row's own figure says the same thing, and says it twice on purpose.
   The heading is where you look to find out where you stand; the column below
   is where you follow how you got there. */
function balanceHeading(total) {
  const h = el("li", "sep sep-bal");
  h.append(el("span", null, "Balance"), el("span", "sep-amt" + signClass(total), signed(total)));
  return h;
}

function renderQuestions() {
  const list = $("#list");
  list.textContent = "";

  const { asked, answered, struck } = questionBuckets();

  /* A question lifts and drags like any other line, among the rows the sort
     would leave it beside — here whether it is answered and whether it is
     starred, since nothing on this page carries a date for the sort to draw a
     line at. Dragging an answer up among the unanswered would be saying you
     do not know a thing you wrote down the answer to. The question and its
     answer are one line and one rank, so there is nothing a drag could pull
     apart. */
  const put = (e, bucket) => {
    const li = row(e, { tray: true });
    li.dataset.group = bucket + (e.star ? ":star" : "");
    liftable(li);
    list.append(li);
  };

  asked.forEach((e) => put(e, "asked"));
  if (asked.length && answered.length) list.append(el("li", "sep-rule"));
  answered.forEach((e) => put(e, "answered"));

  if (struck.length) {
    list.append(foldHeading("Struck out", struck.length, "struckOpen"));
    if (S.struckOpen) struck.forEach((e) => put(e, "struck"));
  }

  const empty = $("#empty");
  const bare = !asked.length && !answered.length && !struck.length;
  empty.hidden = !bare;
  if (bare) {
    /* The page says its own name here for the same reason the Journal's does:
       with several in a notebook, "empty" alone leaves you wondering which
       one you are looking at. */
    empty.innerHTML =
      `<b>${safeHtml(curPage().name)} is empty</b>` +
      "Write a question below. The answer goes on the same line when you have it.";
  }
}

/* Today: the events that fall on it at the head, under the date stamp that
   names the day — the same arrangement the Journal uses, and for the same
   reason: they read as that heading's content and need no heading of their
   own. Then what is wanted, then what the day came to.
   A task lifts and drags here as it does on the Journal, and for the same
   reason: the deadline is still not yours to set, but among the lines a
   deadline does not separate — the ones you starred, the ones owed on
   the same day — the order is the plan for the day, and this is the page you
   make that plan on. What it writes is the line's own `pos`, the one order a
   line has anywhere, so an afternoon spent arranging the day is not undone by
   turning to the page the line lives on. Events are left out: they drag on no
   page, because a day's events are ordered by the day. */
/* Which of the five you are reading. The day has three buckets and a fold of
   its own and the other four are a single run each — two of them under
   headings — so this is the one fork in the app that is about a reading rather
   than a place. */
function renderLens() {
  if (isTodayPage()) return renderToday();

  const list = $("#list");
  list.textContent = "";
  const lens = curLens();
  const rows = claimRows();

  /* Every row says where it lives, as the day's do and for the same reason:
     these read across every notebook, so a line without its address here
     would be anonymous.
     The sun is on every task. It is the point of standing here — Late and Soon
     are where you look to decide what today is going to be, so the way a line
     gets onto the day has to be under the thumb that found it. It is lit by
     `onToday` and not by the page, so a late line already pulled in reads as
     pulled in. A line that is not a task has none, because only a task can be
     owed on a day — which on Star is most of the page.
     Nothing drags here. On the day the order is partly yours, because the sun
     put the line there and where it sits is where you dragged it; a claim
     orders itself, by the deadline on two of these and on Star by nothing
     the page could move without saying something untrue about one of the five
     pages its lines came from. */
  const put = (e) =>
    list.append(
      row(e, {
        where: true,
        tray: true,
        sun: e.type === "task",
        day: !lens.days,
        who: !lens.people,
      })
    );

  /* Headings standing over a run of rows, every one of them derived from the
     lines beneath it and none of them stored: a heading stops printing the
     moment the last line under it is finished, dated again, handed back or
     struck out — the same way a group over the Index is nothing but a name its
     pages carry. Soon stands its lines under the day they are wanted by, the
     way the Calendar stands its events under the day they fall on. Who
     stands them under the person holding them, matched without case so one
     person spelled two ways is one heading, and titled with the spelling the
     first of their lines carries. */
  const runs = (keyOf, cls, labelOf) => {
    let key = null;
    rows.forEach((e) => {
      const k = keyOf(e);
      if (k !== key) {
        key = k;
        const h = el("li", "sep " + cls);
        h.append(el("span", null, labelOf(e)));
        list.append(h);
      }
      put(e);
    });
  };

  if (lens.days) runs((e) => e.due, "sep-day", (e) => dayLabel(e.due));
  else if (lens.people) runs((e) => e.who.toLowerCase(), "sep-who", (e) => safeHtml(e.who));
  else rows.forEach(put);

  const empty = $("#empty");
  empty.hidden = rows.length > 0;
  if (!rows.length) empty.innerHTML = lens.empty;
}

function renderToday() {
  const list = $("#list");
  list.textContent = "";

  const { events, now, done, held } = todayBuckets();

  /* Every row says where it lives: this is the one page that reads across
     notebooks, so a line without its address here would be anonymous. A row
     given a `group` can be lifted and dragged within it — the group is the
     run of rows the sort would leave it beside, so nothing can be dropped
     across a line the sort draws and be put straight back. */
  const put = (e, opts = {}) => {
    const { group, ...rest } = opts;
    const li = row(e, { where: true, ...rest });
    if (group) {
      li.dataset.group = group;
      liftable(li);
    }
    list.append(li);
  };

  events.forEach((e) => put(e, { sun: true }));

  /* The wanted lines carry the same swipe-open tray as the Journal's live
     work, since this is the other list you work from, and the same sun — lit
     on every row here, because every row here is on today. It is the way off
     the page rather than a thing it tells you: a line showing a date under its
     words is owed on this day, and a line showing none is one you put here by
     thumb, off whichever reading or page you found it on. Taking it off is a
     dismissal for this day and nothing more — the date it is owed by is left
     exactly as it was, and if the day goes by, the line is on Late tomorrow
     whatever this sun said.
     The runs a drag stays inside are the star and the due date, the same two
     the Journal's work draws — so the undated lines, which is most of what you
     chose by thumb, drag end to end.
     They carry no heading, for the Journal's reason: naming the stack "Today"
     on the page you reached by tapping the date only told you that the lines
     under the name were the lines you were already looking at, and the count
     beside it was the size of a day you can see.
     And nothing stands between them and the events above, either. A hairline
     did, on the grounds that the day's fixed points are a different sort of
     thing from the work — but on this page they are not: both are what today
     holds, which is the one question the page answers, and a rule across it
     said there were two answers. On the Journal the rule stays, because there
     the events are a *read* of the Calendar standing over a page of work that
     is somewhere else; here they are at home. What tells the two apart is the
     bullet, which is what the bullet is for: an event rings its dot, so a
     fixed point of the day is one glance down the column rather than a run
     fenced off at the top of it. The events still lead — a thing happening at
     a set hour is not something you reorder around, and nothing in a journal
     that keeps no times could say where among the work it falls. */
  now.forEach((e) =>
    put(e, {
      tray: true,
      sun: true,
      group: "now" + (e.star ? ":star" : "") + (e.due ? ":" + e.due : ""),
    })
  );
  /* Done drags within the day it was settled on, as the Journal's does, even
     though there is no heading here to show the day: `pos` and the settled
     stamp share one scale, and a rank carried over from another day would sort
     a line outside the day heading it prints under back on the Journal. Nearly
     always it is one day anyway — the day you are standing in — and then the
     whole stack drags end to end. */
  if (done.length) {
    list.append(foldHeading("Done", done.length, "todayDoneOpen"));
    if (S.todayDoneOpen)
      done.forEach((e) => put(e, { sun: true, group: "tdone:" + settledDay(e) }));
  }

  const empty = $("#empty");
  const bare = !events.length && !now.length && !done.length;
  empty.hidden = !bare;
  if (bare) {
    empty.innerHTML = held
      ? "<b>Today is all with other people</b>" + heldWords(held)
      : "<b>Nothing on today</b>" +
        "Tap the sun on a line to put it here for the day, or give it the day " +
        "it is wanted by. Late, Star and Soon are below.";
  }
}

function renderCalendar() {
  const list = $("#list");
  list.textContent = "";

  const days = calendarDays();
  const today = TODAY();
  days.forEach(([d, evs]) => {
    const h = el("li", "sep sep-day" + (d === today ? " is-today" : ""));
    h.append(el("span", null, dayLabel(d)));
    list.append(h);
    evs.forEach((e) => list.append(row(e)));
  });

  const empty = $("#empty");
  empty.hidden = days.length > 0;
  if (!days.length) {
    empty.innerHTML =
      "<b>Nothing on the calendar</b>Pick a day below and write what happens on it.";
  }
}

/* ── the Index ──────────────────────────────────────────────────────── */

/* The notebook's own contents page: every page of it, in order, with how many
   lines each holds. The one page in the app that holds no lines of its own —
   it is a way of turning to the others, the same move the notebook button
   makes one level up. Tapping a page opens it on the Journal; the pencil
   beside it is where its name and its delete live; and the composer at the
   foot names a new one, because on every page what you write there is the
   kind of thing that page is made of. */
function renderIndex() {
  const list = $("#list");
  list.textContent = "";

  /* One kind at a time, the one the segment at the foot is set to. The two
     kinds are read by different renders and written in different lines, and
     they are the only thing in this notebook that a page cannot be halfway
     between — so a list holding both was a list you had to read twice, once
     for the dots and once for the question marks. This narrows the *reading*
     of db.pages and nothing else: the array keeps its order, every page keeps
     its place and its default mark, and no line moves. A page you cannot see
     is one segment-tap away, which is the whole of what the filter costs.
     Grouping regroups the reading the same way, one level in. */
  const ofKind = (pg) => (pg.kind || null) === S.indexKind;
  const put = (pg) => list.append(pageLink(pg));

  /* The ungrouped first: on the pages of work the default is among them, and
     the Index should open on the page a line lands on when it is told
     nothing. */
  const here = livePages(db.book).filter(ofKind);
  inGroup(db.book, null).filter(ofKind).forEach(put);
  /* The groups of this kind only. A heading whose every page is the other kind
     is a heading over nothing, so it does not print — but the group itself is
     untouched and comes back with its pages when the segment does. */
  [...new Set(here.map((pg) => pg.group).filter(Boolean))].forEach((g) => {
    const open = !S.foldedGroups.has(g);
    list.append(groupHeading(g, open));
    if (open) inGroup(db.book, g).filter(ofKind).forEach(put);
  });

  /* And the pages put away, under a fold at the foot — below the groups,
     because they are below everything: a page in the archive is in no group
     and is not one of the pages you are working with. It answers the segment
     too, for the reason the rest of the list does. The heading carries the
     count the way every other fold does, so an archive you have closed still
     says how much is in it. */
  const away = pagesIn(db.book).filter((pg) => pg.archived && ofKind(pg));
  if (away.length) {
    list.append(foldHeading("Archived", away.length, "archivedOpen"));
    if (S.archivedOpen) away.forEach(put);
  }

  /* The Index is never empty of pages — a notebook always has at least one —
     but it can be empty of *this* kind, and then it has to say so rather than
     leaving a blank page under a segment nobody has noticed moving. Only the
     three named kinds can reach this: the pages of work always have the
     default. */
  if (!here.length && !away.length) {
    const what = {
      qa: "q&a pages",
      profile: "pages about anyone",
      notes: "notes pages",
      iou: "iou pages",
    }[S.indexKind];
    list.append(el("li", "index-note", `No ${what} in ${curBook().name} yet. Name one below.`));
  }

  /* Printed under the list rather than as an empty state, because the Index
     always has its composer and its note to show. */
  list.append(
    el(
      "li",
      "index-note",
      "Pages split the Journal and nothing else — the Calendar reads every page of the notebook at once."
    )
  );
  $("#empty").hidden = true;
}

/* A group's heading, over the pages that carry its name. It folds like the
   Journal's buckets do and it is keyed by name rather than by a flag of its
   own — there is no fixed set of groups to keep flags for, and the fold is
   session-only like every other, because a group you did not put away this
   session should not come back closed. The pencil beside it is the same shape
   as a page's, and for the same reason: a name you can read is a name you
   should be able to change without learning a gesture first.
   It carries no count. The number on a page's row is work waiting to be done,
   which is a reason to turn to it; how many pages a heading has is just the
   length of the list already under it, and counting that twice would make the
   one number that means something harder to read. */
function groupHeading(name, open) {
  const h = el("li", "grouphead");
  const b = el("button", "sep-fold" + (open ? " open" : ""), ICON.chev);
  b.append(el("span", null, name));
  b.setAttribute("aria-expanded", String(open));
  b.onclick = () => {
    if (open) S.foldedGroups.add(name);
    else S.foldedGroups.delete(name);
    render();
  };
  const edit = el("button", "pagelink-edit", ICON.pencil);
  edit.setAttribute("aria-label", "Edit " + name);
  edit.onclick = () => openGroup(name);
  h.append(b, edit);
  return h;
}

/* One page of the notebook, as a row the width of the list: its name and a
   pencil. Shaped like the notebook rows in the sheets, because it is the same
   move one level down — turn to one of a short list, or rename it in place.
   What the row says beside the name is what is still open on the page,
   because choosing a page is choosing where there is work left: how many
   lines it holds in total is not that, and which one is the default is
   something you want while you are on a page rather than while you are
   picking one, both of which are said on the page's own sheet. A page with nothing open prints no number at all; an
   empty end of the row says it better than a nought. */
function pageLink(pg) {
  /* An archived page prints no number. It has no work left open on it by the
     rule that let it go, and on a page of questions a count there would read as
     something waiting — which is the one thing an archived page never has. */
  /* A page of what is owed says its balance here instead of a count. What
     the number beside a page is for is deciding whether to turn to it, and on
     every other kind that is how much is still open on it — on this one it is
     where the two of you stand, which is the only thing the page has ever
     been for. How many amounts are on it is a count of how often you have
     dealt with each other, which is nobody's question. A page settled back to
     nought prints nothing, like a page with no work left: an empty end of the
     row says "nothing owed" better than a nought does. */
  const bal = isIouPage(pg) && !pg.archived ? balanceOn(pg.id) : 0;
  const n = pg.archived || isIouPage(pg) ? 0 : pendingOn(pg.id);
  const li = el("li", "pagelink" + (pg.id === db.page ? " is-on" : "") + (pg.archived ? " is-away" : ""));
  const pick = el("button", "pagelink-pick");
  /* The row leads with the mark the page's lines are written in — see
     PAGE_MARK, which is where the five of them are read off a page. */
  pick.append(bwrap("b b-" + (PAGE_MARK[pg.kind] || "task")));
  pick.append(el("span", "pagelink-name", safeHtml(pg.name)));
  if (n) pick.append(el("span", "pagelink-n", String(n)));
  if (bal) pick.append(el("span", "pagelink-bal" + signClass(bal), signed(bal)));
  /* The archived page is the one page you cannot turn to, so its row opens its
     sheet instead — where Restore is, which is the only thing left to do with
     it. Turning to it would be undoing the archive without saying so. */
  pick.onclick = () => (pg.archived ? openPage(pg.id) : goPage(pg.id));
  const edit = el("button", "pagelink-edit", ICON.pencil);
  edit.setAttribute("aria-label", "Edit " + pg.name);
  edit.onclick = () => openPage(pg.id);
  li.append(pick, edit);
  return li;
}

/* Where a line lives, for a page that reads across several — but only the
   part of it you could not have guessed. One notebook open and the notebook's
   name is on every row saying nothing; one page in it and the same goes for
   the page. It speaks up exactly when there is something to tell apart. */
function whereOf(e) {
  const out = [];
  if (liveBooks().length > 1) out.push(bookName(bookOf(e)));
  if (e.type !== "event" && livePages(bookOf(e)).length > 1) out.push(pageName(pageOf(e)));
  return out.join(" · ");
}

/* The second line of a row: the person a task is with, the day it is wanted
   by, the day it is coming back, and — where the page reads across notebooks —
   where the line actually lives. All of them are optional and any can stand
   alone, so the row prints nothing at all when it has nothing to add to its
   own words. The lateness sits on the date rather than
   on the line, because it is the date that is late; the place beside it is
   not news of any colour.
   The person leads, because it is the one of them that is not about a day:
   whose the line is, then when it is wanted, then when you want it back —
   the order the sheet asks for them in. The pieces are divided by a comma and
   by nothing else — no word apiece and no glyph standing between them; the
   comma is drawn in the CSS, off the end of every piece but the last, which is
   why nothing here appends one and the order above is the whole of it.
   Only the reminder keeps a word, and that is the whole of the rule here —
   **a bare date is the deadline**, the same trick absence plays everywhere
   else in this app. A deadline is the day nearly every dated line carries,
   so it is the one that says nothing; `back` is the departure from it, and a
   departure only reads as one when there is something plain to depart from.
   The name needs nothing either, being the only thing on the line that is
   not a date or a page. The words stay the whole
   of the first line, where the scan is, and everything said *about* a line
   stands under it in one place rather than two.
   `day` and `who` are how a page that already stands its lines under one of
   them says so once instead of on every row — the Calendar's own arrangement
   on Soon, where an event under a heading carries no date either, and the
   same on Who, where the heading is the name. */
function rowMeta(e, where, day = true, who = true) {
  const due = day && e.type === "task" && e.due;
  /* A reminder still ahead of itself, which is the one state it has that the
     page cannot otherwise show. Until its day comes a line carrying one looks
     exactly like a line carrying nothing — it sits where it lives, unmarked,
     and only the sheet knows — so the day is printed here, where the deadline
     is, and says the one thing there is to say about it: this is coming back.
     It stops the morning it arrives. A reminder that has come has said its
     piece and the line is on Today, which announces it better than a date
     could; leaving it to print on would be a past day sitting under a line
     looking like a deadline it missed, which is the one thing a reminder is
     not. Only on a live line, for the same reason — a reminder cannot bring
     back a line that is already settled, so saying it would come is untrue. */
  const back = e.type === "task" && isLive(e) && e.wake && e.wake > TODAY() ? e.wake : "";
  /* The day an amount changed hands, which a page of what is owed prints on
     every row. It is the one list here where the date is part of the line
     rather than a filing of it — a figure with no day against it is a figure
     you cannot check against anything — and it is the day the line says it
     happened on, which is the day it was written unless you said otherwise. */
  const made = e.type === "transaction" ? dayLabel(amountDay(e)) : "";
  /* A settled line keeps it, unlike the reminder above: whose hands a thing
     was in is part of what the line came to, where a reminder that cannot
     fire any more is only a day nothing will happen on. */
  const held = who && e.who ? e.who : "";
  if (!held && !due && !back && !made && !where) return null;
  const m = el("span", "row-meta");
  if (held) m.append(el("span", null, safeHtml(held)));
  if (due) {
    const late = isLive(e) && e.due < TODAY();
    m.append(el("span", late ? "is-late" : null, dayLabel(e.due)));
  }
  /* After the deadline, which leads wherever both are true: the day a line is
     owed by is the claim on it and the reminder only says when you will see it
     again. It is also why this one keeps a word while the deadline has none —
     two bare dates on one line could not be told apart, and the one to spell
     out is the rarer. Never coloured either — a reminder cannot be late, so it
     can never take the accent the deadline takes when its day has gone. */
  if (back) m.append(el("span", null, `back ${dayLabel(back)}`));
  if (made) m.append(el("span", null, made));
  if (where) m.append(el("span", "row-where", safeHtml(where)));
  return m;
}

/* One line. The face is what you see; the layer underneath is what a swipe
   reveals. Everything about the row is derived from the entry, so a
   re-render after any mutation redraws it correctly without special cases. */
function row(e, opts = {}) {
  const li = el("li", "row");
  li.dataset.id = e.id;
  if (e.state === "done") li.classList.add("is-done");
  if (e.state === "dropped") li.classList.add("is-dropped");
  if (S.anim.has(e.id)) li.classList.add("anim");

  const under = el("div", "row-under");
  /* The tick a right swipe uncovers, on every line that can be finished — a
     task and the day an event falls on. Nothing else in the notebook has a
     finish, so nothing is laid under one that way and the row does not travel
     there at all — see swipeable. */
  if (canFinish(e)) under.append(el("span", "u-l", ICON.check));
  under.append(el("span", "u-r", swipeLeftIcon()));
  li.append(under);

  /* The lists you work from — the Journal's live work and Today's wanted
     lines — keep what you do to a line under its right edge: strike it out,
     copy it. They live under the face rather than on it, so the words have
     the row to themselves until a left swipe slides it open; a long swipe
     carries straight past the tray and strikes the line out, which is the
     tray's own first button — the swipe is the quick way to it and the tray
     the deliberate one, exactly as the bullet and the right swipe both
     finish a line.
     Finishing is not among them, for that same reason: it already has two
     doors of its own, and a third here would read as one more thing the left
     swipe might be about to do. */
  /* The tray and the sun are for the lines you can still act on, which means
     a task or a question: an event is the Calendar's and a settled line has
     nothing left to carry. */
  const open = e.type !== "event" && e.state === "open";
  if (opts.tray && open) {
    li.classList.add("has-tray");
    const tray = el("span", "qa-tray");
    tray.append(
      qa("qa-strike", ICON.strike, "Strike out", () => toggleDropped(e.id), true),
      qa("qa-dup", ICON.copy, "Duplicate", () => duplicateEntry(e.id), true)
    );
    under.append(tray);
  }

  const face = el("div", "row-face");

  /* The sun first, on the open lines and on nothing else: a line already
     finished has no next day, so a sun there would be a switch that did
     nothing.
     A row without one holds nothing in its place. The column was reserved
     for a while, to keep every line on the page starting its words in one
     column, but an empty indent is a cost paid on every row of the Done for
     a tidiness only visible when you look for it. The buckets read as
     buckets, and a line with no sun begins at the edge of its card like the
     Calendar's and Search's do. */
  if (opts.sun && open) {
    const on = onToday(e);
    face.append(
      qa("qa-today" + (on ? " on" : ""), ICON.today, on ? "On Today" : "Put on Today", () =>
        toggleToday(e.id)
      )
    );
  }

  /* Then the mark, always the last thing before the words and always the
     same step from them, so the mark and the line it belongs to read as one
     wherever that line turns up. It is also the tap that finishes the line.
     A question has none, and the column goes with it. A mark says which kind
     of line this is, and on a page of questions every line is a question — a
     column of identical marks down the page says nothing, and the `?` at the
     end of the words you typed has already said it anyway. So the row begins
     at the edge of its card, the way a row with no sun does, and the words
     start where the reading starts. A question has no done to toggle either,
     so there was never a tap for that mark to carry.
     It still earns its place where the kinds mix: against the other pages in
     the Index, and against the tasks and events in a search. */
  if (e.type !== "question") {
    const bul = el("button", "bul");
    bul.setAttribute("aria-label", e.state === "done" ? "Reopen" : "Complete");
    bul.append(el("i", bulletClass(e)));
    bul.onclick = () => toggleDone(e.id);
    face.append(bul);
  }

  const txt = el("button", "row-text");
  /* Tasks and events get one line and an ellipsis past it (notes and
     questions are the exception, below). A list is read by running
     down the left of it, and a line that wrapped to three pushed the next one
     out of that scan — so what a row costs no longer depends on how much was
     typed into it, and a page of long lines reads as a page rather than as
     paragraphs. The whole of it is one tap away in the sheet, which is where
     a line you have to read properly belongs. */
  const line = el("span", "row-line");
  /* The prose kinds are prose, not a checklist, so they wrap in full
     rather than clamping: there is no scan down a column of marks to protect,
     and a cut-off thought is not a note. A question and its answer are
     lettered q: and a: in place of the bullet they do not carry. */
  const prose = isProse(e);
  if (prose) line.classList.add("wrap");
  if (e.type === "question") {
    line.append(el("span", "row-tag", "q:"));
    line.append(el("span", "row-body", safeHtml(e.text)));
  } else line.append(document.createTextNode(e.text));
  txt.append(line);
  /* The answer, directly under the question that asked it and in the same
     type: the two are one line of the notebook, and setting the answer in a
     smaller, quieter face would have made it look like a note about the
     question rather than the thing the question was asked for. Only the ink
     steps back, by a shade, so the questions still lead the scan down the
     page. It wraps, like the question above it, and both are lettered
     q: and a:. */
  if (e.type === "question" && e.answer)
  {
    const ans = el("span", "row-answer wrap");
    ans.append(el("span", "row-tag", "a:"));
    ans.append(el("span", "row-body", safeHtml(e.answer)));
    txt.append(ans);
  }
  // only a task carries a deadline, and most of them do not
  const meta = rowMeta(e, opts.where ? whereOf(e) : "", opts.day !== false, opts.who !== false);
  if (meta) txt.append(meta);
  /* Tapping the words opens the line. On a question with no answer yet it
     opens onto the answer, keyboard up: that is the one thing the line is
     waiting for, and with no mark to carry the shortcut the row itself has to.
     Once it is answered the sheet opens plainly, because then the thing you
     have come back to change could be either half. */
  txt.onclick = () =>
    openEntry(e.id, e.type === "question" && !e.answer ? { answer: true } : {});
  face.append(txt);

  // only a line with a box for notes can be carrying any: a prose line keeps
  // everything it has to say in the words the row has already printed
  if (e.notes && !prose) {
    const m = el("span", "notemark", ICON.notes);
    m.setAttribute("aria-label", "Has notes");
    face.append(m);
  }
  if (e.star) {
    const s = el("span", "star", ICON.star);
    s.setAttribute("aria-label", "Starred");
    face.append(s);
  }

  /* The figure, in a column of its own at the very end of the row: what
     changed hands on top, and under it where the page stood once it had. The
     words read down the left of the page and the numbers down the right,
     which is the arrangement a statement has had since long before this app
     and the only one a running balance can be followed in.
     It comes after the star and the notes mark rather than before them,
     because a column that a starred line pushed sideways is not a column —
     those two are furniture at the end of the words, and the figure is the
     other edge of the row. It opens the line like the words do: an amount is
     the half of one of these lines you are most likely to have come back to
     fix, and a number you cannot press would be the one dead part of a row
     that is live everywhere else. */
  if (e.type === "transaction") {
    const amt = el("button", "row-amt");
    amt.append(el("span", "row-amt-n" + signClass(amountOf(e)), signed(amountOf(e))));
    if (opts.bal !== undefined) amt.append(el("span", "row-bal", signed(opts.bal)));
    amt.onclick = () => openEntry(e.id);
    face.append(amt);
  }

  li.append(face);
  swipeable(li, face, e);
  return li;
}

/* A row's quick action: an icon button, labelled for a screen reader since it
   has no words of its own to show.
   `direct` acts on pointerup instead of waiting for a click. A click on a
   touch screen is not an event the finger made — it is synthesised after the
   touch sequence ends — and the swipe that opens the tray spends that whole
   sequence calling preventDefault() and holding pointer capture on the face.
   WebKit will withhold the click that follows, so the first tap on a tray
   button did nothing and the second worked. pointerup is the real event and
   cannot go missing. The sun is left on click: nothing swipes before it, so
   it has no sequence to be caught in. */
function qa(cls, icon, label, fn, direct = false) {
  const b = el("button", "qa " + cls, icon);
  b.setAttribute("aria-label", label);
  if (!direct) {
    b.onclick = fn;
    return b;
  }
  let fired = false;
  b.addEventListener("pointerup", (ev) => {
    // a finger that slid off the button before lifting has not pressed it
    if (!b.contains(ev.target)) return;
    fired = true;
    ev.preventDefault();
    fn();
  });
  /* The click still arrives on a mouse, and would run the action twice. It
     cannot be dropped outright either: a keyboard Enter is only ever a
     click, and the tray has to stay reachable without a pointer. */
  b.addEventListener("click", (ev) => {
    if (!fired) return fn();
    fired = false;
    ev.preventDefault();
  });
  return b;
}

/* What a left swipe means, and it means the same thing on every row: the line
   is struck out. An event, a task in hand and a task already finished all
   answer it alike, so the only thing the gesture asks you to know is how far
   it has to go — which is what leaves the tray free to be the slower, named
   way to the same move and to the one thing it does not say. */
const swipeLeftIcon = () => ICON.strike;

function swipeLeft(e) {
  toggleDropped(e.id);
}

/* ── gestures ──────────────────────────────────────────────────────── */

/* A right swipe finishes the line. It is the shortest journey a row offers
   and it is given to the thing most often done to one — the same reason the
   tray does not carry it as well: two ways to finish, a centimetre apart on
   the same gesture, is one too many.
   How far a swipe has to travel before it means something. The tray makes
   the left-hand journey longer than this: past the tray, and then this far
   again, which is what keeps a tray-open from ever striking a line out by
   accident. */
const COMMIT = 76;

/* The one row whose tray is slid open, as the function that shuts it. Only
   one is ever open: touching any other row shuts it first. A re-render drops
   it along with the row, which is why nothing has to clear it after an
   action. */
let shutTray = null;

function swipeable(li, face, e) {
  let x0 = 0,
    y0 = 0,
    dx = 0,
    base = 0, // where the face rests: 0, or -W while the tray is open
    W = 0, // how far the tray slides the face
    full = COMMIT, // how far left a swipe must go to strike the line out
    tapShut = false,
    active = false,
    decided = false,
    id = null;
  const tray = li.querySelector(".qa-tray");
  /* A right swipe finishes the line, and most kinds have no finish: a
     question, a note, an observation, an amount that changed hands. So the
     row simply does not move that way — a rubber-band to nowhere would have
     said there was something there and then taken it back. */
  const canDone = canFinish(e);

  const reset = (animate = true) => {
    face.classList.toggle("snap", animate);
    face.style.transform = "";
    li.classList.remove("sw-l", "sw-r", "sw-full", "tray-open", "dragging");
    setTimeout(() => face.classList.remove("snap"), 300);
    base = 0;
    if (shutTray === reset) shutTray = null;
  };

  const openTray = () => {
    face.classList.add("snap");
    face.style.transform = `translateX(${-W}px)`;
    li.classList.remove("sw-r", "sw-full", "dragging");
    li.classList.add("sw-l", "tray-open");
    setTimeout(() => face.classList.remove("snap"), 300);
    base = -W;
    shutTray = reset;
  };

  face.addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      x0 = ev.clientX;
      y0 = ev.clientY;
      dx = base;
      active = true;
      decided = false;
      id = ev.pointerId;
      face.classList.remove("snap");
      if (shutTray && shutTray !== reset) shutTray();
      // a tap on an open row shuts it rather than opening the line's sheet
      tapShut = base !== 0;
      if (tray) {
        W = tray.offsetWidth + 10;
        full = W + COMMIT;
      }
    },
    { passive: true }
  );

  face.addEventListener("pointermove", (ev) => {
    if (!active || ev.pointerId !== id) return;
    const mx = ev.clientX - x0;
    const my = ev.clientY - y0;
    if (li.classList.contains("lifting")) {
      active = false; // a long press picked the row up: this is a drag, not a swipe
      return;
    }
    if (!decided) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) {
        active = false; // vertical: let the page scroll
        return;
      }
      if (Math.abs(mx) < 8) return;
      decided = true;
      li.classList.add("dragging");
      face.setPointerCapture(id);
    }
    ev.preventDefault();
    // rubber-band past the commit point so the gesture feels bounded
    const x = base + mx;
    const lim = x < 0 ? full : COMMIT;
    dx = Math.abs(x) > lim ? Math.sign(x) * (lim + (Math.abs(x) - lim) * 0.35) : x;
    if (!canDone) dx = Math.min(dx, 0);
    face.style.transform = `translateX(${dx}px)`;
    li.classList.toggle("sw-r", dx > 12);
    li.classList.toggle("sw-l", dx < -12);
    // with a tray, the strike-out colour waits until the swipe is past it
    if (tray) li.classList.toggle("sw-full", dx <= -full + 4);
  });

  const end = (ev) => {
    if (!active || (id !== null && ev.pointerId !== id)) return;
    active = false;
    if (!decided) return;
    if (canDone && dx >= COMMIT - 4) {
      reset(false);
      toggleDone(e.id);
    } else if (dx <= -full + 4) {
      reset(false);
      swipeLeft(e);
    } else if (tray && dx < -W / 2) {
      openTray();
    } else {
      reset();
    }
  };
  face.addEventListener("pointerup", end);
  face.addEventListener("pointercancel", () => {
    active = false;
    reset();
  });

  // a swipe must not also fire the tap underneath it
  face.addEventListener(
    "click",
    (ev) => {
      if (decided || tapShut) {
        ev.stopPropagation();
        ev.preventDefault();
        if (!decided) reset();
        decided = false;
        tapShut = false;
      }
    },
    true
  );
}


/* Hold a row still, then drag it up or down its group. The hold is what tells
   a reorder apart from a scroll: move before it lands and the row
   never lifts. Once lifted the touch is the row's — the page is held still,
   and scrolls itself only when the row is carried to an edge. Moving a line to
   another page is the entry sheet's job, not this gesture's. */
const LIFT_MS = 420;

function liftable(li) {
  const face = li.querySelector(".row-face");
  const page = $("#page");
  let timer = null,
    pid = null,
    x0 = 0,
    y0 = 0,
    y = 0,
    scroll0 = 0,
    lifted = false,
    swallow = false,
    raf = 0,
    rows = [],
    tops = [],
    hs = [],
    from = 0,
    to = 0;

  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };

  /* Where the lifted row would land, with the rest of its group slid out of
     the way to show the gap. */
  const layout = () => {
    const dy = y - y0 + page.scrollTop - scroll0;
    li.style.transform = `translateY(${dy}px)`;
    const mid = tops[from] + dy + hs[from] / 2;
    to = rows.filter((r, i) => i !== from && tops[i] + hs[i] / 2 < mid).length;
    const order = rows.filter((r) => r !== li);
    order.splice(to, 0, li);
    let top = tops[0];
    order.forEach((r) => {
      const i = rows.indexOf(r);
      if (r !== li) r.style.transform = `translateY(${top - tops[i]}px)`;
      top += hs[i];
    });
  };

  const edgeScroll = () => {
    const box = page.getBoundingClientRect();
    const near = 56;
    const v =
      y < box.top + near ? (y - box.top - near) / 4 : y > box.bottom - near ? (y - box.bottom + near) / 4 : 0;
    if (v) {
      page.scrollTop += v;
      layout();
    }
    raf = requestAnimationFrame(edgeScroll);
  };

  const lift = () => {
    timer = null;
    lifted = true;
    buzz(14);
    rows = [...$("#list").querySelectorAll(`.row[data-group="${li.dataset.group}"]`)];
    from = to = rows.indexOf(li);
    /* row-to-row distance, gap included, so the slots tile exactly */
    tops = rows.map((r) => r.offsetTop);
    const gap = rows.length > 1 ? tops[1] - tops[0] - rows[0].offsetHeight : 0;
    hs = rows.map((r) => r.offsetHeight + gap);
    scroll0 = page.scrollTop;
    rows.forEach((r) => r !== li && r.classList.add("shifting"));
    li.classList.add("lifting");
    try {
      face.setPointerCapture(pid);
    } catch {}
    raf = requestAnimationFrame(edgeScroll);
  };

  const drop = () => {
    cancelAnimationFrame(raf);
    lifted = false;
    swallow = true;
    li.classList.remove("lifting");
    if (to === from) {
      rows.forEach((r) => {
        r.classList.remove("shifting");
        r.style.transform = "";
      });
      return;
    }
    /* Rows stay where the drag left them until the redraw. It waits a tick so
       the click that follows pointerup still finds this row and is swallowed,
       instead of landing on a freshly drawn one and opening it. */
    const ids = rows.map((r) => r.dataset.id);
    setTimeout(() => reorder(ids, from, to), 0);
  };

  face.addEventListener(
    "pointerdown",
    (ev) => {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      pid = ev.pointerId;
      x0 = ev.clientX;
      y = y0 = ev.clientY;
      swallow = false;
      cancel();
      timer = setTimeout(lift, LIFT_MS);
    },
    { passive: true }
  );
  face.addEventListener("pointermove", (ev) => {
    if (ev.pointerId !== pid) return;
    if (timer && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel();
    if (!lifted) return;
    ev.preventDefault();
    y = ev.clientY;
    layout();
  });
  face.addEventListener("pointerup", (ev) => {
    if (ev.pointerId !== pid) return;
    cancel();
    if (lifted) drop();
  });
  face.addEventListener("pointercancel", () => {
    cancel();
    if (!lifted) return;
    to = from; // the browser took the touch back: leave the line where it was
    drop();
  });
  // while lifted, the finger carries the row, not the page
  face.addEventListener("touchmove", (ev) => lifted && ev.preventDefault(), { passive: false });
  face.addEventListener("contextmenu", (ev) => ev.preventDefault());
  // a drag must not also open the line it dropped
  face.addEventListener(
    "click",
    (ev) => {
      if (swallow) {
        ev.stopPropagation();
        ev.preventDefault();
        swallow = false;
      }
    },
    true
  );
}

function longPress(node, fn) {
  let t = null;
  const clear = () => {
    clearTimeout(t);
    t = null;
  };
  node.addEventListener(
    "pointerdown",
    () => {
      t = setTimeout(() => {
        buzz(14);
        fn();
      }, 480);
    },
    { passive: true }
  );
  ["pointerup", "pointermove", "pointercancel"].forEach((ev) =>
    node.addEventListener(ev, clear, { passive: true })
  );
}

/* ── composer ──────────────────────────────────────────────────────── */

const input = $("#input");
const composer = $("#composer");
const kindSeg = $("#kindSeg");
const signSeg = $("#signSeg");
const amtValue = $("#amtValue");
const owedDate = $("#owedDate");
const lensSeg = $("#lensSeg");

/* What the field asks for, by the kind of line it is about to write. */
const PROMPT = {
  task: "what needs doing?",
  note: "what do you want to keep?",
  question: "what do you want to know?",
  observation: "what did you notice?",
  transaction: "what was it for?",
};

/* Almost nothing to pick: the page you are on decides what you are writing. A
   page of work writes a task, a page of notes a note, a page of questions a
   question, the Calendar writes an event and asks for the day it falls on, and
   the Index writes the name of a new page — what a page holds there is pages,
   so that is what the field takes.
   The five readings of the day are the exception, and the exception is that
   there is no field on them at all. Every other page in this app answers
   "where does this line go?" by being somewhere; these five are nowhere — no
   notebook, no page — so a line written on one had to be sent off to a page
   you were not looking at, and the only honest thing left to do was tell you
   where it had gone. That is a line you wrote and then had to read a receipt
   for. The marks are the way onto these pages instead: the sun puts a line on
   the day, the star says it is the work, a date says when it is owed, a name
   says whose hands it is in, and every one of them is something you do to a
   line that already exists, on the page it already lives on. So the field and its button are hidden there and the
   segment of readings is the whole of the composer — the one place in the app
   where the bar at the foot is a control rather than a pen.
   The Index grows a row of its own for the same shape of reason — a page has
   to say what it holds before it can exist, the way the Calendar's event has
   to say which day it falls on — but what it picks is the kind of *page*, not
   the kind of line: on the Index the field writes pages, because that is what
   that page is made of.
   Nothing caps what you type: a page name is read on rows that can carry a
   long one. */
function renderComposer() {
  /* The figure, on a page of what is owed. It is the one thing the field
     there cannot read off the page it is standing on — the page says the line
     is an amount, but not how much or which way — which is exactly why the
     Calendar grows a date and the Index a kind. Only on the Journal: the
     other three views are not reading that page even when it is the page you
     left the Journal on. */
  const owed = isIouPage(curPage()) && !isCal() && !isIndex() && !isLensView();
  $("#when").hidden = !isCal();
  if (isCal() && !isDate($("#whenDate").value)) $("#whenDate").value = TODAY();
  /* And the day it changed hands, beside the figure for the same reason the
     Calendar has one: the page cannot say which day an amount happened on,
     and the day it was typed is only usually the day it was for. Today until
     you say otherwise, so the common line needs no answer here at all. */
  $("#owedWhen").hidden = !owed;
  if (owed && !isDate(owedDate.value)) owedDate.value = TODAY();
  $("#pageKind").hidden = !isIndex();
  [...kindSeg.children].forEach((b) =>
    b.classList.toggle("on", (b.dataset.kind || null) === S.indexKind)
  );
  /* Which of the five readings of the day you are on. It is a filter on the
     list above and the one thing the field below cannot read off a page —
     there is no page here — so it belongs in the composer for both of the
     reasons the Index's kind does: the segment and the field are making one
     statement, and the statement is under the thumb that will type the line.
     It takes the foot of the screen rather than the header because the header
     has three tabs, a notebook and a menu on it, and a fourth thing up there
     is paid for out of the notebook's five characters. */
  $("#lens").hidden = !isLensView();
  [...lensSeg.children].forEach((b) => b.classList.toggle("on", b.dataset.lens === S.lens));
  /* And on Soon, the day — the same move the Calendar makes, for the same
     reason: the page is read by the day each line is wanted by, and that is
     the one thing about a line written here that the page cannot say for
     itself. Tomorrow to begin with, the soonest day that is still coming, and
     it keeps whatever you set it to for the session the way the other two date
     fields do. */
  /* And on these four, the pen itself. The segment above stays — it is how
     you change which reading you are on — but there is nothing to write here
     and so nothing to write it with. The row keeps its height from the
     segment, so the page does not jump as you arrive. */
  input.hidden = isLensView();
  $("#composer .send").hidden = isLensView();
  $("#amount").hidden = !owed;
  [...signSeg.children].forEach((b) => b.classList.toggle("on", +b.dataset.sign === S.sign));
  input.placeholder = isCal()
    ? "what happens that day?"
    : isIndex()
      ? "name a new page"
      : PROMPT[typeOn(curPage())];
  /* The Index is naming a page, which is lower case by rule, so the keyboard
     stops offering a capital it would only have to take back on submit. */
  input.setAttribute("autocapitalize", isIndex() ? "none" : "sentences");
  input.removeAttribute("maxlength");
  composer.classList.toggle("armed", input.value.trim().length > 0);
}

/* Which kind of page the Index is about. It redraws the whole view rather than
   just the composer, because the list above answers to it too — and it stays
   where you put it for the session, since it is a mode now and not a one-shot
   answer to "what am I naming". */
kindSeg.onclick = (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  S.indexKind = b.dataset.kind || null;
  render();
};

/* Which of the five readings of the day. The whole view answers to it — the
   list, the words the field asks with, the date field Soon grows — so it
   redraws everything and slides the way turning to any other page does, in the
   order LENS_ORDER lays them out. It names itself on arrival for the reason
   the tabs do: the segment shows which way it is set, but the page saying its
   own name is what tells you you have arrived somewhere. */
lensSeg.onclick = (ev) => {
  const b = ev.target.closest("button");
  if (!b || b.dataset.lens === S.lens) return;
  const back = LENS_ORDER.indexOf(b.dataset.lens) < LENS_ORDER.indexOf(S.lens);
  S.lens = b.dataset.lens;
  buzz(6);
  render();
  note(curLens().name);
  slide(back);
  $("#page").scrollTop = 0;
};

/* Which way the amount in the field beside it goes. Only the composer is
   redrawn: nothing on the page above answers to this — the sign is about the
   line you are writing and not about the ones already written — and a full
   render here would put the list back under a thumb that is mid-sentence. */
signSeg.onclick = (ev) => {
  const b = ev.target.closest("button");
  if (!b) return;
  S.sign = +b.dataset.sign;
  renderComposer();
};

input.addEventListener("input", () =>
  composer.classList.toggle("armed", input.value.trim().length > 0)
);

composer.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const raw = input.value;
  if (!raw.trim()) return;

  /* On the Index the field is not writing a line at all — it is naming a page
     of the notebook, and you land on it the way a new line lands on the page
     it was written to. */
  if (isIndex()) {
    const name = cleanPage(raw);
    input.value = "";
    composer.classList.remove("armed");
    if (name) addPage(db.book, name, S.indexKind);
    return;
  }

  /* Today is asked before the page is, because Today is on no page: there is
     no page there to say what the field writes, so the view says it, and what
     it says is a task — the one kind of line a day is owed. */
  /* Nothing is written on the five readings of the day — the field is not
     even on screen there — so a submit arriving from one is a submit from a
     page that cannot say where the line goes. It is dropped rather than
     guessed at, which is the whole reason the pen is hidden. */
  if (isLensView()) return;

  const type = isCal() ? "event" : typeOn(curPage());
  const e = {
    id: uid(),
    type,
    text: raw.trim(),
    state: "open",
    star: false,
    created: Date.now(),
  };
  if (db.book !== db.books[0].id) e.book = db.book;
  /* Every kind but the event lives on a page; an event belongs to the
     notebook. The page is the one you are reading, which on every view this
     field is on screen for is the page the line is about to appear on — the
     day is the only page that cannot say, and the pen there is `addDayTask`,
     which answers it with the default page of work instead. */
  if (type !== "event") putPage(e, db.page);
  if (type === "event") e.date = isDate($("#whenDate").value) ? $("#whenDate").value : TODAY();
  /* And how much, the field giving the figure and the segment the direction.
     Whatever is typed is read as a size, so a minus typed into the number is
     not a second way of saying the same thing — the segment is the only thing
     that says which way an amount went, and it is on screen while you type.
     Nothing in the field is a line with no amount yet: it reads as nought and
     costs the balance nothing, which is better than refusing words you have
     already written because the figure is in the other room. */
  if (type === "transaction") {
    const amt = Math.abs(money(amtValue.value)) * S.sign;
    if (amt) e.amount = amt;
    amtValue.value = "";
    /* And the day it changed hands, written down only where that is not the
       day you are writing it on: absence means the written day, so the usual
       line carries no date at all and only one you backdated says a day. The
       field keeps what you set — catching up is usually catching up on
       several from the same evening — and it is on screen while you type, so
       the day the next line takes is never one you cannot see. */
    if (isDate(owedDate.value) && owedDate.value !== TODAY()) e.date = owedDate.value;
  }

  input.value = "";
  composer.classList.remove("armed");
  S.anim.add(e.id);
  buzz(7);
  mutate(null, () => db.entries.push(e));
  // keep the page on the line you just wrote
  if (type !== "event") $("#page").scrollTop = 0;
});

/* ── sheets ────────────────────────────────────────────────────────── */

const sheet = $("#sheet");
const sheetBody = $("#sheetBody");
let onSheetClose = null;

/* A sheet closes over 200ms, and what tidies up afterwards is a timer. Opening
   another sheet inside that window has to call the timer off: it was going to
   empty the body and hide the card, and by the time it ran those would belong
   to the *new* sheet — which went blank with nothing to explain it. Replacing
   one sheet with another is a thing this app does on purpose (see
   commitSheet), so the window is reachable with an ordinary thumb. */
let sheetTimer = null;
function openSheet(build) {
  clearTimeout(sheetTimer);
  sheetTimer = null;
  sheetBody.textContent = "";
  sheet.hidden = false;
  sheet.classList.remove("closing");
  document.body.classList.add("sheet-open");
  build(sheetBody);
}

/* Run the open sheet's pending commit now — for a sheet about to be replaced
   by another, so what was typed into it is not lost on the way. */
function commitSheet() {
  const fn = onSheetClose;
  onSheetClose = null;
  if (fn) fn();
}

function closeSheet() {
  if (sheet.hidden) return;
  commitSheet();
  sheet.classList.add("closing");
  sheetTimer = setTimeout(() => {
    sheetTimer = null;
    sheet.hidden = true;
    sheet.classList.remove("closing");
    document.body.classList.remove("sheet-open");
    sheetBody.textContent = "";
  }, 200);
}

sheet.addEventListener("click", (ev) => {
  if (ev.target.closest("[data-close]")) closeSheet();
});

function actRow(icon, label, fn, opts = {}) {
  const b = el("button", "s-act" + (opts.danger ? " danger" : "") + (opts.on ? " on" : ""), icon);
  b.append(el("span", null, label));
  if (opts.k != null) b.append(el("span", "k", String(opts.k)));
  b.onclick = fn;
  return b;
}

/* Turn to where a line lives and open it. Two things reach a line from
   somewhere that is not its own page — a search hit and either end of a
   thread — and both want the same thing of the page behind the sheet: that it
   is the page you would have had to go and find, so closing the sheet leaves
   you beside the line rather than back where you were asking after it.
   The sheet it is replacing commits what was typed into it on the way past,
   the same courtesy `openPurge` pays: a word fixed in a line's own sheet is
   not lost by turning to the line beside it. */
function turnTo(id) {
  const e = byId(id);
  if (!e) return;
  commitSheet();
  mutate(null, () => {
    db.view = e.type === "event" ? "calendar" : "journal";
    db.book = bookOf(e);
    /* Only a task is on a page; for an event the notebook's default page is
       simply where the Journal will be when you get back to it.
       An archived page is one you cannot stand on, so the Journal behind the
       sheet is left on the default: a search reads every page and a thread can
       name a line on one that has since been put away, and in both cases the
       line itself opens all the same, which is what you came for. */
    const pg = db.pages.find((x) => x.id === e.page);
    db.page = e.type === "event" || (pg && pg.archived) ? defPage(bookOf(e)).id : pageOf(e);
  });
  openEntry(id);
}

/* One line of a thread standing in the other one's sheet: its words, quiet,
   and a chevron saying they are somewhere else. The notes' own box rather
   than a row of the sheet's, because what it holds is a line of the journal
   and not a field of this one — and a press, because the line it names lives
   on a page of its own, which is where everything you can do to it is. */
function threadRow(other) {
  const b = el("button", "s-thread");
  b.type = "button";
  const t = el("span");
  t.textContent = other.text;
  b.append(t);
  b.insertAdjacentHTML("beforeend", ICON.chev);
  b.onclick = () => turnTo(other.id);
  return b;
}

/* ── the entry sheet ───────────────────────────────────────────────── */

/* Everything you can do to one line, in one place. The text and the note are
   committed on close rather than per keystroke, so a half-typed word never
   lands in storage and the list does not reflow under the keyboard. */
function openEntry(id, opts = {}) {
  const e = byId(id);
  if (!e) return;
  openSheet((b) => {
    b.append(
      el(
        "div",
        "s-title",
        {
          task: "Task",
          event: "Event",
          note: "Note",
          question: "Question",
          observation: "Observation",
          transaction: "Amount",
        }[e.type]
      )
    );
    /* The row prints no date, so this is where a line says how old it is. */
    if (Number.isFinite(e.created)) {
      const w = iso(new Date(e.created));
      b.append(el("div", "s-sub", `Written ${dayLabel(w)}`));
    }

    const ta = el("textarea", "s-input");
    ta.rows = 2;
    ta.value = e.text;
    b.append(ta);

    /* A field that grows with what is typed into it, to a point. The fit is
       hung on the node as well as on its own event, because a box inside a
       folded block is measured while it is display:none and measures nothing:
       the fold has to ask for it again on the way open (see foldBlock), and
       asking by calling `autoGrow` a second time would leave two listeners on
       one field. */
    const autoGrow = (t) => {
      const fit = () => {
        t.style.height = "auto";
        t.style.height = Math.min(t.scrollHeight + 2, 240) + "px";
      };
      t.refit = fit;
      t.addEventListener("input", fit);
      setTimeout(fit, 0);
    };

    /* A block whose label is the whole of it until you press it. Two of the
       sheet's blocks are an invitation rather than a fact about the line — a
       name nobody is holding, a next line nobody has written — and an empty
       box costs the same height as a full one while saying less, which on a
       phone is the marks at the foot pushed under the fold. So the icon and
       the word stay, which is what says the line *can* hold one, and the
       control comes out from under them when you go looking for it.
       **What it holds decides how it opens**, and nothing else does: a block
       standing over something the line already says is open, because a sheet
       that folded away the name a task is waiting on would be a sheet you
       could not trust to be telling you everything about the line. Nothing is
       stored anywhere — the state is read off the entry each time the sheet is
       built, which is the same rule every fold in `S` keeps one tier down, and
       it is why pressing one is not a `mutate`.
       The press does not re-render: the sheet is built once and holds fields
       committed on close, so redrawing it would throw away what is half typed
       in the box above. The field also stays in the DOM when the block shuts,
       which is what makes folding one not a cancel — this app has none, and a
       word typed and then folded away is still a word the sheet is holding
       when it closes. */
    const foldBlock = (icon, label, open, fill) => {
      const bl = el("div", "s-block" + (open ? "" : " shut"));
      const bh = el("button", "s-block-h s-fold", icon);
      bh.type = "button";
      bh.append(el("span", null, label), el("span", "s-fold-c", ICON.chev));
      bh.setAttribute("aria-expanded", String(open));
      const body = el("div", "s-block-b");
      fill(body);
      bh.onclick = () => {
        const shut = bl.classList.toggle("shut");
        bh.setAttribute("aria-expanded", String(!shut));
        if (!shut) body.querySelectorAll("textarea").forEach((t) => t.refit?.());
        buzz(5);
      };
      bl.append(bh, body);
      return bl;
    };

    /* A note's words are its whole line, so the box holding them grows the
       way the notes it replaced did. A task or an event is read on one clamped
       row and a question has the answer below to reach, so theirs stay at the
       two rows they opened at. */
    if (e.type === "note") autoGrow(ta);

    /* The answer, on a question and nowhere else. It sits directly under the
       words it answers and above the notes, which is the order the line is
       read in: what you asked, what you found out, and then anything else
       about it. Emptying it puts the line back among the unanswered, because
       that is all being unanswered has ever been. */
    let ans = null;
    if (e.type === "question") {
      ans = el("textarea", "s-input s-answer");
      ans.rows = 2;
      ans.placeholder = "The answer, when you have it…";
      ans.value = e.answer || "";
      b.append(ans);
      autoGrow(ans);
    }

    /* Every line that is not prose carries its own notes: what a line says
       to do is one thing and the detail behind it is another, and only one of
       the two belongs on the row. An amount is in that company for the task's
       own reason — "dinner" is what the line says, and which of you paid for
       what is the detail behind it.
       No prose kind has a second box. A question's would have held a note
       about the answer, which is the answer; a note's a note about a note,
       which is the note — the same thought both times, written where the row
       cannot print it. So there the words are the only box. */
    let note = null;
    /* The figure and its direction live in the sheet's rows below, but they
       are declared up here because the commit that reads them is written
       before they are built. */
    let amtField = null;
    let amtSign = amountOf(e) < 0 ? -1 : 1;
    /* And the name of whoever this line is waiting on, for the same reason:
       it is typed rather than picked, so it commits with the words on close. */
    let whoField = null;
    /* And the next line, which is read on close with the rest of them and is
       the one of the four that writes somewhere other than this line. */
    let upField = null;
    if (!isProse(e)) {
      note = el("textarea", "s-input s-note");
      note.rows = 2;
      note.placeholder = "Notes, links, the detail behind this line…";
      note.value = e.notes || "";
      b.append(note);
      autoGrow(note);
    }

    /* The mark on a question's row opens the sheet straight onto the answer,
       so the one thing that line is for is one tap away rather than two. */
    if (opts.answer && ans)
      setTimeout(() => {
        ans.focus();
        ans.setSelectionRange(ans.value.length, ans.value.length);
      }, 120);

    /* Committed on close so the row is written once, with every field. */
    onSheetClose = () => {
      const text = ta.value.trim();
      const n = note ? note.value.trim() : "";
      const a = ans ? ans.value.trim() : "";
      /* The figure and its direction, read the way the composer reads them:
         the field is a size and the segment says which way it went. */
      const amt = amtField ? Math.abs(money(amtField.value)) * amtSign : 0;
      /* Read through the same door the funnel reads it through, so what is
         stored is what would survive a reload: collapsed, trimmed and cut to
         the cap the field already holds the thumb to. */
      const w = whoField ? cleanWho(whoField.value) || "" : "";
      const up = upField ? upField.value.trim() : "";
      const live = byId(id);
      if (!live) return;
      /* Two things this close has nothing to write: a sheet emptied of every
         word, which is not a delete, and a sheet nothing was changed in. They
         are tests rather than returns because the follow-up below is a
         different line and neither of them is a statement about it. */
      const blank = !text && !n && !a;
      const same =
        text === live.text &&
        n === (live.notes || "") &&
        a === (live.answer || "") &&
        (!amtField || amt === amountOf(live)) &&
        (!whoField || w === (live.who || ""));
      if (!blank && !same)
        mutate(null, () => {
          if (text) live.text = text;
          if (note) {
            if (n) live.notes = n;
            else delete live.notes;
          }
          if (ans) {
            if (a) live.answer = a;
            else delete live.answer;
          }
          /* Emptying the field is the line going back to having no figure yet,
             which is the one absence this page reads as nought — the same thing
             emptying the answer does to a question. */
          if (amtField) {
            if (amt) live.amount = amt;
            else delete live.amount;
          }
          /* Emptying the field is the line coming back to you, which is the one
             thing absence has ever meant here. */
          if (whoField) {
            if (w) live.who = w;
            else delete live.who;
          }
        });
      /* And then the next line, written after the edits to this one and as its
         own mutation: the Undo it leaves has to take the new line back without
         unpicking a word that was fixed beside it in the same close, which is
         what its toast says and the only thing it says. */
      if (up) followUp(id, up);
    };

    const acts = el("div", "s-acts");

    /* Where this line came from, when it came from one. It stands above
       everything else about the line for the reason the words do: a follow-up
       read on its own is half a thought — "chase the quote again" says what to
       do and not what was done — and the line behind it is one press away
       rather than a search for words you would have to remember. It shows
       whatever has become of this line since, a thread being a fact about how
       the line was written and not a thing still outstanding. */
    const came = e.from ? byId(e.from) : null;
    if (came) {
      const bl = el("div", "s-block");
      const bh = el("div", "s-block-h", ICON.next);
      bh.append(el("span", null, "Follow-up to"));
      bl.append(bh);
      bl.append(threadRow(came));
      acts.append(bl);
    }

    /* The next line: what is typed here becomes an ordinary task on this
       line's own page when the sheet closes, and this line is not touched at
       all — not finished, not moved, not marked — because what comes of a
       thing is a new line and not a change to the record of this one.
       On a task and an event, in any state. It was once on the ended ones
       alone, the argument being that while the work is open the next thing to
       do is the composer's job — but the composer writes a line and not a
       thread, and the moment you know what comes after a thing is usually
       while you are still in the middle of it. A struck-out line keeps it for
       the nearest reason: deciding not to do a thing is one of the commoner
       ways of arriving at what to do instead.
       There is one of these to a line, and once it is written the line it
       wrote stands where the field was. An empty field reopening over a
       follow-up already written is the thing that was wrong with this: it
       reads as *and what else*, which is how the same next thing comes to be
       written twice by a thumb that cannot remember typing it the first time.
       The row is the answer to that and the way back to it — a follow-up is an
       ordinary task on an ordinary page, so changing it, finishing it or
       taking it off the journal all happen there and not from here. */
    const upBlock = (lead) => {
      const made = followUpOf(e);
      /* Folded while it is an empty field, open once it holds the line it
         wrote — and open too where it *leads* the sheet, which is the one
         place the block is the question the sheet was opened to answer rather
         than a thing the line could have. A press to reach it there would be a
         press to reach the only row that was already in front of you. */
      return foldBlock(ICON.next, "Follow up", !!made || !!lead, (body) => {
        if (made) body.append(threadRow(made));
        else {
          upField = el("textarea", "s-input s-up");
          upField.rows = 2;
          upField.placeholder = "what's next?";
          body.append(upField);
          autoGrow(upField);
        }
      });
    };
    /* Where it stands depends on what the sheet was opened for. A line that
       has ended is opened to answer one question and this is that question,
       so there it leads the rows, as the amount does on an amount. A line
       still open is opened to put a mark on it — a day, a star, a name — and
       an empty box between its notes and those marks would be a third field
       to read past on the way to them, and the one that is not about this
       line at all. So there it waits below the marks, where the rows that end
       the line begin: the next thing is the thought you have as you reach for
       Mark done, and typing it there and pressing that writes both. */
    if (canFinish(e) && !isLive(e)) acts.append(upBlock(true));

    /* How much, and which way: the two halves of an amount on one row, as
       they are on one row of the composer. It leads the sheet because it is
       the thing about one of these lines you are most likely to have come
       back to fix, and it commits on close with the words above it — a figure
       half typed is not a figure, and the page behind the sheet would re-sum
       and reflow on every keystroke it saw. */
    if (e.type === "transaction") {
      const bl = el("div", "s-block");
      const bh = el("div", "s-block-h", ICON.coin);
      bh.append(el("span", null, "Amount"));
      bl.append(bh);
      const r = el("div", "s-amtrow");
      const seg = el("div", "s-seg s-seg-sign");
      [
        [1, "+"],
        [-1, "−"],
      ].forEach(([v, label]) => {
        const btn = el("button", v === amtSign ? "on" : "", label);
        btn.type = "button";
        btn.onclick = () => {
          amtSign = v;
          [...seg.children].forEach((x, i) => x.classList.toggle("on", (i === 0) === (v === 1)));
        };
        seg.append(btn);
      });
      amtField = el("input", "s-field s-amt");
      amtField.type = "number";
      amtField.step = "0.01";
      amtField.min = "0";
      amtField.inputMode = "decimal";
      amtField.placeholder = "0";
      if (e.amount) amtField.value = String(Math.abs(e.amount));
      r.append(seg, amtField);
      bl.append(r);
      acts.append(bl);
    }

    /* And the day it changed hands, which on one of these lines is the thing
       you come back to fix after the figure: a receipt is entered when it
       surfaces, and the page sums in the order of the days. It commits on
       change rather than on close, like an event's day, because a picker
       hands over a whole day at once and there is no half-written state to
       wait for. Clearing it puts the line back under the day it was written,
       which is the one absence this field has and the same move emptying the
       figure makes to the balance. The row is written back from the entry
       afterwards, so what the picker shows is always the day now in force. */
    if (e.type === "transaction") {
      const dr = el("div", "s-act", ICON.cal);
      dr.append(el("span", null, "On"));
      const df = el("input", "s-field");
      df.type = "date";
      df.value = amountDay(e);
      df.onchange = () => {
        mutate(null, () => {
          if (isDate(df.value) && df.value !== madeDay(e)) e.date = df.value;
          else delete e.date;
        });
        df.value = amountDay(e);
      };
      dr.append(df);
      acts.append(dr);
    }

    if (e.type === "event") {
      const dr = el("div", "s-act", ICON.cal);
      dr.append(el("span", null, "On"));
      const df = el("input", "s-field");
      df.type = "date";
      df.value = e.date;
      df.onchange = () => {
        if (isDate(df.value)) mutate(null, () => (e.date = df.value));
      };
      dr.append(df);
      acts.append(dr);
    }

    /* Who the line is waiting on, above the two days and before them: whose it
       is, then when it is wanted, then when you want to see it again. Above
       rather than between, because "Due by" and "Back by" are one question
       asked twice and nothing belongs in the middle of them.
       It is a block and not a row at the end of a label, because this is the
       one thing in a sheet you *type*: the dates are picked, the figure is
       picked a digit at a time, and a name wants the width of the card and a
       keyboard under it. There is no Clear beside it either — that button
       exists because every date picker hides its own clear somewhere
       different, and a field of letters has one on the keyboard.
       Under it, everyone this notebook already knows. The chips are the whole
       answer to the cost of the field being a name: the same person typed two
       ways is two people here, and the way not to type them twice is not to
       type them at all. Tapping the lit one takes the line back, which is the
       one gesture a row of names needs that a field cannot give.
       Folded while the task is yours, which is most tasks: the field and the
       names under it are the tallest thing in the sheet and they are asking a
       question the answer to which is almost always nobody. Open the moment
       the line names somebody, so the sheet never hides whose hands it is in
       — see foldBlock. */
    if (e.type === "task") {
      acts.append(
        foldBlock(ICON.who, "Who", !!e.who, (body) => {
          whoField = el("input", "s-field s-who");
          whoField.type = "text";
          whoField.placeholder = "nobody — this one is yours";
          whoField.maxLength = WHO_NAME_MAX;
          whoField.autocomplete = "off";
          /* A name is a name wherever it is written, so the keyboard offers
             the capital the field is going to keep — unlike the Index's,
             which is naming a page and would only have to take one back. */
          whoField.setAttribute("autocapitalize", "words");
          whoField.value = e.who || "";
          body.append(whoField);
          /* The line's own notebook, not the one you are standing in: this
             sheet opens from Search and from the readings of the day, both of
             which cross notebooks, and the names worth offering are the ones
             around the line rather than the ones around you. */
          const names = knownWho(bookOf(e));
          if (!names.length) return;
          const chips = el("div", "s-chips");
          const lit = () => {
            const now = whoField.value.trim().toLowerCase();
            [...chips.children].forEach((c) =>
              c.classList.toggle("on", c.dataset.who.toLowerCase() === now)
            );
          };
          names.forEach((n) => {
            const c = el("button", "s-chip", safeHtml(n));
            c.type = "button";
            c.dataset.who = n;
            c.onclick = () => {
              whoField.value = c.classList.contains("on") ? "" : n;
              lit();
              buzz(5);
            };
            chips.append(c);
          });
          whoField.addEventListener("input", lit);
          lit();
          body.append(chips);
        })
      );
    }

    /* A task's deadline is optional both ways: the field starts empty, and
       emptying it again — by the picker's own clear, or this button — takes the
       line back off the dated part of the page. */
    if (e.type === "task") {
      const dr = el("div", "s-act", ICON.cal);
      dr.append(el("span", null, "Due by"));
      const df = el("input", "s-field");
      df.type = "date";
      df.value = e.due || "";
      const clear = el("button", "s-clear", "Clear");
      const set = (v) => {
        mutate(null, () => {
          if (isDate(v)) e.due = v;
          else delete e.due;
        });
        clear.hidden = !e.due;
      };
      df.onchange = () => set(df.value);
      clear.onclick = () => {
        df.value = "";
        set("");
      };
      clear.hidden = !e.due;
      dr.append(df, clear);
      acts.append(dr);
    }

    /* The day the line comes back to you, under the day it is owed by and
       shaped exactly like it and named to rhyme with it, because the pair is
       one question asked twice: when is this wanted, and when do you want to
       see it again. Optional both
       ways like the deadline, and cleared the same way — and cleared by the
       sun as well, on any morning the reminder has put the line in front of
       you, which is the ordinary way one ends. */
    if (e.type === "task") {
      const rr = el("div", "s-act", ICON.wake);
      rr.append(el("span", null, "Back by"));
      const rf = el("input", "s-field");
      rf.type = "date";
      rf.value = e.wake || "";
      const rclear = el("button", "s-clear", "Clear");
      const setWake = (v) => {
        mutate(null, () => {
          if (isDate(v)) e.wake = v;
          else delete e.wake;
          /* Naming a day undoes a snooze that would have swallowed it. Take
             a line off the day this morning, then ask it back for *today*,
             and the dismissal — which speaks for today — would hide the line
             until tomorrow, on a morning you had just said you wanted it. It
             is the one case where the two days can be written in the wrong
             order, every other way of setting one putting it in the future. A
             dismissal older than the day asked for is left alone; it has
             already lapsed. */
          if (e.wake && e.notToday >= e.wake) delete e.notToday;
        });
        rclear.hidden = !e.wake;
      };
      rf.onchange = () => setWake(rf.value);
      rclear.onclick = () => {
        rf.value = "";
        setWake("");
      };
      rclear.hidden = !e.wake;
      rr.append(rf, rclear);
      acts.append(rr);
    }

    /* On Today, by hand — the claim on the day that is nobody's but yours, and
       a task's alone, because no other kind of line is owed on a day. The sun
       at the head of the row is the quick way to this and the reason it is not
       the only one: a line reached from a search or the Index carries no sun,
       and the day you mean to do it is exactly the thing you decide while
       looking at a line you have just found. It says what the sun says and
       writes what the sun writes, down to the dismissal. */
    if (e.type === "task") {
      const here = onToday(e);
      acts.append(
        actRow(ICON.today, here ? "On Today" : "Put on Today", () => {
          toggleToday(id);
          openEntry(id);
        }, { on: here })
      );
    }

    /* The star, under it and no longer standing in for it: this is the line
       you mean to be doing next, which is why it holds a line on Today for as
       long as it is true — the work does not stop being the work overnight,
       where a plan for one morning is spent by the next. On every other kind
       it is the lift it has always been, there being no day for it to be a
       claim on. Taking it off here does not reach for `notToday` the way the
       sun on the row does — this row is about the mark, and a line still held
       by its deadline is dismissed from the day you are standing in, on the
       page that is standing in it. */
    acts.append(
      actRow(ICON.star, e.star ? "Starred" : "Star it", () => {
        mutate(null, () => (e.star = !e.star));
        openEntry(id);
      }, { on: e.star })
    );

    /* The other half of the question above: on a line still open the next
       thing stands here, under the marks and over the rows that end this
       line. */
    if (canFinish(e) && isLive(e)) acts.append(upBlock());

    /* Not on a question: it is not carried out. It is struck out when it
       stops being worth keeping, which is the row below, and deleted when it
       was never worth writing, which is the row at the foot. */
    if (canFinish(e)) {
      acts.append(
        e.state === "done"
          ? actRow(ICON.undo, "Reopen", () => { toggleDone(id); closeSheet(); })
          : actRow(ICON.check, "Mark done", () => { toggleDone(id); closeSheet(); })
      );
    }

    acts.append(
      e.state === "dropped"
        ? actRow(ICON.undo, "Un-strike", () => { toggleDropped(id); closeSheet(); })
        : actRow(ICON.strike, "Strike out", () => { toggleDropped(id); closeSheet(); })
    );

    /* Not an event: one copied onto the same day is the same event twice, and
       one wanted on another day is a new line written on the Calendar. A task
       and a question both copy, which is how a line that is nearly right again
       starts from the one you already wrote. */
    if (e.type !== "event") {
      acts.append(
        actRow(ICON.copy, "Duplicate", () => { duplicateEntry(id); closeSheet(); })
      );
    }

    /* Move a line to another page of the same notebook — and only to a page
       that is written in the same kind of line, because a task on a page of
       notes would be a task nothing on that page can show. An event has no
       page to be on at all, so it is offered nothing. */
    const elsewhere =
      e.type === "event"
        ? []
        : livePages(bookOf(e)).filter((p) => p.id !== pageOf(e) && typeOn(p) === e.type);
    if (elsewhere.length) {
      /* Folded, and always: where a line *is* is a fact about it and where it
         could go instead is a list of offers, so there is nothing here that
         could be true of the line and hidden by the fold — which is the one
         thing that opens Who and Follow up. It is the kind that gains most
         from it as well, being the only block in the sheet that grows with
         the notebook: every other page of its kind is a row, so a notebook
         worked in for a year put Delete further off the bottom of the card
         every time a page was named. */
      acts.append(
        foldBlock(ICON.page, "Move to page", false, (body) => {
          /* The group rides along on the label rather than splitting this
             into headed sections: it is already under one heading, and a
             second tier of them over a list this short would be more
             structure than it is worth.
             No icon on a destination: the heading over them is carrying the
             page mark, and a row does not repeat what its heading has already
             said — the rule the readings of the day keep with their days and
             their names. What stands in its place is the indent, which is
             what says these rows belong to the block rather than following
             it. */
          elsewhere.forEach((p) =>
            body.append(
              actRow(null, p.group ? `${p.group} · ${p.name}` : p.name, () => {
                mutate(`Moved to ${p.name}`, () => putPage(e, p.id));
                closeSheet();
              })
            )
          );
        })
      );
    }

    /* Move a line to another notebook. A task lands on the notebook's default
       page, which every notebook has; a note or a question needs a page of its
       own kind, which not every notebook does — so a notebook without one is
       left out of the list rather than offered and then refused. `null` for a
       task rather than the default page itself, because what the move writes
       is the `page` field, and a task's is absent when it is on the default. */
    const landing = (bk) => (e.type === "task" ? null : landingPage(bk.id, e.type));
    const others = liveBooks().filter(
      (bk) => bk.id !== bookOf(e) && (e.type === "task" || landing(bk))
    );
    if (others.length) {
      /* Folded for the page's reason, and shaped like it: the two are one
         question asked at two sizes — where does this line belong — and a
         fold on one of them only would have said they were different kinds
         of thing. */
      acts.append(
        foldBlock(ICON.move, "Move to notebook", false, (body) => {
          others.forEach((bk) =>
            body.append(
              actRow(null, bk.name, () => {
                mutate(`Moved to ${bk.name}`, () => {
                  const put = (x) => {
                    if (bk.id === db.books[0].id) delete x.book;
                    else x.book = bk.id;
                    /* Pages belong to a notebook, so one cannot cross with
                       the line — a task arrives on the new notebook's default
                       page, and a question on its first page of questions,
                       the only kind of page that can show one. */
                    const pg = landing(bk);
                    if (pg) x.page = pg.id;
                    else delete x.page;
                  };
                  put(e);
                });
                closeSheet();
              })
            )
          );
        })
      );
    }

    acts.append(
      actRow(ICON.trash, "Delete", () => {
        onSheetClose = null; // nothing to commit to a line that is going away
        removeEntry(id);
        closeSheet();
      }, { danger: true })
    );

    b.append(acts);
  });
}

/* The one field on the day, opened by the pen beside the date. A sheet rather
   than a field unfolding at the foot: the bar there is one height across all
   five readings, and growing it on one of them would jump the list every time
   you changed which reading you were on. It is the shape Follow up already
   has — a field that writes a new line when the sheet closes — and it commits
   that way for the same reason the rest of the sheet does: a half-typed word
   never reaches storage, and the page behind does not reflow under the
   keyboard.
   The button beside the field is the composer's, because this is the composer's
   question asked somewhere else — what you typed is ready, take it — and the
   app has one shape for that, which the search already wears. It lights as
   soon as there is a word, which is the whole of how a sheet that saves on
   close says it is finished with you: without it the field is typed into and
   then nothing happens, and the way out is a tap on a backdrop the keyboard is
   mostly covering. Enter does the same thing for a thumb already on the key.
   There is no cancel. Every sheet in this app commits what is in it when it
   closes, and a cancel standing next to one would make dismissing it mean two
   things at once — so a line you did not want is a line you take back the way
   you take back any other, by swiping it away on the page it just landed on. */
function openDayTask() {
  openSheet((b) => {
    b.append(el("div", "s-title", "New task"));
    b.append(el("div", "s-sub", `On ${curBook().name} · ${defPage(db.book).name}, and on today`));
    const ta = el("textarea", "s-input");
    ta.rows = 2;
    ta.placeholder = "what needs doing?";
    ta.setAttribute("enterkeyhint", "done");
    const go = el("button", "send", ICON.send);
    go.type = "button";
    go.setAttribute("aria-label", "Add");
    go.onclick = () => closeSheet();
    ta.addEventListener("input", () => go.classList.toggle("armed", ta.value.trim().length > 0));
    ta.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        closeSheet();
      }
    });
    const row = el("div", "s-sendrow");
    row.append(ta, go);
    b.append(row);
    onSheetClose = () => addDayTask(ta.value);
    setTimeout(() => ta.focus(), 120);
  });
}

/* ── the menu ──────────────────────────────────────────────────────── */

const TEXT_STEPS = [0.9, 1, 1.15, 1.3, 1.5];

function segRow(icon, label, options, current, pick, wide = false) {
  const row = el("div", wide ? "s-block" : "s-act");
  const h = wide ? el("div", "s-block-h", icon) : null;
  if (wide) {
    h.append(el("span", null, label));
    row.append(h);
  } else {
    row.innerHTML = icon;
    row.append(el("span", null, label));
  }
  const seg = el("div", "s-seg" + (wide ? " s-seg-wide" : ""));
  options.forEach(([v, l, style]) => {
    const btn = el("button", v === current ? "on" : "", l);
    if (style) btn.style.cssText = style;
    btn.onclick = () => {
      pick(v);
      [...seg.children].forEach((c) => c.classList.toggle("on", c === btn));
    };
    seg.append(btn);
  });
  row.append(seg);
  return row;
}

function openMenu() {
  openSheet((b) => {
    b.append(el("div", "s-title", "bujo"));
    const acts = el("div", "s-acts");

    acts.append(
      segRow(
        ICON.sun,
        "Theme",
        [
          ["auto", "Auto"],
          ["light", "Light"],
          ["dark", "Dark"],
        ],
        db.theme || "auto",
        (v) => {
          db.theme = v;
          save();
          applyTheme();
          buzz(5);
        }
      )
    );

    acts.append(
      segRow(
        ICON.text,
        "Text size",
        TEXT_STEPS.map((v, i) => [v, "A", `font-size:${[12, 14, 16, 18, 21][i]}px`]),
        db.text || 1,
        (v) => {
          db.text = v;
          save();
          applyText();
          buzz(5);
        },
        true
      )
    );

    /* Only offered where it can actually work. A switch that silently does
       nothing is worse than no switch, and on a plain-http origin this one
       could not do anything at all. */
    if (navigator.wakeLock) {
      acts.append(
        segRow(
          ICON.awake,
          "Screen",
          [
            [false, "Sleep"],
            [true, "Stay on"],
          ],
          !!db.awake,
          (v) => {
            db.awake = v;
            save();
            applyWake(true); // the one caller that asked, so the one that is told
            buzz(5);
          }
        )
      );
    }

    /* Beside Screen, because the two are the same kind of thing: not how the
       journal looks or what it holds, but what the app is doing while it is
       open in front of you. Wide, like the text size and for the same reason —
       four columns sharing the width of the screen hold their words at every
       text step, where four sized to themselves walk off the end of the row at
       the largest.
       `off` leads it, so stopping is a press on the same control that started
       it rather than a second row that only exists while one is running. The
       lit column is the length you are in the middle of, which means the menu
       answers "how long did I set?" as well as the figure by the date answers
       "how much is left?" */
    acts.append(
      segRow(
        ICON.clock,
        "Timer",
        [[0, "off"], ...TIMER_MINS.map((m) => [m, `${m} min`])],
        db.timer?.mins || 0,
        setTimer,
        true
      )
    );

    acts.append(
      segRow(
        ICON.eye,
        "Settled",
        [
          [false, "Show"],
          [true, "Hide"],
        ],
        !!db.hideLogged,
        (v) => {
          db.hideLogged = v;
          save();
          render();
        }
      )
    );

    /* And the lines somebody else is holding, directly under it, because the
       two are one switch asked twice: a page of work is too long either
       because of what is finished on it or because of what is not yours, and
       these are the two valves for it.
       It is in the menu and not on the page for the reason the other is. The
       Journal's own bar at the foot is the pen — the one place in the app you
       write a line — and a segment standing there would be taking the field
       away to hold a mode. The menu is where you would go looking for a thing
       you had turned on, which is the only honest home for a filter that
       outlives the session. */
    acts.append(
      segRow(
        ICON.who,
        "Theirs",
        [
          [false, "Show"],
          [true, "Hide"],
        ],
        !!db.hideWaiting,
        (v) => {
          db.hideWaiting = v;
          save();
          render();
        }
      )
    );

    /* No row for notebooks or pages: both already have a door on the header —
       the notebook button names the one you are in, the Index is a tab — and a
       second door behind the menu would only be a longer way round to it. */
    acts.append(actRow(ICON.search, "Search", () => openSearch()), actRow(ICON.down, "Export journal", exportJson));
    /* The sealed file sits beside the plain one rather than replacing it. The
       plain export is the way back from a bad moment — the failed-seal toast
       says to take one before reloading — and its worth is that any text
       editor on any machine opens it, for ever, with nothing remembered. The
       sealed one is for the copies that leave the house. It is absent where
       there is no envelope to copy, which is the plain-http page, the same
       rule the wake lock follows. */
    if (readEnvelope()) acts.append(actRow(ICON.lock, "Export encrypted", exportSealed));
    acts.append(actRow(ICON.up, "Import journal", importJson));
    /* Under the two files, because it is the other half of the same question:
       those are how the journal gets off this phone, this is how the app gets
       onto the next one. */
    acts.append(actRow(ICON.install, "Install on a phone", openInstall));
    b.append(acts);

    const here = mine();
    const done = here.filter((e) => e.state === "done").length;
    const evs = here.filter((e) => e.type === "event").length;
    const pgs = livePages(db.book).length;
    const foot = el(
      "div",
      "s-sub",
      `${here.length} in ${curBook().name} · ${pgs} ${pgs === 1 ? "page" : "pages"} · ` +
        `${evs} on the calendar · ${done} completed · ` +
        `on this device only · ${VERSION_LABEL}`
    );
    foot.style.cssText = "margin:18px 0 0;text-align:center";
    b.append(foot);
  });
}

/* Where the app lives, written down rather than read off the page. The copy
   in front of you is not the answer to "where do I get this": a phone on the
   LAN is holding a dev server that will be gone by the evening, and the
   address bar is the one thing the installed app has not got. There is one
   bujo and this is its address, so it is a constant — the one in the deploy
   workflow is the same fact, and if this ever moves they both move. */
const SITE = "https://mohdejaz.github.io/bujo/";

/* Where the app is, and how to put it on a phone. A web app has to say both
   itself: there is no shop to find it in, nobody arrives at it by accident,
   and the installed copy has no address bar to read the address out of — so
   the one device the journal is already on is the only one that cannot show
   you where to get it.
   The steps are here and not in the README for the same reason. Both phones
   hide the press: an iPhone keeps Add to Home Screen inside Safari's share
   sheet and Chrome on an iPhone does not offer it at all, which is an
   afternoon lost to a browser that looks like the right one. It is a sheet of
   the menu because nothing in it is journal content — the same shelf the
   theme and the text size sit on, things that are about the app in front of
   you rather than what it holds. */
function openInstall() {
  openSheet((b) => {
    b.append(el("div", "s-title", "Install bujo"));
    b.append(el("div", "s-sub", "Open this address on the other phone, then put it on the Home Screen."));

    /* Printed before anything can be pressed, because reading it out loud is
       the fallback every other way of sending it falls back to. Selectable,
       so a phone that will neither share nor copy can still be long-pressed. */
    const box = el("div", "s-url");
    box.textContent = SITE;
    b.append(box);

    const acts = el("div", "s-acts");
    /* Share where there is a share sheet — the phone you are sending it to is
       usually in the room, and Messages or AirDrop is one press from here;
       the clipboard where there is not, which is mostly the desktop. One row
       either way: two would be asking you to choose between two ways of doing
       the same thing. */
    const canShare = !!navigator.share;
    /* Each way out is the next one's fallback, in order of how little it asks
       of you: the share sheet, then the clipboard, then your own thumb on the
       printed address — which is why the address is printed above the row and
       not behind it. A share sheet you *dismissed* is not a failure and says
       so by throwing AbortError, so that one alone falls through to nothing. */
    const copyIt = async () => {
      try {
        await navigator.clipboard.writeText(SITE);
        note("Address copied");
      } catch {
        note("Press and hold the address instead");
      }
    };
    acts.append(
      actRow(canShare ? ICON.share : ICON.copy, canShare ? "Send the address" : "Copy the address", async () => {
        if (!canShare) return copyIt();
        try {
          await navigator.share({ title: "bujo", url: SITE });
        } catch (err) {
          if (err && err.name !== "AbortError") copyIt();
        }
      })
    );
    b.append(acts);

    /* A block per phone, each wearing the mark you actually press on it: the
       share box on the iPhone, Chrome's upright dots on the Android. The
       heading carries the icon and the steps stand in the column every row's
       words stand in, the rule the destination rows keep one sheet along.
       One press to a bullet, in the order they are made, because this is read
       with the other phone in your other hand: a paragraph has to be held in
       your head while you look away from it, and a list says where you got
       to. It is the one run of bullets in the app that is not a line of the
       journal, which is why the dot is drawn in the CSS and dimmed rather
       than being the `•` a task wears. */
    const how = (icon, name, steps) => {
      const bl = el("div", "s-block");
      const h = el("div", "s-block-h", icon);
      h.append(el("span", null, name));
      const body = el("div", "s-block-b s-how");
      const list = el("ul");
      steps.forEach((t) => {
        const li = el("li");
        li.textContent = t;
        list.append(li);
      });
      body.append(list);
      bl.append(h, body);
      return bl;
    };

    b.append(
      how(ICON.share, "iPhone", [
        "Open the address in Safari — Chrome on an iPhone has no Add to Home Screen.",
        "Press the share button in the bar at the foot.",
        "Scroll that list down to Add to Home Screen.",
        "Press Add — the icon it leaves behind opens the journal on its own, without Safari around it.",
      ]),
      how(ICON.kebab, "Android", [
        "Open the address in Chrome.",
        "Press the three dots at the top right.",
        "Press Install app — or Add to home screen, which is what the same row says on some phones.",
        "Install, and it gets a window of its own.",
      ])
    );

    /* Said here rather than found out later: the thing people expect of an app
       on two phones is the thing this one deliberately does not do. */
    b.append(
      el(
        "div",
        "s-sub s-shelf-note",
        "Every phone keeps its own journal and nothing travels between them — the new one opens empty. " +
          "Export journal here, Import journal there is the only way across."
      )
    );
  });
}

/* ── notebooks and pages ───────────────────────────────────────────── */

/* Every way of changing notebook comes through here, because the page you are
   on belongs to the notebook you are in: it cannot outlive the switch, so the
   new notebook's default page comes with it. */
function goBook(id) {
  db.book = id;
  db.page = defPage(id).id;
}

function openBooks() {
  openSheet((b) => {
    b.append(el("div", "s-title", "Notebooks"));
    const acts = el("div", "s-acts");

    db.books.forEach((bk) => {
      const n = db.entries.filter((e) => bookOf(e) === bk.id).length;
      const pgs = livePages(bk.id).length;
      const rowEl = el("div", "s-book " + (bk.id === db.book ? "on" : bk.archived ? "off" : ""));
      const pick = el("button", "s-book-pick");
      pick.append(
        el("span", "s-book-dot"),
        el("span", "s-book-name", bk.name),
        el("span", "k", pgs > 1 ? `${n} · ${pgs} pages` : String(n))
      );
      pick.onclick = () => {
        if (bk.archived) return openBook(bk.id);
        mutate(null, () => goBook(bk.id));
        buzz(6);
        closeSheet();
      };
      const edit = el("button", "s-book-edit", ICON.pencil);
      edit.setAttribute("aria-label", "Edit " + bk.name);
      edit.onclick = () => openBook(bk.id);
      rowEl.append(pick, edit);
      acts.append(rowEl);
    });

    acts.append(
      actRow(ICON.plus, "New notebook", () => {
        if (liveBooks().length >= BOOK_MAX) return toast(`${BOOK_MAX} notebooks open already`);
        const name = cleanLabel(prompt(`Name the notebook (${BOOK_NAME_MAX} characters)`), BOOK_NAME_MAX);
        if (!name) return;
        const bk = newBook(name);
        // a notebook is never pageless: it arrives with its default page
        const pg = newPage(bk.id, PAGE_FIRST);
        mutate(null, () => {
          db.books.push(bk);
          db.pages.push(pg);
          goBook(bk.id);
        });
        closeSheet();
      })
    );
    b.append(acts);
    b.append(
      el(
        "div",
        "s-sub s-shelf-note",
        "A notebook is a filter, not a container — archiving one keeps every line it holds."
      )
    );
  });
}

function openBook(id) {
  const bk = db.books.find((x) => x.id === id);
  if (!bk) return;
  openSheet((b) => {
    b.append(el("div", "s-title", bk.name));
    const n = db.entries.filter((e) => bookOf(e) === bk.id).length;
    const pgs = livePages(bk.id).length;
    b.append(
      el("div", "s-sub", `${n} ${n === 1 ? "line" : "lines"} · ${pgs} ${pgs === 1 ? "page" : "pages"}`)
    );

    const ta = el("input", "s-input s-bookname");
    ta.value = bk.name;
    ta.maxLength = BOOK_NAME_MAX;
    b.append(ta);
    onSheetClose = () => {
      const name = cleanLabel(ta.value, BOOK_NAME_MAX);
      const live = db.books.find((x) => x.id === id);
      if (!live || !name || name === live.name) return;
      mutate(null, () => (live.name = name));
    };

    const acts = el("div", "s-acts");
    const isLast = liveBooks().length <= 1 && !bk.archived;

    if (bk.archived) {
      acts.append(
        actRow(ICON.undo, "Restore notebook", () => {
          if (liveBooks().length >= BOOK_MAX) return toast(`${BOOK_MAX} notebooks open already`);
          mutate(`Restored ${bk.name}`, () => delete bk.archived);
          closeSheet();
        })
      );
    } else if (!isLast) {
      acts.append(
        actRow(ICON.archive, "Archive notebook", () => {
          mutate(`Archived ${bk.name}`, () => {
            bk.archived = true;
            // liveBooks() has already dropped it, so [0] is somewhere else
            if (db.book === bk.id) goBook(liveBooks()[0].id);
          });
          closeSheet();
        })
      );
    }

    /* Between putting the notebook away and deleting it: the thing you
       actually want when a journal has simply got long. The count rides on the
       row so the size of it is known before the row is pressed, and a notebook
       with nothing settled still shows the row and says so when you press it —
       hiding it would leave you working out the rule for yourself. */
    const settled = settledIn(bk.id).length;
    acts.append(el("div", "sep", "Settled lines"));
    acts.append(
      actRow(
        ICON.strike,
        "Clear settled lines",
        () => (settled ? openPurge(bk.id) : toast(`Nothing settled in ${bk.name}`)),
        { k: String(settled) }
      )
    );

    if (!isLast) {
      acts.append(
        actRow(
          ICON.trash,
          "Delete notebook",
          () => {
            if (!confirm(`Delete ${bk.name} and its ${n} ${n === 1 ? "line" : "lines"}?`)) return;
            onSheetClose = null;
            mutate(`Deleted ${bk.name}`, () => {
              // the entries first: bookOf reads the list the next line shortens
              db.entries = db.entries.filter((e) => bookOf(e) !== bk.id);
              db.books = db.books.filter((x) => x.id !== bk.id);
              db.pages = db.pages.filter((pg) => pg.book !== bk.id);
              withBooks(db);
              withPages(db);
            });
            closeSheet();
          },
          { danger: true }
        )
      );
    }

    /* Its pages, read where every notebook's pages are read: the Index. For
       another notebook that means opening it first — a page cannot be turned
       to from outside the book it is in. */
    acts.append(
      actRow(
        ICON.page,
        "Pages",
        () => {
          if (bk.archived) return toast(`${bk.name} is archived`);
          if (bk.id !== db.book) mutate(null, () => goBook(bk.id));
          closeSheet();
          goTo("index");
        },
        { k: String(pgs) }
      )
    );
    acts.append(actRow(ICON.books, "All notebooks", openBooks));
    b.append(acts);
  });
}

/* Clearing one notebook out, and the only thing in this app that throws lines
   away in bulk — so the only thing that asks twice. The first press swaps the
   notebook's sheet for this one rather than raising a `confirm`, because a
   confirm can only be agreed with, and what this moment actually calls for is
   the export: a thing to *do*, not a thing to say yes to. So the backup stands
   in the sheet directly above the delete, one press, with the sheet still open
   underneath it.
   A journal kept for a year is mostly things that are over, and the only cost
   of keeping them is its size — this is the one way to get that size back.
   What goes is settled and nothing else: every open line stays, the overdue
   included, and no page, group or notebook is touched, so none of the
   invariants below are in play. */
function openPurge(id) {
  const bk = db.books.find((x) => x.id === id);
  if (!bk) return;
  const gone = settledIn(bk.id);
  const all = db.entries.filter((e) => bookOf(e) === bk.id).length;
  /* The name typed into the sheet this one is replacing, saved on the way
     past — the same reason closeSheet commits before it closes. */
  commitSheet();
  openSheet((b) => {
    b.append(el("div", "s-title", "Clear settled lines"));
    b.append(
      el(
        "div",
        "s-sub",
        `${gone.length} of ${all} ${all === 1 ? "line" : "lines"} in ${bk.name} ` +
          `${gone.length === 1 ? "is" : "are"} done or struck out`
      )
    );
    b.append(
      el(
        "div",
        "s-sub s-shelf-note",
        "They go from every page of this notebook, the pages you have put away included. " +
          "Everything still open stays, overdue lines and all, and no page or group is touched. " +
          "Undo holds one step and a reload is past it — so take the file first."
      )
    );
    const acts = el("div", "s-acts");
    acts.append(
      actRow(ICON.down, "Export journal first", () => {
        writeExport();
        /* Said out loud because the next row is the irreversible one, and
           "has the backup actually happened" is the question standing between
           them. */
        note("Exported");
      })
    );
    acts.append(
      actRow(
        ICON.trash,
        `Clear ${gone.length} ${gone.length === 1 ? "line" : "lines"}`,
        () => {
          /* Taken by id off the list read when the sheet was built, so what
             goes is exactly what the sheet counted — not whatever happens to
             be settled by the time the row is pressed. */
          const ids = new Set(gone.map((e) => e.id));
          mutate(`Cleared ${gone.length} from ${bk.name}`, () => {
            db.entries = db.entries.filter((e) => !ids.has(e.id));
          });
          closeSheet();
        },
        { danger: true }
      )
    );
    // the way back, for a sheet whose other two rows both do something
    acts.append(actRow(ICON.undo, "Keep them", () => openBook(bk.id)));
    b.append(acts);
  });
}

/* ── pages ─────────────────────────────────────────────────────────── */

/* How many lines are on one page, of the one kind it is written in. Only the
   lines that live on a page are counted — an event is counted by the notebook
   that holds it, having no page to be on. */
/* What a notebook is finished with: every line ticked off or struck out,
   wherever in it they sit. The pages put away are counted too — one in the
   archive is still a page of this notebook, and its settled lines are exactly
   the weight the clearing below is for. Events count the same as tasks: a day
   that has been and gone is as over as a job that has been done. */
const settledIn = (book) => db.entries.filter((e) => bookOf(e) === book && !isLive(e));

const linesOn = (id, f) => {
  const pg = db.pages.find((p) => p.id === id);
  if (!pg) return 0;
  const t = typeOn(pg);
  return db.entries.filter((e) => e.type === t && pageOf(e) === id && f(e)).length;
};
const pageCount = (id) => linesOn(id, () => true);
/* And how many of them are still open, which is everything on the page you
   have not finished with: the number is read while you are choosing a page,
   and at that distance every line you have not dealt with counts the same.
   A finished or struck line is the only thing behind you, and that is what
   the number leaves out. It reads the same way on a page of questions, where
   nothing is ever finished: what is left is what the page still says. */
const pendingOn = (id) => linesOn(id, isLive);

/* Where one page of what is owed stands: every amount still counting on it,
   added up. The Index reads it beside the page's name; the page's own render
   sums as it goes instead, because it needs every step on the way as well as
   the end of it. A struck line is in neither, which is what striking it was
   for. */
const balanceOn = (id) =>
  sumOf(db.entries.filter((e) => e.type === "transaction" && isLive(e) && pageOf(e) === id));

/* What stands in the way of putting a page away: the work on it you have not
   finished with. A task you struck out is one you *have* finished with — you
   decided against it, which is an answer — so it blocks a page no more than a
   ticked one does. On a page of work this is the very number the Index prints
   beside the page, so the rule reads straight off the screen: a page with no
   number beside it can go.
   A page of questions has no work on it at all and so never has anything in
   the way. That is not an exception to the rule but the rule read honestly: an
   unanswered question is not an unfinished job, and waiting for every one of
   them to be answered would be waiting for the page to have nothing left to
   ask rather than nothing left to do. */
const openWorkOn = (id) =>
  db.entries.filter((e) => e.type === "task" && isLive(e) && pageOf(e) === id).length;

/* And whether it can go at all — the whole rule, in the one place that
   decides. Never the default page *of work*: a line that names no page lives
   there, so it has to stay somewhere you can read it, which is the same reason
   that page cannot be deleted while it is the last of the work. The default
   notes and q&a pages are free to go like any other of their kind, because
   nothing resolves to them by absence — and the alternative would strand a
   notebook holding exactly one page of notes, which is the default by having
   no rival and could then never be put away at all. And never while work on
   the page is still open, because a page you put away is one you have finished
   with, and the archive would otherwise be the second pile for the lines you
   are not getting to — which this journal does not have. The sheet asks this
   before it acts and `openWorkOn` again for the words, but the gate is here: a
   caller that forgets to ask still cannot get past it. */
const canArchive = (pg) => !!pg && !pg.archived && defPage(pg.book).id !== pg.id && !openWorkOn(pg.id);

/* Put a page away, and take it back out. The lines on it do not move and are
   not touched: this is a filter on the page list, exactly as archiving a
   notebook is a filter on the shelf, and it is why a page can step aside
   without being emptied first. Archiving the page you are reading moves you to
   the default one in the same change, because an archived page is the one page
   you cannot be standing on. */
function archivePage(id) {
  const pg = db.pages.find((x) => x.id === id);
  if (!canArchive(pg)) return;
  buzz(6);
  mutate(`Archived ${pg.name}`, () => {
    pg.archived = true;
    /* A default that has been put away is no default — the role falls to the
       next live page of its kind. Dropped here as well as in withPages so the
       answer does not depend on whether the journal has been reloaded since:
       otherwise restoring the page would hand the role back on one phone and
       not on the other. Only the notes and the q&a ever reach this; the
       default page of work cannot be archived at all. */
    delete pg.def;
    if (db.page === pg.id) db.page = defPage(pg.book).id;
  });
}

/* And back out again, which is only dropping the flag that hid it: a notebook
   has no ceiling on its pages, so coming back costs a restored page nothing
   and there is nothing here to turn it away. */
function restorePage(id) {
  const pg = db.pages.find((x) => x.id === id);
  if (!pg || !pg.archived) return;
  buzz(6);
  mutate(`Restored ${pg.name}`, () => delete pg.archived);
}

/* Make a page the default one. Every line that had no page of its own was
   on the old default by that very absence, so before the flag moves they are
   each written down where they already are — `putPage` then re-encodes the
   lot, which leaves the new default's lines absent and everyone else's
   explicit. Nothing moves; what changes is only which page the silence
   means. This is the one place an entry is rewritten by something other than
   an edit to that entry, and it is why: the alternative is a journal where
   choosing a default quietly empties one page into another. */
function setDefaultPage(id) {
  const pg = db.pages.find((x) => x.id === id);
  /* Never an archived page: the default is where a new line lands, and a line
     landing somewhere you cannot turn to is a line written out of sight. */
  const kind = pg && (pg.kind || null);
  if (!pg || pg.archived || defPage(pg.book, kind).id === id) return;
  buzz(6);
  mutate(`${pg.name} is the default page of ${kindWord(pg)}`, () => {
    /* Only a page of work has lines written down by absence, so only there is
       there anything to pin first. A note and a question always name their
       page, so moving their default moves nothing at all — it only changes
       where the next one lands, which is the whole of what was asked for. */
    const here = isWorkPage(pg)
      ? db.entries.filter((e) => e.type === "task" && bookOf(e) === pg.book)
      : [];
    const was = new Map(here.map((e) => [e.id, pageOf(e)]));
    /* Only the pages of this kind give the role up: the three defaults are
       three separate statements and a notebook holds all three at once. */
    pagesIn(pg.book).forEach((x) => (x.kind || null) === kind && delete x.def);
    pg.def = true;
    here.forEach((e) => putPage(e, was.get(e.id)));
  });
}

/* Put a page under a group, or take it out of the one it is under. The sheet
   closes on the way out, which commits any rename typed above it in the same
   breath — the two are one visit to the page. */
function setGroup(id, g) {
  mutate(null, () => {
    const live = db.pages.find((x) => x.id === id);
    if (!live) return;
    if (g) live.group = g;
    else delete live.group;
  });
  buzz(6);
  closeSheet();
  note(g || "No group");
}

/* A group is its name on the pages that carry it and nothing besides, so
   renaming one writes the new name onto each of them in a single change, and
   dissolving it takes the name off. The pages stay exactly where they are in
   the notebook either way — they never moved anywhere to be put back. */
function openGroup(name) {
  const book = db.book;
  const pgs = inGroup(book, name);
  if (!pgs.length) return;
  openSheet((b) => {
    b.append(el("div", "s-title", name));
    b.append(
      el("div", "s-sub", `${pgs.length} ${pgs.length === 1 ? "page" : "pages"} in ${bookName(book)}`)
    );

    const ta = el("input", "s-input s-bookname");
    ta.setAttribute("autocapitalize", "none"); // lower case by rule, as a page is
    ta.value = name;
    b.append(ta);
    onSheetClose = () => {
      const next = cleanPage(ta.value);
      if (!next || next === name) return;
      mutate(null, () => pagesIn(book).forEach((p) => p.group === name && (p.group = next)));
    };

    const acts = el("div", "s-acts");
    acts.append(
      actRow(ICON.undo, "Dissolve group", () => {
        onSheetClose = null;
        mutate(`Dissolved ${name}`, () =>
          pagesIn(book).forEach((p) => p.group === name && delete p.group)
        );
        closeSheet();
      })
    );
    b.append(acts);
  });
}

/* A new page, named in the Index's composer. You land on it: a page you just
   made is a page you want to be on, and the Journal is the only place a page
   can be written to. */
function addPage(bookId, name, kind) {
  const bk = db.books.find((x) => x.id === bookId) || curBook();
  const pg = newPage(bk.id, name, kind);
  mutate(null, () => db.pages.push(pg));
  buzz(7);
  goPage(pg.id);
  /* Turning to a page from anywhere but the Journal arrives as "Journal" — the
     page it is landing on. Here the page is the thing that just happened, so
     it has the last word. */
  note(pg.name);
}


/* One page: its name, and the two things only it can say — whether it is the
   default one, and whether it can go. */
function openPage(id) {
  const pg = db.pages.find((x) => x.id === id);
  if (!pg) return;
  /* The default *of this page's kind* — one to a notebook per kind, and a page
     is only ever in the running for its own. An archived page is in none of
     them, and may well be the last of its kind, so this has to survive there
     being no live page to find at all. A page about someone is in none of them
     either: `defPage` would hand back the first of them the way it does for
     any kind, but nothing in the app resolves to it, so saying it was the
     default would be naming a role that does not exist. */
  const first = hasDefault(pg) && defPage(pg.book, pg.kind || null)?.id === pg.id;
  const n = pageCount(pg.id);
  /* A page of questions can always go. A page of work can go while the notebook
     has another, for the reason the last page of all cannot: absence has to
     go on meaning a page a task can be read on. */
  const canGo =
    !isWorkPage(pg) || pg.archived || livePages(pg.book).filter(isWorkPage).length > 1;
  openSheet((b) => {
    b.append(el("div", "s-title", pg.name));
    b.append(
      el(
        "div",
        "s-sub",
        `${n} ${n === 1 ? "line" : "lines"} in ${bookName(pg.book)}` +
          (isNotesPage(pg) ? " · a page of notes" : "") +
          (isQuestionPage(pg) ? " · a page of questions" : "") +
          (isProfilePage(pg) ? " · a page about someone" : "") +
          (isIouPage(pg) ? " · a page of what is owed" : "") +
          (first ? " · the default page" : "")
      )
    );

    const ta = el("input", "s-input s-bookname");
    ta.setAttribute("autocapitalize", "none"); // lower case by rule, so the keyboard says so too
    ta.value = pg.name;
    b.append(ta);
    onSheetClose = () => {
      const name = cleanPage(ta.value);
      const live = db.pages.find((x) => x.id === id);
      if (!live || !name || name === live.name) return;
      mutate(null, () => (live.name = name));
    };

    const acts = el("div", "s-acts");
    if (pg.id !== db.page && !pg.archived) {
      acts.append(
        actRow(ICON.eye, "Open this page", () => {
          closeSheet();
          goPage(pg.id);
        })
      );
    }

    /* What the page holds — while it still holds nothing. A page of work and
       a page of questions are read by two different renders and written in two
       different kinds of line, so turning one that has lines on it into the
       other would not move them anywhere: it would simply stop showing them.
       An empty page has nothing to hide, and that is the one moment the
       choice is still open. Past it the subtitle above says which the page is
       and the way to the other kind is a new page.
       The default page is never offered it either, for the reason it is never
       offered to a page of questions: a task written down by absence has to have
       somewhere it can be read. */
    if (!n && !first) {
      acts.append(
        segRow(
          ICON.page,
          "Page of",
          [
            ["", "tasks"],
            ["notes", "notes"],
            ["qa", "q&a"],
            ["profile", "person"],
            ["iou", "iou"],
          ],
          pg.kind || "",
          (v) =>
            mutate(null, () => {
              const live = db.pages.find((x) => x.id === id);
              if (!live) return;
              if (v) live.kind = v;
              else delete live.kind;
            }),
          /* The five kinds take the width of the sheet rather than sitting at
             the end of a row: sized to their own words they ran off the edge
             at the larger text steps, and this is a choice you make once about
             a page, which is worth a line of its own anyway. */
          true
        )
      );
    }

    /* Which group the page sits under in the Index. Joining one is writing a
       name and leaving is deleting it, so there is no group to make first and
       none to tidy away after — the row that offers a new one is offering a
       word, not a record. It lives here because a page's name, its group and
       its delete are one thought, and page handling belongs in one place. */
    acts.append(el("div", "sep", "Group"));
    if (pg.group) acts.append(actRow(ICON.undo, "No group", () => setGroup(pg.id, null)));
    groupsIn(pg.book)
      .filter((g) => g !== pg.group)
      .forEach((g) => acts.append(actRow(ICON.page, g, () => setGroup(pg.id, g))));
    acts.append(
      actRow(ICON.plus, "New group", () => {
        const g = cleanPage(prompt("Name the group"));
        if (g) setGroup(pg.id, g);
      })
    );

    /* The default page of this kind: where a line of it lands when nothing
       else says where to put it, and — for the work — where the notebook
       opens. Offered on every page but the one that already is it, which says
       so in the subtitle above instead, and never on an archived one, which is
       the page you cannot turn to. The heading carries the kind, because with
       three of these "Default page" no longer says which; the row stays short
       enough for a thumb. */
    /* And never a page about someone, or a page of what is owed — see
       hasDefault. The other three kinds have one because a line of that kind
       can arrive with nowhere to go: a task naming no page, a note or a
       question carried off a page that cannot hold it. Nothing ever lands on
       either of those two by absence — what you noticed about someone is
       written on that person's page or not at all, and an amount on the page
       of the person it passed between — so the flag would be one you could
       set and watch decide nothing. */
    if (!first && !pg.archived && hasDefault(pg)) {
      acts.append(el("div", "sep", `Default page of ${kindWord(pg)}`));
      acts.append(
        actRow(ICON.page, `Make ${pg.name} the default`, () => {
          setDefaultPage(pg.id);
          closeSheet();
        })
      );
    }

    /* Putting the page away, which is the gentler sibling of the delete below:
       the lines stay, and the page comes back whole. The row is offered even
       when the page cannot go yet, and says what is in the way when you press
       it — hiding it would have left you to work out the rule for yourself,
       and the rule is the point. The default page of work is offered nothing,
       for the reason it is offered no delete: a line that names no page lives
       there. The other two defaults are offered it like any page of their
       kind, and give the role up as they go. */
    if (pg.archived) {
      acts.append(el("div", "sep", "Archived"));
      acts.append(
        actRow(ICON.undo, "Restore page", () => {
          restorePage(pg.id);
          closeSheet();
        })
      );
    } else if (!(first && isWorkPage(pg))) {
      acts.append(
        actRow(ICON.archive, "Archive page", () => {
          const left = openWorkOn(pg.id);
          if (left)
            return toast(
              `${left} ${left === 1 ? "task is" : "tasks are"} still open on ${pg.name}`
            );
          archivePage(pg.id);
          closeSheet();
        })
      );
    }

    /* Any page can go, the default one included — the first of the pages
       left takes the role, since the flag goes with the page that carried
       it, and the lines that were on it go with it the same way a
       notebook's do. The one page a notebook cannot be without is its last:
       delete that and there would be nowhere for the next line to land. */
    if (canGo) {
      acts.append(
        actRow(
          ICON.trash,
          "Delete page",
          () => {
            /* The role goes to the first page of the same kind left, which
               is what defPage will pick once this one is gone — and to nothing
               at all when this was the last of its kind, which only the notes
               and the q&a can be, so there is then no sentence to print. */
            const next = first
              ? livePages(pg.book).find((x) => x.id !== pg.id && (x.kind || null) === (pg.kind || null))
                  ?.name
              : null;
            if (
              !confirm(
                `Delete ${pg.name} and its ${n} ${n === 1 ? "line" : "lines"}?` +
                  (next ? `\n\n${next} becomes the default page of ${kindWord(pg)}.` : "")
              )
            )
              return;
            onSheetClose = null;
            mutate(`Deleted ${pg.name}`, () => {
              /* The entries first: pageOf reads the list the next line
                 shortens, and on the default page it is what resolves every
                 line that carries no page of its own. */
              db.entries = db.entries.filter((e) => !(e.type !== "event" && pageOf(e) === pg.id));
              db.pages = db.pages.filter((x) => x.id !== pg.id);
              /* A line explicitly on the page that has just become the
                 default drops the field, so "absent means the default one"
                 stays the only way a default page is written down. */
              const def = defPage(pg.book);
              db.entries.forEach((e) => {
                if (e.page === def.id) delete e.page;
              });
              withPages(db);
            });
            closeSheet();
          },
          { danger: true }
        )
      );
    }

    acts.append(
      actRow(ICON.page, "All pages", () => {
        if (pg.book !== db.book) mutate(null, () => goBook(pg.book));
        closeSheet();
        goTo("index");
      })
    );
    b.append(acts);
  });
}

/* ── search ────────────────────────────────────────────────────────── */

/* Across every notebook and every page, not just the one you are on: you
   search because you cannot remember where a line is, and which notebook and
   which page are part of what you forgot. A hit switches to whichever page,
   notebook and page of it holds the line. */
function openSearch() {
  openSheet((b) => {
    b.append(el("div", "s-title", "Search"));
    const q = el("input", "s-search");
    q.type = "search";
    q.placeholder = "a word in a line or its notes";
    q.enterKeyHint = "search";
    /* The press that runs the search, and the only thing that does. It is the
       composer's send button wearing a tick, because it answers the same
       question that one does — what you typed is ready, take it — and the app
       should not have two shapes for that. It lights while the field holds a
       word the list below has not answered yet and goes quiet the moment it
       has, which is also how it says there is something here to press. */
    const go = el("button", "send", ICON.check);
    go.type = "button";
    go.setAttribute("aria-label", "Search");
    const row = el("div", "s-searchrow");
    row.append(q, go);
    b.append(row);
    const out = el("div", "s-acts");
    b.append(out);

    /* The word the list below is answering, so the tick can say whether the
       field has moved on from it. */
    let shown = null;
    const run = () => {
      const term = q.value.trim().toLowerCase();
      shown = term;
      go.classList.remove("armed");
      out.textContent = "";
      if (term.length < 2) return;
      const hits = db.entries
        .filter(
          (e) =>
            e.text.toLowerCase().includes(term) ||
            (e.notes || "").toLowerCase().includes(term) ||
            (e.answer || "").toLowerCase().includes(term) ||
            /* A name counts as a word in the line. Searching a person is how
               you find what you are waiting on them for when you have not got
               a page open to look at, and the hit prints the name at the head
               of its words the way the row does, so a match here is a match
               you can see. */
            (e.who || "").toLowerCase().includes(term)
        )
        .sort((a, b2) => b2.created - a.created)
        .slice(0, 40);
      if (!hits.length) {
        out.append(el("div", "s-sub", "Nothing matches."));
        return;
      }
      hits.forEach((e) => {
        const hit = el("button", "hit");
        hit.append(bwrap(bulletClass(e)));
        const body = el("div", "h-t");
        const line = el("div", null, mark(e.text, term));
        body.append(line);
        /* The second line of a hit, which is the row's own second line under
           another name — so it says the same things in the same order. Every
           piece is escaped on its own and joined as HTML rather than escaped
           once at the end, because the name has to be able to carry a
           `<mark>`: you searched a person, and a hit with nothing lit in it
           reads as a hit on nothing. */
        const where = [
          e.who ? mark(e.who, term) : null,
          /* An amount leads with the figure. It is half of what the line says
             — "dinner" on its own is not the line you were looking for — and
             the hit has no column to print it in the way its own page does. */
          e.type === "transaction" ? safeHtml(signed(amountOf(e))) : null,
          /* An amount is read under the day it changed hands on its own page,
             so that is the day the hit prints too — the day it was typed is
             not the day the line is about. */
          safeHtml(
            e.type === "event"
              ? dayLabel(e.date)
              : e.type === "transaction"
                ? dayLabel(amountDay(e))
                : e.due
                  ? dayLabel(e.due)
                  : writtenLabel(e.created)
          ),
          bookOf(e) !== db.book ? safeHtml(bookName(bookOf(e))) : null,
          e.type !== "event" && pageOf(e) !== db.page ? safeHtml(pageName(pageOf(e))) : null,
        ]
          .filter(Boolean)
          /* A hit's own line keeps the middot, where a row's uses the gap: a
             row has the width of the page to spread four facts over and this
             is one line of a list of forty, read at a glance and sized to
             fit. */
          .join(" · ");
        body.append(el("div", "h-d", where));
        /* An answer that matched is shown under the question, the way a note
           that matched is — you searched for a thing you half remember, and
           half the time what you half remember is the answer rather than the
           question you filed it under. */
        if (e.answer && e.answer.toLowerCase().includes(term)) {
          const a = el("div", "h-n", ICON.check);
          a.append(el("span", null, mark(snippet(e.answer, term), term)));
          body.append(a);
        }
        if (e.notes && e.notes.toLowerCase().includes(term)) {
          const n = el("div", "h-n", ICON.notes);
          n.append(el("span", null, mark(snippet(e.notes, term), term)));
          body.append(n);
        }
        hit.append(body);
        hit.onclick = () => turnTo(e.id);
        out.append(hit);
      });
    };
    /* Typing never searches. A word on its way to being typed matches lines
       nobody asked for — "me" and "mee" both find things on the way to
       "meeting" — and a list that rewrites itself under your thumb while you
       are still spelling the word is a list you cannot read. So the field
       holds what you type and the search waits to be asked for, which is the
       job the tick does; all typing settles is whether the tick is lit. */
    q.addEventListener("input", () => {
      const term = q.value.trim().toLowerCase();
      /* Back to the word the list is already answering — a letter typed and
         taken back, a space on the end. Nothing left to ask for, so the tick
         goes out again. */
      if (term === shown) return void go.classList.remove("armed");
      /* Too short to search on, and the hits for the longer word that was
         there go with it rather than standing under a field that no longer
         says what they matched — the one thing typing clears by itself, so
         that a dark tick always means the list below answers the field.
         Nothing to press for either, so dark is what it stays. */
      if (term.length < 2) return run();
      go.classList.add("armed");
    });
    /* The tick, and the two presses that say the same thing: Enter, which is
       the tick under a thumb that is already on the keyboard, and the field's
       own clear button, which hands back an empty field — a search for
       nothing, and the list goes. */
    go.onclick = run;
    q.addEventListener("search", run);
    q.addEventListener("keydown", (e) => {
      if (e.key === "Enter") run();
    });
    setTimeout(() => q.focus(), 120);
  });
}

const mark = (s, term) => {
  const i = s.toLowerCase().indexOf(term);
  if (i < 0) return safeHtml(s);
  return (
    safeHtml(s.slice(0, i)) +
    "<mark>" +
    safeHtml(s.slice(i, i + term.length)) +
    "</mark>" +
    safeHtml(s.slice(i + term.length))
  );
};

/* The words around a match inside a note, so a hit never reads as a false
   positive. */
function snippet(s, term) {
  const i = s.toLowerCase().indexOf(term);
  if (i < 0) return s.slice(0, 90);
  const from = Math.max(0, i - 36);
  const out = s.slice(from, i + term.length + 54).replace(/\s+/g, " ");
  return (from > 0 ? "…" : "") + out + (i + term.length + 54 < s.length ? "…" : "");
}

/* ── export / import ───────────────────────────────────────────────── */

/* The file itself, with none of the sheet behaviour attached. Split out for
   the backup row inside the purge sheet, which wants the download without
   losing the sheet it was offered from — the whole point of it there is the
   step you take immediately afterwards. */
const download = (name, text) => {
  const blob = new Blob([text], { type: "application/json" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
function writeExport() {
  download(`bujo-${TODAY()}.json`, JSON.stringify(db, null, 2));
}
/* The sealed file is the envelope exactly as it sits in `localStorage`, so
   this is a copy and not a second encryption — the journal was already sealed,
   by the last `seal()`. The envelope carries its own salt, wrapped key and
   ivs, and that is what makes the file a backup rather than a dump of this
   browser: it opens anywhere, given the passphrase this device had when the
   file was taken. `.enc.json` in the name because the two files are otherwise
   indistinguishable from the outside, and a backup you cannot identify by
   sight is a bad one. */
function writeSealed() {
  const env = readEnvelope();
  if (!env) return note("This journal isn't encrypted");
  download(`bujo-${TODAY()}.enc.json`, JSON.stringify(env));
}
function exportJson() {
  writeExport();
  closeSheet();
}
function exportSealed() {
  writeSealed();
  closeSheet();
}

function importJson() {
  const f = el("input");
  f.type = "file";
  f.accept = "application/json,.json";
  f.onchange = () => {
    const file = f.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const next = JSON.parse(r.result);
        /* A sealed file says so in the clear and says nothing else, so it
           takes the long way round: one sheet to ask for its passphrase, and
           then the same adoption as any other file. */
        if (next && next.enc === 1 && next.ct) return askSealed(next);
        if (!next || !Array.isArray(next.entries)) throw 0;
        takeImport(next);
      } catch {
        toast("That file isn't a journal");
      }
    };
    r.readAsText(file);
  };
  f.click();
}

/* What becomes of a journal once it is in hand, whichever way it arrived —
   plain from the file, or decrypted out of an envelope. Both go through
   `normalise`, so an imported journal meets every invariant the loaded one
   does and the two paths cannot drift. */
function takeImport(next) {
  /* A file from the dated app is still your journal: run it through the
     same one-time migration rather than refusing it. */
  const adopted = next.v === 2 ? normalise(next) : migrateV1(next);
  if (!confirm(`Replace this journal with ${adopted.entries.length} imported lines?`)) return;
  db = adopted;
  // the device's own settings survive an import of someone else's file
  db.theme = ["auto", "light", "dark"].includes(next.theme) ? next.theme : db.theme;
  save();
  applyTheme();
  applyText();
  applyWake();
  closeSheet();
  render();
  toast(`Imported ${db.entries.length} lines`);
}

/* The passphrase a *file* wants is the one the device that exported it uses,
   which need not be this device's — each one seals with a key of its own, and
   an import re-seals under the local passphrase on the next save. That is
   worth a sentence on the sheet, because the question is otherwise ambiguous
   in the one direction that wastes your time: typing this phone's passphrase
   into a file from the laptop fails in a way that looks like a lost backup.
   A sheet rather than `prompt`, which cannot mask what it is given and which
   iOS draws badly — and the same masked field as the lock screen, down to the
   out-of-sight account name, so the Keychain will fill this too. */
function askSealed(env) {
  if (!vault.can) return toast("An encrypted file needs the https address");
  commitSheet();
  openSheet((b) => {
    b.append(el("div", "s-title", "Import an encrypted journal"));
    b.append(
      el(
        "div",
        "s-sub",
        "Enter the passphrase of the device this file came from. This journal keeps its own."
      )
    );
    const row = el("div", "s-act", ICON.lock);
    row.append(el("span", null, "Passphrase"));
    const who = el("input", "vault-user");
    who.type = "text";
    who.name = "username";
    who.autocomplete = "username";
    who.value = "bujo";
    who.tabIndex = -1;
    const pf = el("input", "s-field");
    pf.type = "password";
    pf.autocomplete = "current-password";
    row.append(who, pf);
    const msg = el("div", "s-sub s-shelf-note");
    const acts = el("div", "s-acts");
    acts.append(row);
    /* Disabled while it works: deriving the key is 600k rounds of PBKDF2 and
       takes long enough on a phone for a second tap to land on a sheet that
       looks idle. */
    const go = actRow(ICON.up, "Open it", async () => {
      msg.textContent = "";
      if (!pf.value) return void pf.focus();
      go.disabled = true;
      let got = null;
      try {
        got = await readSealed(env, pf.value);
      } catch {
        msg.textContent = "That passphrase doesn't open it.";
      }
      go.disabled = false;
      if (!got) return;
      if (!Array.isArray(got.entries)) return void (msg.textContent = "That file isn't a journal.");
      takeImport(got);
    });
    acts.append(go);
    b.append(acts, msg);
    setTimeout(() => pf.focus(), 120);
  });
}

/* ── theme ─────────────────────────────────────────────────────────── */

/* Text size. Every type size in the stylesheet is rem, so this one number
   moves the whole app together — list, header, sheets and all. */
function applyText() {
  document.documentElement.style.setProperty("--fs", String(db.text || 1));
}

/* Hold the screen awake while the journal is open, if you have asked for it.
   Off by default and deliberately so: a notebook gets left face-up on a desk,
   and a screen that never slept there would make the app worse on the one
   device it is written for. On is for the afternoon you are working off the
   page rather than at it.
   The lock is handed back by the system every time the page is hidden, and it
   cannot be taken while it is hidden — so taking it is not a thing you do once
   at startup. It runs again on the way back, from the same visibilitychange
   that redraws across midnight.
   A lock we are holding can stop being held in two ways, which is why this
   asks the sentinel rather than trusting the variable: the page goes away, and
   the release event clears it — or the system quietly takes it back, which is
   what Low Power Mode on an iPhone does, and there the event is not something
   to lean on. `released` is the one answer that is always true, so a sentinel
   reporting itself released counts as no lock at all and the next call asks
   for a fresh one. Holding a stale sentinel is the worse bug of the two: it
   reads as “already awake” forever and nothing ever asks again.
   A request can also be refused outright. That is survivable and the setting
   stays on, but it is no longer silent: a switch reading Stay on over a screen
   that keeps sleeping is the one failure you cannot see from inside the app,
   so a refusal you asked for says so. A refusal nobody asked for — on the way
   back from the lock screen, before the page has been touched — waits for the
   next tap instead, which is a fresh chance and costs nothing. */
let wakeLock = null;
let wakeRetry = false;
async function applyWake(announce = false) {
  /* Undefined on an insecure origin as well as an old browser, which is how
     the LAN dev server behaves — the same boundary that keeps Add to Home
     Screen and the service worker off it. */
  if (!navigator.wakeLock) return;
  if (wakeLock && wakeLock.released) wakeLock = null;
  if (!db.awake) {
    if (wakeLock) {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
    return;
  }
  if (wakeLock || document.hidden) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => {
      wakeLock = null;
      armWake();
    });
  } catch {
    armWake();
    if (announce) toast("Couldn't hold the screen on", false);
  }
}

/* The retry is worth nothing if it fires faster than the reason for the
   refusal goes away, so it waits for a tap: one listener, dropped once it has
   fired. Our own release() lands here too, which is what the setting check is
   for — turning the switch off must not re-arm it. */
function armWake() {
  if (wakeRetry || !db.awake) return;
  wakeRetry = true;
  document.addEventListener(
    "pointerdown",
    () => {
      wakeRetry = false;
      applyWake();
    },
    { once: true }
  );
}

function applyTheme() {
  const t = db.theme || "auto";
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.setAttribute("data-theme", t);
}

/* ── the timer ─────────────────────────────────────────────────────── */

/* An interval to work in, and nothing else: you pick how long and it tells you
   when that is up. There are no breaks, long or short, and no count of how
   many you have sat through — a break is a thing you take rather than a thing
   an app grants you, and a tally of them is a second journal nobody asked to
   keep. So the whole of it is one number and one end.
   It is not journal content: it writes no line, touches no page and leaves
   nothing behind, which is why starting one is not a `mutate` and Undo has
   never heard of it. It lives in `db` beside the theme and the text size
   because those are the other things that describe this screen rather than
   this journal, and because an interval has to outlive a reload — on a phone
   the page is thrown away the moment you look at something else, and a timer
   that could not survive that would be a timer you could only have by
   watching it. */
const TIMER_MINS = [15, 25, 45];

/* Minutes and seconds, which is the one place in the app that prints a clock
   rather than a date — the rule about absolute days is about when a line means
   something, and this is a length rather than a moment. No leading zero on the
   minutes: it is read as a countdown, and `05:00` is a timetable. */
const clockText = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/* The chime, made rather than loaded: two notes on an oscillator cost no file,
   so the app stays four source files with nothing to fetch, and work offline
   on the first run like everything else here.
   The context is built on the press that starts the interval and kept for the
   life of the page, because iOS will only let one be unlocked inside a gesture
   — built half an hour later, when the interval is up, it would be born
   suspended and the chime would never sound. Everything about it is
   best-effort: there is no audio on an old browser, none behind a mute switch,
   and none at all while the page is frozen. That is why the chime is never the
   only thing that says the interval is up — the toast says it too, and the
   figure beside the date has gone. */
let chimeCtx = null;
function chimeReady() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    chimeCtx = chimeCtx || new Ctx();
    if (chimeCtx.state === "suspended") chimeCtx.resume().catch(() => {});
    return chimeCtx;
  } catch {
    return null;
  }
}
function chime() {
  const ctx = chimeReady();
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + 0.02;
    /* Two notes a fourth apart and falling, which is a sound that stops rather
       than one that asks for attention. An alarm would be the wrong shape: the
       interval ending is good news. */
    [880, 659.25].forEach((hz, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const at = t0 + i * 0.24;
      o.type = "sine";
      o.frequency.value = hz;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.18, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.44);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + 0.46);
    });
  } catch {}
}

/* Start one, or stop the one running — the menu's row is a segment with `off`
   at its head, so both are the same press and there is no second control to
   find. Picking a length while one is already running starts that length
   over, which is the only thing it could sensibly mean — and the record is
   written whole rather than edited, so a length picked while one is held comes
   back running rather than inheriting the hold. */
function setTimer(mins) {
  if (mins) {
    db.timer = { mins, end: Date.now() + mins * 60000 };
    chimeReady(); // unlocked here, inside the press, or it is never unlocked
  } else delete db.timer;
  save();
  armTimer();
  paintTimer();
  buzz(5);
}

/* Hold the interval where it stands, or let it go on — the figure beside the
   date is the press, because a control that only makes sense while one is
   running wants to live exactly as long as the thing it acts on, and that is
   the one piece of the header that comes and goes with it. It is why the
   figure no longer opens the menu: that was a second door to the ⋯ button
   eight pixels along, where this is the only door there is to the one thing
   you want of a running clock without changing what you set.
   What is held is the *remaining time*, which is the single departure from
   storing an absolute end and the reason the two fields are exclusive — a held
   clock has no moment it arrives at, so there is nothing truthful to put in
   `end` until it is let go. Letting it go sets the end from the clock again,
   so the figure cannot have drifted while it sat. Stopping is still the
   menu's `off`: holding an interval is not ending one, and nothing here
   touches the length you set. */
function holdTimer() {
  const tm = db.timer;
  if (!tm) return;
  if (tm.left != null) {
    tm.end = Date.now() + tm.left;
    delete tm.left;
    chimeReady(); // a press like any other, and the last chance to unlock it
  } else {
    tm.left = Math.max(0, tm.end - Date.now());
    delete tm.end;
  }
  save();
  armTimer();
  paintTimer();
  buzz(5);
}

/* The interval is up. It ends itself: there is nothing to settle and nothing
   to carry forward, so the record of it goes and what is left is the three
   ways of saying so — the chime, the buzz on a phone that has one, and the
   words. Idempotent by construction, because the first thing it does is drop
   the thing that got it called. */
function endTimer() {
  const { mins } = db.timer;
  delete db.timer;
  save();
  armTimer();
  $("#stampTimer").hidden = true;
  chime();
  buzz([90, 70, 90]);
  toast(`${mins} minutes up`, false);
}

/* Paint the figure beside the date, and notice when it has reached nought.
   This is the one thing on screen that redraws without a render: `render()` is
   a full redraw from `db` and `S` and running one of those every second would
   restart every animation on the page and fight the drag. */
function paintTimer() {
  const btn = $("#stampTimer");
  const tm = db.timer;
  if (!tm) return void (btn.hidden = true);
  /* A held one reads its figure straight off the record, which is the whole of
     the difference: there is no clock to subtract from, so the same text node
     simply stops changing. It is never up, either — nought can only be reached
     by a clock that is running, so the end is not asked about here. */
  const held = tm.left != null;
  const left = held ? tm.left : tm.end - Date.now();
  if (!held && left <= 0) return endTimer();
  btn.hidden = false;
  /* The pill is the only thing that says which this is. A figure that has
     stopped is not a cue you can see without watching it for a second, so the
     fill comes off and leaves the shape as an outline of itself — the same
     figure, held rather than running. */
  btn.classList.toggle("is-held", held);
  btn.setAttribute("aria-label", held ? "Resume timer" : "Pause timer");
  const out = $("#stampTimerLeft");
  const txt = clockText(left);
  if (out.textContent !== txt) out.textContent = txt;
}

/* One interval, running only while there is something to count — which a held
   one is not, so the tick goes with the hold and comes back with it. Twice a
   second rather than once, so the figure never appears to skip a second — the
   write is skipped when nothing changed, so the second tick costs a
   subtraction. */
let timerTick = null;
function armTimer() {
  const run = !!db.timer && db.timer.left == null;
  if (run === !!timerTick) return;
  if (timerTick) {
    clearInterval(timerTick);
    timerTick = null;
  } else timerTick = setInterval(paintTimer, 500);
}

/* ── wiring ────────────────────────────────────────────────────────── */

/* Every way of changing page comes through here — the tabs, the date, the
   header swipe and the arrow keys — so the slide always runs the way VIEWS is
   laid out. */
function goTo(view) {
  if (!VIEWS.includes(view) || view === db.view) return;
  const back = VIEWS.indexOf(view) < VIEWS.indexOf(db.view);
  db.view = view;
  save();
  buzz(6);
  render();
  /* The tabs are icons, so the page says its own name on arrival and then
     gets out of the way — the header keeps the width instead. On the page that
     belongs to no notebook the name is the reading you left it on, which is
     the one it comes back showing: the lens keeps its setting for the session
     exactly as the Index's kind does, and only tapping the date puts it back
     on the day. */
  note(view === "today" ? curLens().name : VIEW_NAME[view]);
  slide(back);
  $("#page").scrollTop = 0;
}
const stepView = (d) => goTo(VIEWS[VIEWS.indexOf(db.view) + d]);

/* The list slides in from the side you came from — the same motion whether you
   changed which of the three pages you are on or which page of the notebook. */
function slide(back) {
  const list = $("#list");
  list.classList.remove("slide-l", "slide-r");
  void list.offsetWidth; // restart the animation
  list.classList.add(back ? "slide-r" : "slide-l");
}

/* Turn to a page of a notebook. It carries its notebook with it, so a page
   picked from somewhere else's sheet also switches which journal you are in,
   and it lands you on the Journal — a page of a notebook is a Journal page,
   and the Journal is the only view that reads one page at a time. */
function goPage(id) {
  const pg = db.pages.find((x) => x.id === id);
  if (!pg || (pg.id === db.page && db.view === "journal")) return;
  // put away, and read through its sheet — the same answer an archived notebook gives
  if (pg.archived) return toast(`${pg.name} is archived`);
  const here = livePages(db.book);
  const back =
    pg.book === db.book &&
    livePages(pg.book).findIndex((x) => x.id === pg.id) < here.findIndex((x) => x.id === db.page);
  db.book = pg.book;
  db.page = pg.id;
  save();
  buzz(6);
  if (db.view !== "journal") return goTo("journal");
  render();
  note(pg.name);
  slide(back);
  $("#page").scrollTop = 0;
}

$("#tabs").onclick = (ev) => {
  const b = ev.target.closest(".tab");
  if (b) goTo(b.dataset.view);
};

/* Tap the day and you get the day. The tabs switch which page of the notebook
   you are reading; this one leaves the notebook behind entirely, which is why
   it is the date that carries it and not a fourth tab up there. */
$("#todayBtn").onclick = () => {
  /* Tap the day and you get the day — including when you are already standing
     on the page but reading one of its other four. The lens goes back to the
     day first, so the date is never a tap that lands you on something that is
     not today. */
  const was = S.lens;
  S.lens = "today";
  if (!isLensView()) return goTo("today");
  if (was === "today") return;
  buzz(6);
  render();
  note(LENS.today.name);
  slide(true);
  $("#page").scrollTop = 0;
};

/* The figure by the date holds the interval and lets it go again. It opened
   the menu once, which was the shorter walk to `off` — but the menu is eight
   pixels along under the ⋯, so that press only ever saved one, and the thing
   you actually want of a clock mid-work is to stop it counting for a minute
   without losing the length you set. Setting and stopping stay in the menu,
   where everything you choose lives; this is the one press that is about the
   interval already running, and it is on the only part of the header that
   comes and goes with one. */
$("#stampTimer").onclick = holdTimer;

/* The pen beside it, on the day only. */
$("#stampAdd").onclick = openDayTask;

$("#bookBtn").onclick = openBooks;
$("#menuBtn").onclick = openMenu;
longPress($("#bookBtn"), () => openBook(db.book));

$("#page").addEventListener(
  "scroll",
  () => $("#head").classList.toggle("stuck", $("#page").scrollTop > 4),
  { passive: true }
);

/* The header swipes between the pages, one step at a time, in tab order. */
{
  const head = $("#head");
  let x0 = null;
  head.addEventListener("pointerdown", (e) => (x0 = e.clientX), { passive: true });
  head.addEventListener(
    "pointerup",
    (e) => {
      if (x0 == null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) < 50) return;
      stepView(dx < 0 ? 1 : -1);
    },
    { passive: true }
  );
}

document.addEventListener("keydown", (e) => {
  if (e.target.matches("input, textarea")) {
    if (e.key === "Escape") e.target.blur();
    return;
  }
  if (e.key === "Escape") closeSheet();
  else if (e.key === "ArrowLeft") stepView(-1);
  else if (e.key === "ArrowRight") stepView(1);
  else if (e.key === "/") {
    e.preventDefault();
    input.focus();
  } else if (e.key === "f") openSearch();
});

/* The page may have been open across midnight — the date stamp and the
   Calendar's marker for the current day both go stale, so redraw on return.
   Both ways of the switch touch the vault's clock, which is what makes the
   hour one of being away rather than one of being open: going away is when
   it starts running, and coming back is when it starts again.
   The redraw is also how an interval that ran out while the screen was off is
   noticed: a frozen page keeps no interval running, so the chime is late by
   however long the phone was face down, and the first look is when it is
   told. That is the honest answer rather than a fixed one — nothing here can
   wake a page that has been put to sleep, and Screen → Stay on is what keeps
   it awake enough to chime on the minute. */
document.addEventListener("visibilitychange", () => {
  if (!vault.ready) return;
  touchKey();
  if (!document.hidden) {
    render();
    applyWake(); // the lock was handed back while we were away
  }
});

function start() {
  vault.ready = true;
  applyTheme();
  applyText();
  applyWake();
  armTimer(); // nothing to arm unless the journal came back holding one
  render();
}

/* The gate. A sealed journal asks for the passphrase; an open one on a device
   that can seal is asked to choose one (its lines are sealed as soon as it
   does, so nothing is left readable beside the envelope). Where there is no
   WebCrypto the journal opens as it always did. */
async function vaultGate() {
  const env = readEnvelope();
  if (!vault.can) {
    if (env)
      return vaultScreen(
        "Needs a secure page",
        "This journal is encrypted. Open bujo from its https address, or localhost, to read it.",
      );
    return start();
  }
  if (env) {
    const again = await recallKey(env);
    if (again) {
      db = normalise(again);
      return start();
    }
    vaultScreen("bujo is locked", "Enter your passphrase.", async (pass) => {
      db = normalise(await vaultOpen(env, pass));
      start();
    });
  } else {
    vaultScreen(
      "Choose a passphrase",
      "Your journal is encrypted with a key made on this device, locked by this passphrase. There is no way to recover it: forget it and the journal is gone.",
      async (pass) => {
        await vaultCreate(pass);
        await seal();
        start();
      },
      true,
    );
  }
}
function vaultScreen(title, blurb, go, confirmIt) {
  const wrap = el("div", "vault");
  wrap.append(el("h1", "", safeHtml(title)), el("p", "", safeHtml(blurb)));
  document.body.append(wrap);
  if (!go) return;
  const form = el("form");
  const mk = (ph, ac) => {
    const i = el("input");
    i.type = "password";
    i.placeholder = ph;
    i.autocomplete = ac;
    return i;
  };
  const p1 = mk("Passphrase", confirmIt ? "new-password" : "current-password");
  const p2 = confirmIt ? mk("Again", "new-password") : null;
  /* An account the form never shows. iOS offers to save a passphrase, and
     later to fill it behind a glance at your face, only when it can see
     something to file it under — and a journal that has no login had nothing
     to offer. So the form carries a name out of sight. It is a fixed word and
     not a secret: it is the label on the Keychain entry, not a second thing
     to remember, and there has only ever been one user per device.
     Off-screen rather than `display:none`, which password managers skip, and
     out of the tab order so the one real field is still the first thing a
     thumb lands on. */
  const who = el("input", "vault-user");
  who.type = "text";
  who.name = "username";
  who.autocomplete = "username";
  who.value = "bujo";
  who.tabIndex = -1;
  const msg = el("div", "vault-msg");
  const label = confirmIt ? "Encrypt" : "Unlock";
  const btn = el("button", "", label);
  btn.type = "submit";
  form.append(who, p1, ...(p2 ? [p2] : []), msg, btn);
  form.onsubmit = async (ev) => {
    ev.preventDefault();
    msg.textContent = "";
    if (confirmIt && p1.value.length < 8) return void (msg.textContent = "Use at least 8 characters.");
    if (confirmIt && p1.value !== p2.value) return void (msg.textContent = "The two don't match.");
    btn.disabled = true;
    btn.textContent = "…";
    try {
      await go(p1.value);
      wrap.remove();
    } catch {
      msg.textContent = confirmIt ? "Couldn't encrypt." : "That passphrase doesn't open it.";
      btn.disabled = false;
      btn.textContent = label;
    }
  };
  wrap.append(form);
  /* The build, down here as well as in the menu footer. The footer is behind
     the lock, which is no use at all when the question is whether the phone
     is running the build you just deployed or a cached one — and the lock
     screen is exactly where that question gets asked. */
  wrap.append(el("div", "vault-v", VERSION_LABEL));
  p1.focus();
}
vaultGate().catch((e) => crash("Couldn't open the journal", e));

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

/* Portrait is the only shape this layout is drawn for. The manifest asks for it
   at install time; this asks again at runtime, which is what actually holds on
   Android when the app is launched standalone. Safari has no lock() to call —
   there the .rotate cover in index.html is the whole answer. */
try {
  screen.orientation?.lock?.("portrait")?.catch(() => {});
} catch {}

/* And where neither lands, the .rotate cover reads the shape of the viewport
   instead — which is a guess, because a phone held sideways is not the only
   thing that makes a viewport short and wide. The Android keyboard is the
   other, and a cover that fires on it hides the field you are typing in. So
   the device's own answer, where it has one, is written on the root for the
   cover to defer to: absent means no answer rather than a sideways one, which
   is the only way an older Safari keeps the behaviour it had. */
function markUpright() {
  const t = screen.orientation?.type;
  if (t) document.documentElement.toggleAttribute("data-upright", t.startsWith("portrait"));
}
markUpright();
screen.orientation?.addEventListener?.("change", markUpright);
