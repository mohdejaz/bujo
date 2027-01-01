# bujo

A touch-first bullet journal in four pages. **Today** gathers what this day
holds, from every notebook at once — and the same page reads three other ways,
showing what is **late**, what is **starred** and what is **coming**; tasks sit
on a page of the **Journal** and
may carry a due date and a day to be reminded on; events have a date and live
on the **Calendar**; the
**Index** lists the pages of the notebook and turns to any of them. A page of
the notebook can also be a **page of notes**, for the things you want to keep
rather than do, a **page about one person**, where what you have noticed about
them is filed under the day you noticed it, or a **page of IOU**, where the
amounts that have passed between you and someone add up to what is owed.
Switching between the four is the only navigation there is.

No build step, no dependencies, no account. The journal lives in
`localStorage` on the device.

| Today | Journal | Calendar | Index | A line, opened |
| :-: | :-: | :-: | :-: | :-: |
| ![Today: an event that falls on it, then what is new, due or starred, each line naming the notebook and page it lives on](../docs/screens/today.png) | ![The Journal: the page it is reading named beside the date, today's event at the head, then every open task by deadline, with the Done fold and its days at the foot](../docs/screens/journal.png) | ![The Calendar: events under the day they fall on, reading back from the furthest](../docs/screens/calendar.png) | ![The Index: every page of the notebook with how many lines are still open on it, and a field to name a new one](../docs/screens/index.png) | ![A task's sheet: its words, its notes, the day it is due by, and everything you can do to it](../docs/screens/entry.png) |

All five are the light theme — paper; there is a dark one too, the same page
at night. The screenshots are taken from a seeded journal, not a real one.

## What it is

```
  •  a task        something to do, whenever — or by a day
  ○  an event      something that happens, on a day
  –  a note        something to keep, on a page of notes
  ▪  an observation something you noticed about someone, on their own page
  ±  an amount     something that changed hands, on a page of IOU
  ×  done
  ≡  carries notes
```

Every row starts with the same one-rem column holding that mark, so the words
line up down the whole page whichever list you are reading, and the mark is
always a thumb away. A task struck out keeps its `•`, dimmed and ruled through:
that is a line you decided against, not a state of the work.

Five kinds of line, and the page you are on decides which you are writing. A
**task** goes on a page of work in the Journal, newest first, until you drag it
somewhere else or give it a day it is wanted by. The row prints only its words,
that day if it has one, and the day a reminder brings it back on if it is still
ahead; the day the line was written is in its sheet. A row is **one
line high whatever is on it** — words longer than the width end in `…` rather
than wrapping, so what a line costs on the page does not depend on how much
was typed into it, and the whole of it is one tap away in its sheet. An **event**
always carries a date, and that is what makes it an event; it goes on the
Calendar. A date and no clock — an event is placed on a day, and the day
heading it sits under says which.

Three more kinds of line are not about doing anything at all. A **note** is
something you wrote down to keep — a number, a name, what somebody said, where
the water shut-off is — and it lives on a **page of notes**. Its words are the
whole of it: there is no second box underneath, because what a note has to say
it says in the words. They wrap in full rather than being cut off with an
ellipsis, and they keep the line breaks you typed, so a note can be a fact and
the thing behind the fact on two lines of one entry.

A note carries no deadline and never reaches Today, because nothing on a page
of notes is owed on a day. It is also a line with no `×`: a note is struck out
when it stops being worth keeping and deleted when it was never worth writing,
and there is no third thing it could have been carried out.

A **page about one person** is the second. Its name is their name, and the lines
on it are what you have noticed — what they said, what they are up to, what
they are worried about. It is a page of the notebook and not an address book:
there is no field on it for anything, nothing on it is a contact detail, and
one page is one person.

What is on it is filed under **the day you wrote it**, newest day first, under
the same day heading the Calendar uses. That is the whole shape of the page,
because an observation is worth what it is worth *when* it was made — "moving
teams" means one thing said last week and another said in March — and a person
is read backwards from what they are doing now. You never set that day: it is
when the line arrived.

Nothing about a person is owed on a day, so an observation carries no deadline
and never reaches Today, exactly as a note does not. It is struck out when
it stops being worth remembering and deleted when it was never worth writing.
A thing you have to *do* about someone is a task and belongs on a page of work
— their page holds what you noticed, not what you owe them.

A page about someone has no default. Nothing ever lands on one by absence: an
observation is written on that person's page or not at all.

A **page of IOU** is the third of them, and the only page in the journal that
counts rather than lists. Its name is whoever the money is between — one page
to a person, and as many pages as you want — and every line on it is an
**amount that changed hands**: what it was for, the day it happened, and how
much, `+` where it adds to what is owed and `−` where it takes off. **The day
is yours to set**, in the composer as you write the line and in its sheet
afterwards, because an amount is usually written down after the fact — the
receipt is in your pocket on Tuesday for the dinner on Saturday. It is the day
you wrote it unless you say otherwise, so the usual line needs no answer.

Each row prints that amount and, beneath it, **where the page stood once the
line had happened** — a running balance, the way a statement reads. The
**balance** itself stands at the head of the page, because it is the number
the page exists for; the Index prints it beside the page's name in place of a
count, since choosing a page here is choosing to see where you stand.

The order is **the order it happened in** — by those days, newest first, and
by when they were written among the amounts sharing a day — and this is the
one page of lines you cannot drag into another: the figure beside a row is the
sum of the rows below it, so lifting one would make every balance under it
untrue. A line you backdate takes its place among the days it belongs between
rather than sitting at the end of the page you typed it onto, and the balances
below it say what the page came to on their own days. A star still marks a
line here — it simply does not lift it.

**Striking a line out takes it out of the sum.** That is what striking one is
for on this page: a figure that should never have counted, kept in the record
and out of the total. It reads on in the fold at the foot with its amount
ruled through, and un-striking it puts it back in the balance where it was.
Nothing here is owed on a day either — an amount carries no deadline, never
reaches Today, and has no `×` to flip, because a thing that happened cannot be
carried out.

There is **no currency** anywhere in it, by the same restraint the rest of the
app shows about what it does not need to know: the page is a note of what is
owed between two people who both know what they are counting in. Figures are
kept to two decimal places and added in whole hundredths, so what the page
shows is what the page adds up to.

A task is something to do whenever, or by a day; an event is something that
happens on a day; a note is something you keep; an observation is something you
noticed about a person; an amount is something that changed hands. A line never moves
between the pages — changing what kind of thing it is would be writing a
different line — though the Journal does *show* you today's events, at the top,
where they are hard to miss.

Two of the four pages hold no lines of their own. The **Index** is the
notebook's own contents, and the way to turn to another of its pages.
**Today** is the one page that is not about a place at all: every other page
narrows the journal by where a line lives — which notebook, which page, which
kind of line — and Today narrows it by *when*, so it reads straight across
all of them. It is read five ways — the day, **Late**, **Star**, **Who** and
**Soon** — four of them one deadline and one star told apart rather
than four new things, and the fifth every task that is in somebody else's
hands: see **Today, and the other four readings of it**.

**A task and an event carry their own notes** — open one and write underneath
it — so the detail behind a thing lives with the thing rather than floating
loose. A line that holds notes is marked `≡`; the notes themselves never appear
in the list, because a line of work stays one line.

The two prose kinds carry none. A note's words *are* what you kept, and a box
below them would be a note about a note — the same thought, written somewhere
the row cannot print it. So a note's sheet and an observation's are the words
and nothing under them, and neither ever carries the `≡`. A note written on an
older build arrives with its notes folded into its words, a blank line between,
so nothing that was written is lost.

## Using it

**Writing.** Type at the bottom and press return. Almost nothing to pick:
a page of work writes a task, a page of notes writes a note, a page about
someone writes an observation, and the Calendar
writes an event and asks for the day it falls on, because an event without one
is not an event. A **page of IOU** asks the same way: the composer grows a row
there for how much and which way, since the page can say the line is an amount
but not what it comes to, and a row above it for the day it changed hands. The
direction is a `+`/`−` segment rather than a minus you could type, so it reads
without reading the figure, and it stays where you set it for the session —
entering what is owed is usually entering several of them. The day stays put
the same way and for the same reason: catching up is usually catching up on
several from one evening. It is its own field and not the Calendar's, so a day
set for an event is never the day an amount lands on. The Calendar reads back
from the furthest day towards the oldest; several events on one day sit
newest-written first.

**The bar at the foot of those pages writes nothing.** It holds the segment of
readings and nothing else — no field, no button. Every other page in the app
answers *where does this line go?* by being somewhere; these five are nowhere,
no notebook and no page, so a line the bar wrote on one would have to be sent
off to a page you were not looking at, and the only honest thing left would be
to tell you where it had gone — a line you wrote and then had to read a receipt
for.

**The day answers that question anyway, so the day has a pen.** Tap the `+` at
the far end of the date's row and a field opens for one line, with the
composer's own arrow beside it — the same button, lit the same way, because it
is the same act. Press that, or Enter, and the line is written; dismiss the
sheet and it is written too, the way everything else typed into a sheet is kept
when the sheet closes. There is no cancel anywhere in this app, and a line you
did not mean is taken back the way any other is, by swiping it away on the page
it just landed on. What it writes is a plain task on
the **default page of work** of the notebook you are in — the landing that
default is for, and not whichever page the Journal happens to be left on —
carrying **the same mark the sun writes**. Both halves are the point: the page
is somewhere you can find it tomorrow, and the mark is what makes it appear in
front of you now, on the page you are standing on. Nothing is announced,
because there is nothing to tell you that you cannot see. It takes nothing else
either — no deadline, no star, no reminder, nobody else holding it — and like
every line you choose for the day, the mark is spent by tomorrow morning.

It is on the day and on none of the other four. A line written on Late would
have to claim to be late, one written on Star to be starred by having been
written, one on Who to be held by nobody — none of which is a thing a new line
can truthfully say.

The marks are the way an existing line reaches any of these pages, and every
one of them is something you do to a line that already exists, on the page it
already lives on: **the sun** puts it on the day, **the star** says it is the
work, **a due date** says when it is owed, **a reminder** says which day to put it back in
front of you, and **a name** says whose hands it is in. Write the line on its
page, then say which of those it is.

**Gestures.** Tap a line's mark to complete it or, on one already finished,
to reopen it. Tap the text to open everything else. Swipe a row **right** to
finish it — only a task and an event have a finish, so a note, an observation
or an amount does not travel that way at
all. Swipe it **left** a short way and it stops against a tray of two
actions; carry the swipe **all the way left** and it goes straight past them
and strikes the line out — which is the tray's own first button, so the swipe
is the quick way to it and the tray the deliberate one, the same pairing the
bullet and the right swipe already make for finishing. A row with a tray open
is shut by tapping it, or by touching any other row — only one is ever open.

**The tray.** Under the right edge of every line you can still act on — the
Journal's live work, Today's wanted lines, the notes on a page of notes and the
amounts on a page of IOU — in the order you reach for them:

```
  ⊘  strike out      ⧉  duplicate
```

Finishing is not among them: the bullet's tap says it and so does the right
swipe, and a third door onto it here would read as one more thing the left
swipe might be about to do. Two also leaves more of the words showing
beside the open tray — each button costs a thumb's width of them.

**Quick actions.** A task you are working on carries a **sun** at the head of
the row, before its mark, which puts the line on **Today** for the day — no
deadline, no star, nothing said about the line except that you mean to get to
it this morning (lit while it is on; tap again to take it off). Only the open
lines: one already finished has no next day.

A row without a sun holds nothing in its place, so the rows in Done begin at
the edge of their cards and the work in progress is the one bucket indented. That indent
is the sun, not decoration: the rows you can still do something about are the
rows that step in. The mark itself is always the same step from the words it
belongs to, which is why the sun leads rather than sitting between them.

The sun says whether the line is on Today, not whether you put it there — so
it is lit on every line of the **Today** page, and on every line of Late,
Star, Who and Soon that is already on the day. Tapping it takes the line off,
whatever carried it on. For a line you put there yourself, lifting your own
mark is enough. For one **due today**, the deadline is still true and would
simply put it back, so the tap records that you said *not today*, and that is
all it records: **the deadline is never touched**. The dismissal keeps the day
it was made, so midnight ends it — by which time the line is owed by a day
that has gone, and it is on Late.

**The work has no heading.** Open the Journal and every open task on the page
is simply there, under the date, in deadline order — naming that pile would
only have told you the lines under the name were the lines you were already
reading, and a fold over it would have hidden the one thing you came for.
Today reads the same way, and for the same reason: the lines it gathers are
simply there. On the Journal a hairline still closes today's events off from
the work below, because there they are a read of the Calendar standing over a
page that is somewhere else; on Today they are at home among the work and
nothing divides them.

**One stack of open work.** There is no second pile for the lines you are not
getting to yet. A task you have not finished with is a task you have, whatever
you think of your chances this week, and a bucket for the ones you had admitted
that about only moved the deciding from the line to the pile — where it
stopped being read at all. So the page is the open work and then what you have
finished with, and the ways out of the first are the real ones: finish it,
strike it out, or give it a day.

**One line to a row.** Lines are divided by a hairline rather than by a gap,
the way a mail list does it: it starts where the words start — after the sun
and the mark, not under them — and runs flush to the other edge, so the
column of marks stays clear down the page and the rule divides only the text
it is dividing. The inset follows the row, so it sits further in on the work
in progress, which leads with a sun, than on the Done, which does not. Only
between — never above the first line under a heading, which the heading has
already closed off, and never below the last. A row is the same paper as the
page it sits on, so without the rule a column of one-line rows had nothing but
space saying where one line ended, and space is the first thing a long list
takes back.

**Folding.** The one heading below the work — *Done* — is a fold: tap the word
to put its lines away, and the chevron beside it turns to say which way it is
set. The count stays either way, so a closed bucket still says how much is in
it. Done opens each time you come back; what you fold away is forgotten when
you leave, since a fold you did not set this session is a trap. *Done* on
Today folds the same way, and is the only heading that page has.

**Due dates.** A task does not need one — most are just things to do — but
open a line and you can give it a day it is wanted **by**, and take it off
again with *Clear*. The row then prints that day under its words, in orange
once it is past. The work reads by deadline — anything overdue at the top,
then the soonest day, then the rest, with every undated task below the dated
ones. A date is the one order on the page you do not set
by hand: a line climbs as its day comes. Done is the record rather than the
work, so neither the star nor the deadline sorts it — what arranges it is the
day each line was settled on.

**Done, by the day.** Under the one *Done* fold the record is split by day,
most recent first, with each day's own heading and how many lines it holds.
The date reads short there — `11/05`, and `11/05/2025` once it is not this
year — because it is a stamp repeating down the page rather than a day being
named; everywhere else in the app a date still reads `21 Nov`. Within a
day the lines read back from the one settled last, the order the day actually
went in. A line finished before the app recorded settling dates is filed under
the day it was written, which is where it already sorted.

**Reordering.** Hold a task still for a moment until it lifts, then drag it up
or down. A line moves within its own bucket — the work, or Done — and only
among the rows the sort would leave it beside, since anything that crossed a
line the sort draws would be put straight back. In the work those lines are
the star and the day, so a dated task drags among the tasks due the same day
and a starred one among the starred. In Done the line the sort draws is the
day, so a finished task drags among the ones settled
beside it — carrying one across a day heading would say it was finished on a
day it was not. A line you write afterwards still lands at the top.

The same hold and drag works on **Today**, among the same runs: the starred
lines carry no date between them, so they drag end to end, and a dated line
moves among the ones owed on its day. A line has one order wherever
it is read, so arranging the day arranges the page the line lives on too —
which is the point, not a side effect: you ordered that work once.

**Notes on a line.** Tap a line to open it and write underneath — links, the
detail, the questions behind it. Strike a line out when it stops being worth
keeping; delete it when it was never worth writing.

**Waiting on somebody.** Not every task on a page of work is yours to do.
Open a line and press *Who* — the row folds open on a field and the people
this notebook already knows — and the row says the name under its words,
where a deadline and a line's address already go:

> chase the signed SOW
> `Ravi, 14 Dec, work · log`

The name is the whole of the mark — there is no second glyph to learn, no word
before it, and the bullet stays the dot it is on every task. It leads that
line, being the one thing on it that is not about a day. The words themselves
keep the first
line to themselves, so a page of work still scans down its left edge as a list
of what there is to do, and everything said *about* a line stands under it in
one place rather than two.

*Who* is folded while the task is yours, which is most tasks, and stands open
the moment the line names somebody — the icon and the word are there either
way, so the sheet still says the line can be put in somebody's hands without
spending the height of a field and a row of names on asking.

Everything on that line is divided by a comma and labelled by nothing: **a
bare date is the deadline**, because that is the day nearly every dated line
carries. Only the reminder keeps a word — `back 21 Nov` — since two bare dates
on one row could not be told apart, and the one worth spelling out is the
rarer of the two. The comma is the only thing standing between them, and it
hangs off the word in front of it rather than sitting between the two: it is a
list of short facts, and that is how a list is written.

A name is typed, so the field is the one in this app that brings the keyboard
up, and under it are the people this notebook already knows — everyone it is
waiting on already, and every **page about a person** in it. Tap one instead of
typing; tap the lit one and the line comes back to you. Names are kept as you
write them, and matched without case, so `Ravi` and `ravi` are one person.

Nothing else changes. A delegated task is still open work on its page, still
counts in the page's number in the Index, still takes a deadline and a
reminder — **waiting on Ravi, back by Tuesday** is the whole of a follow-up,
and the reminder puts the line in front of you on the morning you said. Only a
**task** can be waiting on anyone: an event happens on its day whoever is
chasing it, and nothing written in prose is a job at all.

On the page the delegated lines are **not** penned off from your own. They sit
where you wrote them, in the order you put them in, because the line you are
chasing and the line it belongs beside are usually next to each other. The
reading that gathers them is **Who**, below.

**Today.** Tap the date at the top of any page and you get the day you are
standing in, read from *every* notebook and *every* page at once — because a
day is one day whichever journal a line was written in, and having to visit
four pages of two notebooks to find out what today holds would be a worse
notebook, not a tidier one. The date carries it rather than a tab: the tabs
switch between pages *of the notebook*, and Today is the one page that belongs
to no notebook, so it hangs off the one other thing in the header that belongs
to none either. It says you are on it with a line under the
header, the way a tab says it with a line under itself — and it needs to,
because the tab strip has no tab for a page that belongs to no notebook.

**Four things land on it**: an **event dated today**, a **task due today**, a
**task you put there by hand**, and a **task whose reminder has come**, from
whichever page it lives on. Nothing
else — and in particular not a **starred** task and not an **overdue** one.
Those were on it once, and taking them off is what the other readings are for:
a page that opens holding last month's slipped deadline and everything you ever
called important is a page you stop reading to the end. They are a tap away on
**Late** and **Star**, and the sun on every row there is how one crosses
over, in the morning, by thumb. A task you wrote today on some other page is
**not** here either — a notebook is where things are put down, and most of what
you put down you put down to get to later, so a page that gathered all of it
would be a copy of the journal rather than a plan for the day.

The events lead, under the date stamp that names the day they fall on, and
the day's work follows them in one list — the dated at its head, then a folded
*Done*, what the day came to. **Nothing divides the events from the work.**
Both are what today holds, which is the one question this page answers, and a
rule across it said there were two answers. What tells them apart is the
bullet: an event rings its dot, so a fixed point of the day is one glance down
the column rather than a run fenced off at the top of it. The events still
lead, because a thing happening at a set hour is not something you reorder
around. Nothing is named either: a heading saying "Today" on the page you
turned to by tapping the date would only have named what you can see.
The one thing up here rather than down there is the pen: the `+` beside the
date writes a line onto the day, as above.

**The other four readings.** The segment at the foot of the page — *today ·
late · star · who · soon* — is what you are looking at. It is not five
new pages: four of them are one deadline and one star read four ways — the day
it is owed on, the day after it has gone, the day before it arrives, and the
mark with no day in it at all — and the fifth is the one mark on a line that
is about nobody's day.

- **Late** is every open task whose day has gone, the furthest past at the
  head of it. The dates read in orange, as they do on the day.
- **Star** is everything you have starred and not finished — and it is the
  one page that reads the star as itself rather than as a lift above the lines
  beside it, so a starred **note** is here beside the tasks. An
  amount is not: a figure is only true inside the running sum it was read in.
- **Who** is every open task you are waiting on somebody for, under their
  name, soonest deadline first within each. This is the follow-up round: you
  have one person on the phone and what you want in front of you is everything
  of theirs, not the one line whose date happened to come up. The rows carry no
  name of their own here — the heading above them has said it, the way a row
  under a day on Soon carries no date. A line finished or struck out leaves the
  page, and so does one whose name you clear.
- **Soon** is every open task whose day has not come, under the day it is
  wanted by — the Calendar's own arrangement, so a row under a heading does not
  repeat the date above it. It comes last of the five because it is the one
  reading you could close the app on and lose nothing by: the row runs from the
  work that is most yours today to the work that is least.

They read across every notebook and page exactly as the day does, and every row
says where the line lives on the same terms. The **sun** is on every task here,
and that is the point of standing on one: Late and Soon are where you look to
decide what today is going to be, so the way a line gets onto the day is under
the thumb that found it. Nothing here is a bucket and nothing here folds — a
settled line simply leaves, because a claim is something a line stops making
once it is done, while a day has a record of what it came to. Two of them stand
their lines under headings all the same, and a heading is not a bucket: it is
read off the rows beneath it — a day on Soon, a person on Who — and stops
printing when the last of them goes. Nothing drags,
either: the deadline orders three of them and Star has nothing to say about
which starred line comes first. Between them and the day they hold everything
the day used to hold on its own.

Which reading you are on is yours for the session and nothing is written down —
there is no such page in the journal file, the way there is no record of a
group. **Tapping the date always gives you the day**, from any page and from
any of the other four.

**What carries over, and what does not.** Only a reminder does, and nothing
else, which is the point of the page. A deadline is a claim on **one** day — the day it names — and when
that day has gone the line is Late's business, not the morning's. A line you
**put here by hand** goes the same way: it is here because this morning you
decided to get to it, and tomorrow that is not true any more, so it falls off.
Nothing is swept and nothing is rewritten — the day you chose it is the mark
itself, and the day turning over is what ends the claim. A line you want on the
page again says so again: tap the sun again, or give it the day it is due.

A **reminder** is the one thing that waits for you, and it is why it is not
just a due date set early. A deadline is a claim: miss it and the line is Late,
with its date printed against it from then on. Most of what a notebook holds is
owed on no day at all — ring the plumber, look at the insurance in March — and
a reminder is how one of those comes back without being given a deadline it
never had. Set the day in the line's sheet and nothing happens until it: the line stays
where it lives, on its own page, printing **back 21 Nov** under its words
the way a deadline prints **by** — quiet, never red, since a reminder cannot be
late. On that morning the line is on Today and the printed day stops, having
said all it had to say; the lit sun is the cue from then on. It stays on Today
every morning after until you deal with it, because a reminder you were away
for is a reminder that failed. **The sun snoozes it a day** — tapping it off
takes the line off this morning and the reminder asks again tomorrow, which is
the shortest honest thing a thumb can say on a morning that is already full.
Nothing is deleted and no day is moved: the day you typed stays in the sheet.
What ends a reminder is finishing the line, striking it out, or **Clear** on
its row in the sheet — all three things you say about the line rather than
about one morning. Nothing rings: the app cannot make your phone buzz, and a
reminder here is a line waiting on the day you open it.

Finished, either of them moves to Today's *Done* and is gone tomorrow. So this
page empties by the work, by what you take off it, and by the morning — and
unlike the four readings beside it, it can be emptied, which is the whole
reason to open it first.

Because it reads across everything, every row says where the line actually
lives: the notebook, and the page of it, but only the part you could not have
guessed — with one notebook open its name is on every row saying nothing, and
the same goes for a page when the notebook has only one.

Nothing moves here and nothing is copied. A line keeps living on its own page
in its own notebook; Today is a read of it, so completing or striking it here
and there are the same act — and dragging one here sets the order it has
everywhere, rather than a second order kept for this page. What the drag cannot
do is argue with a deadline: the day a line is owed is the one order in this
app you do not set by hand, so a dated line still sorts by its date and drags
only among the lines owed on the same day.
Archived notebooks are left out — archiving is putting a journal away — and so
are archived pages, one level down and for the same reason.

**Putting a line on Today.** **Tap the sun on its row** — or open
the line and press *Put on Today*, which is the same act, and is the way to it from a search
or the Index, where a row carries no sun. That asks nothing else of the line:
no deadline it does not have, no star you did not mean. A line written with the
`+` beside the date arrives carrying the same mark already, because writing it
there and choosing one that was already written are the same statement. The mark it writes is
**the day you made it**, so the claim is spent by the morning and the page is
the size of a day again; if you still want the line there tomorrow, say so
tomorrow.

There is no way to keep one there for longer than a day, and there is not
meant to be. **Star it** and it says something different and more useful —
this is the work you mean to be doing, which does not stop being true
overnight — and it is then on **Star**, where you will find it tomorrow
without it filling up the morning in the meantime.

Taking a line off is one gesture whichever claim put it there. If it was your
own mark, lifting it is enough. If a **reminder** brought it, the tap records
**the day you dismissed it**, which is a snooze: the line leaves for today and
the reminder asks again tomorrow, both days still where you left them. If the line is **due
today**, the tap records
**the day you dismissed it** instead, and records nothing else — which is what
lets a line owed today be put aside without its deadline being rewritten. If
the day then goes by, the line is on Late tomorrow, which is where a missed day
belongs.

**Today, at the top of the Journal.** Whatever is on the Calendar for today is
also printed at the head of the Journal, under the date stamp that names the day, with a
hairline below it closing it off from the undated work. The event still lives
on the Calendar — this is a read of it, not a second copy — so completing or
striking it there and here are the same act. Nothing on today, nothing shown.

**The Index.** The first tab is the notebook's contents, and the only place
pages are handled: every page of the notebook in order — of one kind at a time, see the segment below — each led by
the mark its lines are written in, a dot for a page of work and a dash for a
page of notes, and each with what is still open on it, nothing at all beside a page
with none. A page of IOU prints its **balance** there instead, because where
you stand is what is still open on a page like that; a page settled back to
nothing prints nothing, like a page with no work left. Tap a page to turn to it — you land on the Journal, reading that
page — or the pencil beside it to rename or delete it. The field at the foot
names a new page rather than writing a line, because pages are what this page
is made of; you land on the new one, ready to write. It is the same move the
notebook button in the header makes, one level down.

Pages you have put away sit under an **Archived** fold at the foot, below the
groups, because a page in the archive is in no group and is not one of the
pages you are working with. It is the one fold in the app that starts closed —
every other fold is about what you did this session, and this one is about what
you deliberately put away, from the page's own sheet, with the heading printing
how many there are. Tapping an archived page opens its sheet rather than
turning to it, because that is where *Restore* is and it is the only thing left
to do with it.

Above that field the Index grows a row the other pages do not have: **tasks**,
**notes**, **people** or **iou**. It says which kind of page the Index
is about — both the pages it lists and the kind the field below will make,
because those are the same statement. You are working with the pages of work,
or the notes, or the people, or what is owed; a list that showed
one kind while the field made another would be two controls disagreeing within
a thumb's reach.

So the Index shows **one kind at a time**. The four are read by different
lists and written in different lines, and the kind is the only thing about a
page that cannot be halfway — a list holding all of them had to be read four
times, once down the dots, once down the dashes, once down the squares and
once down the signs. Nothing moves: this narrows the reading
of the page list and nothing else, the order is untouched, the default keeps
its place, and a page you cannot see is one tap of the segment away. Groups
narrow with it — a group whose every page is the other kind has no heading to
print, and comes back whole when the segment does — and so does the Archived
fold.

The segment opens on the kind of page you are reading, so the Index never hides
the page you came from behind a filter you did not know was there. After that
it stays where you put it for the session, like every other view setting. With
no page of a kind yet, that side says so rather than going blank.

**Page groups.** A notebook with a dozen pages reads better with headings over
them, so a page can be put under one from its own sheet. *Group* there names
the one the page is under — or *No group* — with how many the notebook has at
the end of the row, and pressing it opens **a screen of its own**: leave the
group you are under, join any of the others, or name a new one. Each of those
comes straight back to the page's sheet, so setting a group is not a trip out
of what you were doing.

It is a screen rather than a list in the sheet because the list is the one
thing there that grows with the notebook: a row for every group sat directly
above *Archive page* and *Delete page*, so every group a notebook gained pushed
the two rows that end a page further off the bottom of the phone. On its own
screen the list has the card to itself and scrolls on its own, and nothing is
hiding underneath it.

The Index then lists the ungrouped pages
first, the default among them, and each group under a heading you can fold away
like Done.

A group is only a **name written on the pages that carry it**. There is no
group to make before you can use one and none left over when the last page
walks out of it: name one on a page and it exists, take it off the last page
and it is gone. The pencil on a heading renames the group — which writes the
new name onto each of its pages at once — or dissolves it, which takes the name
off and leaves every page exactly where it was.

A group **never filters anything**. It is a heading in the Index and nothing
more: the Journal still reads one page, the Calendar still reads the notebook
whole, and no line moves or changes when a group is made, renamed or dissolved.
Folding one is a this-session thing, like every other fold in the app.

**Starring** lifts a line to the top of its bucket, above every unstarred one.
Done is the exception: a star is about what to do next, so once a line is
finished it sorts by the day it was finished and nothing else. On a task it
does one thing more: it puts the line on **Today**, from whichever page it
lives on — what *what to do next* means on the one page that is only about now.
On a note, an observation or an amount it is the lift alone, since none of
those is ever owed on a day.

**Notebooks.** Several journals in one app — work, private — with one open at a
time, named in the header. A notebook is a *filter*, not a container:
archiving one keeps every line it holds and only takes it out of the picker. Up
to six open at once; archived ones don't count. Move a single line between them
from its entry sheet.

**Clearing a notebook out.** A journal kept for a year is mostly things that
are over, and the only cost of keeping them is its size. *Clear settled lines*
on a notebook's sheet is the one way to get that size back: it deletes every
line in that notebook you have ticked off or struck out, on every page of it,
the pages you have put away included. The row carries the count, so you know
how much before you press it.

Everything still open stays — overdue lines and all — and no page, group or
notebook is touched. It is per notebook on purpose: the others are not yours to
clear by accident.

Because it is the only thing in the app that throws lines away in bulk, it is
the only one that asks twice. The second sheet counts what will go and puts
**Export journal first** directly above the delete, one press, with the sheet
still open underneath — a backup is a thing to *do*, which is why this is a
sheet and not a yes/no box. *Undo* holds one step and a reload is past it, so
the exported file is the only way back afterwards.

**Archiving a page.** A page whose work is finished can step aside: *Archive
page* on its sheet puts it away, and it leaves the Index for the fold at the
foot. Nothing moves and nothing is deleted — every line it holds stays exactly
where it was, the way an archived notebook keeps everything in it. *Restore
page* brings it back whole, and there is nothing to make room for: a notebook
has no ceiling on its pages.

It is offered **only when no task on the page is still open**. A task you
struck out counts as finished with — you decided against it, which is an
answer — so what stands in the way is only the work you have not dealt with,
which is exactly the number the Index already prints beside the page: **a page
with no number beside it can be archived** — and a page of IOU, which prints a
balance rather than a count, can always go. Press it with work still open and
it tells you how much, rather than hiding the row and leaving you to guess the
rule. A page of notes, about a person or of IOU has no work on it at all, so
any of them can always go — a note you have not struck off is not an unfinished
job, and waiting for every line to be struck would be waiting for the page to
have nothing left to say rather than nothing left to do.

The **default page of work** can never be archived, for the reason it can never
be deleted while it is the last of the work: a line that names no page lives
there, so it has to stay somewhere you can read it. The default notes page is
free to go like any other page of its kind — nothing resolves to it by absence,
so putting it away simply hands the role to the next page of
that kind, and the alternative would strand a notebook holding exactly one page
of notes, which is the default by having no rival and could then never be put
away at all. An archived page is also
the one page you cannot turn to, and its lines drop out of **Today** and out of
the move-a-line rows — putting a page away means putting it away.

**Four kinds of page.** A page holds tasks, or notes, or one person, or what is
owed between you and one person — never two of them, because
the field at the foot asks nothing, and a page holding more than one kind would
have to start asking. A page says which it is when you name it, and can still
change its mind **while it is empty**: the four are read by different lists and
written in different lines, so turning a page that already holds something into
another kind would not move anything, it would simply stop showing it. Past
that, the way to another kind is a new page. Two of the four have a default
page of their own, for the reason below.

There was a fifth — a **page of q&a**, where you wrote what you wanted to know
and the answer went on the same line when you had it. It is gone, because it
was not used: a question worth keeping the answer to turned out to be a note,
written the way every other note on the page was. A journal that holds one is
**migrated, never refused**: the page becomes a page of notes and every question
on it becomes a note, with its answer folded under the words, a blank line
between. Nothing is dropped and nothing is left somewhere it cannot be read.

**Pages.** Inside a notebook, as many pages as you want — the tabs down the
edge of a paper one. The **Index** is where they live: turn to one, rename or
delete it with the pencil, name a new one in the field at the foot.

**The default page, one per kind — but not for people or IOU.** Every notebook
has a **default page of work**, and a **default page of notes** once it has a
page of that kind. A page about a person and a page of IOU have
none, because nothing ever lands on either by absence: an observation is
written on that person's page or not at all, an amount on the page of the
person it passed between. Each is where a line of that kind lands when nothing else says
where to put it: a line moved in from another notebook, and — for the work — where the notebook opens and where a line that
names no page at all lives. The first page of a
kind holds the role until you move it: *Make … the default* on any page's
sheet, where the heading says which kind you are setting. The two do not
compete; a notebook carries both at once.

Moving the default page of work does not move a single line: every line that
had no page of its own is written down on the page it was already on first, so
what changes is which page the silence means, not where anything sits. Moving
the notes default moves nothing by construction, because a note always names
its page — all that changes is where the next one
lands, which is the whole of what the default is for there. Any page can be
deleted, a default included — the first page of the same kind left takes the
role, and the lines go
with the page the way they do with a notebook. The one page a notebook cannot
be without is its last page of work: a line that names no page lives there, and
that line is always a task, so there has to be somewhere it can be read. A page
of notes can always go.

A page of notes is reached and read exactly like any other: it is a page of
the notebook, it sits in the Index among the rest, it can go under a group, and
a notebook can hold as many of them as it likes — so long as one page of work
remains. Pages split the **Journal** and nothing else, and the Journal says which page it is reading: the name sits at the end of the date, under a ribbon, so the
lines below it are never anonymous. The Calendar belongs to the notebook and
reads every page of it at once, because a day is something you want whole —
having to check five pages to find out what is on today would be a worse
notebook, not a tidier one. Today goes one further and reads every page of
every notebook. None of those three names a page on its stamp, for the same
reason: it would say something untrue about what is below it. Today names one
on each row instead, where it is true. Move a task between pages from its
entry sheet — *Move to page* and *Move to notebook* are folded rows there like
*Who*, since where a line could go is a list of offers rather than anything
true of it, and the list grows every time a page is named. Press one and the
destinations come out under it, in the column the words of every row stand in,
with no mark of their own: the heading above them has already said what they
are. Moving a line to another notebook lands it on that notebook's default
page of the same kind.

**Duplicate** on a task's sheet writes the same line again on the same page
of the same notebook — its words, notes, star and deadline come with it — and
the copy starts open even if the original was done or struck out, so it is
also how you set out to do a finished thing again. Undo takes it back.

**Follow up** is the field on a task's or an event's sheet where the next
thing goes. Type what comes next and close the sheet: a new task is written on
that line's own page, and the line you wrote it from is not touched at all —
not finished, not moved, not marked — because what comes of a thing is a new
line and not a change to the record of this one.

Every task and every event has one, **in any state**. On a line that has ended
it leads the sheet and stands open, which is what that sheet is usually opened
to answer. On a line still open it waits below the marks, just above *Mark
done*, and it is folded: the next thing is most often the thought you have as
you reach for that row, and an empty box sitting there until you have it would
be a third field to read past on the way to the marks, and the one that is not
about this line at all. Press the row and the box comes out from under it.

A fold is not a cancel — nothing in this app is. Type a next line, fold it
away again and close the sheet, and the line is still written: what the sheet
holds when it closes is what it keeps, wherever on it you left the words.

The new line arrives plain. It is open, unstarred, owed on no day, in nobody
else's hands and not on Today — the next thing to do is a thing to be decided
on, so the marks are yours to put on it afterwards. It lands on the page the
line it came off is on, unless that page has been archived, in which case it
goes to the notebook's default page of work; an event has no page at all, so
its follow-up goes there too. Undo takes it back, and takes nothing else: a
word fixed in the same sheet stays fixed.

There is **one follow-up to a line**. Once it is written the field is gone and
the follow-up stands where it was — its words, and a chevron — with the block
open, because what it holds is now a fact about the line rather than a thing
the line could have. That is the
sheet saying the question has been answered: an empty field opening over a
follow-up already written reads as *and what else*, which is how the same next
thing comes to be written twice by a thumb that cannot remember typing it the
first time. What you do to a follow-up you do on its own page, where it is an
ordinary task: change its words, give it a deadline, finish it, swipe it away.
Delete it and the field comes back empty, ready for another.

The follow-up remembers **where it came from**. Its own sheet carries a
*Follow-up to* row naming the line it was written off, and tapping either row
turns to the other — the page that line lives on, with its sheet open. That is
the one place in the journal where one line points at another, and the pointer
is held by the follow-up rather than by the line it came off, so deleting the
follow-up takes the thread with it and there is never a finished line naming
something that has gone. *Clear settled lines* takes the finished half of a
thread along with everything else settled; the follow-up stays, as an ordinary
task with nothing behind it, which is all it ever was.

A note, an observation and an amount have no such field: none of
them is work, so nothing comes after one. What you have to *do* about any of
them is a task, written where tasks are written.

A page is named in **lower case**, whatever you type: it is a tab down the
edge of the notebook rather than a title, and *Work*, *work* and *WORK* are
the same page by any reading — three of them in the Index would only leave you
guessing which one a line went to. A notebook keeps the case you gave it; that
name is the journal's own.

A notebook is named in **five characters or fewer**. That is the feature, not
a limit worked around: it shares one header row with three tabs and a menu, and
a name that gets truncated there is not a name. A page has no such limit — it
is read on a row of its own in the Index, on the stamp above the Journal and in
the move-a-line rows, and each of those gives it the width or trails it off
with an ellipsis. Short still reads better; it is just no longer enforced.

**Search** (**⋯ → Search**, or `f`) looks across *every* notebook and page,
line and note — you search because you forgot where something is, and which
notebook and which page are part of what you forgot. Typing searches nothing:
the **tick** beside the field runs it when you say the word is finished, so
the list is never a word you had not finished saying. The tick lights while
the field holds a word the hits below have not answered yet and goes out once
they have, which is both where the wait stands and the thing to press.
`Enter` does the same, and the field's own clear button hands back an empty
field and takes the hits with it. Two characters is the least it will search
on. A hit jumps to the page the line lives on, and to the right page of the
right notebook.

A name counts as a word in the line, so searching a person finds everything
you are waiting on them for — and a hit prints the name on its second line
the way the row does, with the match lit, so a hit on a name is a hit you can
see.

**Settled lines** can be hidden wholesale from **⋯ → Settled**, which is the
pressure valve for an endless page.

**Lines in somebody else's hands** have one of their own, directly under it:
**⋯ → Theirs → Hide** takes every open task with a name on it off the Journal
and off Today, leaving your own work. It is the same valve one shelf along — a
page of work gets too long either because of what is finished on it or because
of what is not yours — and nothing is lost by it, which is what makes it safe:
every line it hides is on **who**, under the name of whoever is holding it.
Finished lines are left alone, because a chase that came back is not waiting on
anybody any more.

The **Index** keeps counting them, and that is on purpose: a line somebody
else is holding is still work left on the page, so the number goes on saying
so and a page full of hidden chases still cannot be archived. A page that is
bare only because of this says which — it tells you how many are hidden rather
than calling itself empty.

**Text size.** **⋯ → Text size** scales the whole app at once — every type
size in the stylesheet is a `rem`, so one number moves all of them together and
nothing is laid out twice.

It is **a slider**, the shape the phone already uses for this: a small `A`, a
rail with a notch for every step, a large `A`. **Seven steps, a tenth apart**,
from a little under the default to half as big again, and the thumb comes to
rest on a notch rather than anywhere between — a size off the ladder is one the
app would only pull back onto it. Everything else in this menu picks between
things that have names, and a segment says that well because each column can
wear the word it stands for; a size has no name, only a position on a scale,
and what you want of it is to slide until the page looks right.

**The page behind the sheet is the preview.** It redraws as you drag, because
every size in the app comes off the one number. The slider's own furniture —
the rail, the notches, the thumb, the two `A`s — is the one thing that does not
scale with it: a ruler that grew as you slid it would carry the notch you were
aiming at out from under your thumb.

The ladder was five steps with an eighth between the upper rungs, which left
nothing between *not quite big enough* and *too big*. A size that is not one of
the seven — from a journal written against that older ladder — is pulled to the
nearest step on the way in, rounding up where it falls between two, so the
thumb always sits on the size the app is actually drawn at.

**Keeping the screen awake.** **⋯ → Screen → Stay on** holds the display lit
while bujo is open and in front of you — for the afternoon you are working off
the page rather than at it. It is **off by default**, and meant to be turned
back off: a notebook gets left face-up on a desk, and a screen that never slept
there would flatten the battery. The lock is handed back whenever you leave the
app and taken again when you come back, so it never outlives the page.

The phone can still refuse, and the usual reason is **Low Power Mode**: iOS
ignores the request outright there, and can take a lock back mid-afternoon the
moment the battery drops into it. If it is refused when you flip the switch,
you get *Couldn't hold the screen on* — the setting stays on, and the next tap
on the page asks again, so turning Low Power Mode off and carrying on is all it
takes.

The row only appears where it can work. The browser hides the API on an
insecure origin, so you will see it on the deployed site and on `localhost` but
not over the LAN dev server — the same boundary as *Add to Home Screen* and
offline mode. Safari has had it since 16.4, so iPhones are covered, in the
browser and installed.

**The timer.** **⋯ → Timer** sets an interval to work in — **15**, **25** or
**45 minutes** — and the press that picks one starts it. There are no breaks,
long or short, and no count of how many you have sat through: the whole of it
is a length and an end. While one is running the time left shows beside the
date at the top of every page.

**Tap that figure to hold the interval**, and tap it again to let it go. A held
one keeps its figure and loses the pill around it, which becomes an outline of
itself — the clock is there, it is simply not going. It stays held across a
reload and for as long as you leave it, since nothing is being missed while it
waits. Picking a length in the menu starts that length over, running; **off**
is still what ends one. Holding an interval is not ending one, which is why it
is a press of its own and why it is on the figure rather than in the menu: it
is the one thing you want of a clock mid-work without changing what you set.

When the interval is up you get a two-note chime, a buzz on a phone that has
one, and *25 minutes up* across the foot of the screen; the figure by the date
goes with it. Nothing is written down — the timer touches no line, no page and
no notebook, and Undo has never heard of it.

It is counted from the clock rather than ticked down, so leaving bujo and
coming back finds it exactly where it should be, and closing the app
mid-interval and opening it again picks the same interval back up. What it
cannot do is ring from a sleeping phone: a page the system has frozen runs
nothing, so an interval that ends while the screen is off is announced the
next time you look rather than on the minute. **⋯ → Screen → Stay on** is what
keeps it awake enough to chime on time. The chime also goes through the ringer,
so a muted iPhone makes no sound — the words and the empty space where the
figure was are the other two ways it tells you.

**Putting it on a phone.** **⋯ → Install on a phone** prints
<https://mohdejaz.github.io/bujo/> — the installed app has no address bar, so
the one device the journal is already on is otherwise the only one that cannot
show you where to get it — and sends it to the phone in the room, or copies it
where there is no share sheet. Under the address are the steps, one press to a
line, because this is read with the other phone in your other hand.

On an **iPhone** it has to be **Safari**; Chrome there has no *Add to Home
Screen* at all.

- Open the address in Safari.
- Press the share button in the bar at the foot.
- Scroll that list down to *Add to Home Screen*.
- Press Add.

On **Android**, Chrome:

- Open the address in Chrome.
- Press the ⋮ at the top right.
- Press *Install app* — some phones call the same row *Add to home screen*.
- Install.

Either way the icon it leaves behind opens the journal in a window of its own,
without the browser around it. A phone keeps its own journal and nothing
travels between them, so the new one opens empty: **Export journal** on the old
one and **Import journal** on the new is the only way across.

**Keys.** `←` `→` switch pages, `/` focuses the composer, `f` searches, `Esc`
closes a sheet.

## Your data

The journal lives in `localStorage` on the device, and nowhere else. Nothing is
sent anywhere; there is no account and no network call. **⋯ → Export journal**
writes a `bujo-YYYY-MM-DD.json` you can keep, and **Import journal** reads one
back — that's also how you move between phone and desktop. On an encrypted
journal there is a second row, **Export encrypted**, which writes the sealed
`bujo-YYYY-MM-DD.enc.json` instead; see [Encryption](#encryption).

```json
{ "v": 2, "theme": "auto", "text": 1, "awake": false, "view": "today",
  "timer": { "mins": 25, "end": 1756000900000 },
  "books": [{ "id": "b1", "name": "bujo" }],
  "book": "b1",
  "pages": [{ "id": "p1", "book": "b1", "name": "log" },
            { "id": "p2", "book": "b1", "name": "ideas", "group": "side projects" },
            { "id": "p3", "book": "b1", "name": "flat", "kind": "notes" },
            { "id": "p4", "book": "b1", "name": "q2", "archived": true },
            { "id": "p5", "book": "b1", "name": "rohit", "kind": "iou" }],
  "page": "p1",
  "entries": [
    { "id": "k3f9a1", "type": "task", "text": "Book the flights",
      "state": "open", "star": true, "due": "2026-10-27",
      "wake": "2026-10-20", "who": "Ravi",
      "notes": "Check the consulate hours first", "created": 1756000000000 },
    { "id": "k3f9a2", "type": "event", "text": "Flight to Dubai",
      "date": "2026-11-02", "state": "open", "star": false,
      "created": 1756000000001 },
    { "id": "k3f9a3", "type": "note", "text": "The wifi\n\nglasshouse-4417",
      "page": "p3", "state": "open", "star": false,
      "created": 1756000000002 },
    { "id": "k3f9a4", "type": "transaction", "text": "Dinner, my card",
      "amount": 1450, "page": "p5", "state": "open", "star": false,
      "created": 1756000000003 }
  ]}
```

`timer` is an interval still running, and **absent unless one is** — which it
is in nearly every file, because it only lasts minutes. What is stored is the
*end*, as a stamp, rather than how much is left: the countdown is worked out
from the clock each tick, so it cannot drift and it survives a reload. One
that has already run out when the journal loads is dropped without a word —
the app was not open to ring it, so announcing it on the way in would be a lie
about the moment.

A **held** interval is the exception, and reads `{ "mins": 25, "left": 900000 }`
— the milliseconds it is owed, and no `end` at all, because a clock that is not
running has no moment it arrives at. The two fields are exclusive and each
other's absence says which this is; a held one is never dropped on the way in,
however long it has been sitting.

`state` is `open`, `done` or `dropped`. `type` is `task`, `event`, `note`,
`observation` or `transaction` — nothing else, and only a `task`
and an `event` are ever `done`: a file that says any of the other three is has
the line put back on its page, which is the only state it can be read in.

A sixth, `question`, is retired and **arrives as a `note`**: it was a note with
its answer under it all along. Its `answer` is folded into the line's words,
with a blank line between, and the field itself is dropped — an unrecognised
type becomes a task, which is the one kind that would have carried neither the
words under it nor the page it was written on, so the rename is named rather
than left to fall through.

`amount` is what changed hands, on a `transaction` and nothing else: a number
signed `+` or `−`, kept to two decimal places, and **absent when there is none
yet** — a line someone wrote the words of and not the figure counts nought
towards the balance until it has one. Balances are added in whole hundredths,
so a column of them cannot drift away from what the rows say.

A `note` and an `observation` never carry `notes` — what either has to say
under its words *is* the words. Any that arrive, and any `answer` from the
build where a question was its own kind of line, are **folded into the words**
with a blank line between rather than thrown away. Nothing is lost and nothing
is left in a field its own kind of line cannot show. `date` appears on events and on amounts, and there is no time of day on
either. On an event it is the day it falls on and is always there. On a
`transaction` it is the day the amount changed hands and is **absent when that
is the day the line was written** — which it is for nearly every amount, and
for every amount in a journal written before the day could be set, so there is
nothing to migrate. A file that spells the written day out has it dropped on
the way in: absence has one meaning here, and writing it down would be writing
the default.
`due` is a deadline rather than a day something falls on: optional on a task,
absent when it has none, and never on a note, an observation or an
amount — nothing on any of those pages is owed on a day. `star` is one of the
four things Today reads, `due` another, `today` the third and `wake` the
fourth: on a task the
star is both the lift it is everywhere and the mark that holds a line on that
page for as long as it is the work. `today` is the other half of that pair and
the lighter one — **the day the line was put on Today**, by the sun or by
having been written there, absent when neither. It is a day and not a flag, so the claim
lapses on its own and there is nothing to sweep. A journal written on the build
where it was briefly a `true` has that dropped on the way in, the way any
malformed field is: it had already stopped being read.
`notToday` is its mirror, the day you dismissed a line from the page, which is
how an overdue or starred one is put aside without its deadline or its star
being touched: it ends at midnight, because everything it argues with speaks
again tomorrow — a deadline because the line is still owed by that day, a
**reminder** because it was asked for, and asking is not a thing one morning
can finish. That is what makes the sun a snooze on a reminded line.
`who` is **the person a task is waiting on**, absent when the line is yours —
which is most of them, so no journal written before this needs a word of it
added. It is a name and never an id pointing at a page about that person: a
page can be renamed or deleted, and a line holding an id would have outlived
what it pointed at, while a name cannot be orphaned. Kept as you wrote it,
collapsed and capped at twelve characters, and read as a name only when the
file holds one — a number there arrives as no name at all. Only a `task`
carries one: an event happens on its day whoever is chasing it, nothing
written in prose is a job, and an amount on a page of IOU has already named
the person at the top of the page.
`from` is **the line a follow-up was written off**, absent on every line that
was simply written — which is nearly all of them. It is the one field in the
file where an entry names another entry, and it is held by the follow-up
rather than by the line it came off, so deleting the follow-up takes the
thread with it and no finished line is ever left naming something that has
gone. The other direction is read rather than stored: a line's follow-up is
whichever line says it came from it. One that names a line no longer in the
file is dropped on the way in — *Clear settled lines* takes exactly the
finished lines a follow-up comes off — and what is left is an ordinary task,
which is all a follow-up ever is.
`wake` is **the day you asked for the line back** — a reminder, optional on a
task and absent when there is none. It is not a deadline and nothing but Today
reads it, with the row printing the day while it is still ahead: a line is
never late for a reminder, and its day is never printed against it once it has
come. It is also the one claim a day turning over does not end — a line whose
`wake` has gone by is still on Today, because a reminder you were away for is
a reminder that failed. The sun does not end it either: the `notToday` it
writes names one day, so taking a reminded line off the page snoozes it until
tomorrow. What ends it is the line being finished or struck out, or the field
being cleared in the sheet. Neither day is ever rewritten or deleted. `settled` is when a line was finished or struck out, and is both
what orders the Done stack, most recent
first, and the day its heading there prints; it is absent while a line is open,
and absent as well on a journal written before the field existed — such a line
falls back to `created`, exactly as it did then. The days themselves are
nowhere in the file: they are read off the lines, so there is no day to go
stale when the last line settled on one is reopened or deleted. `book` is absent for the first
notebook, which is how a journal written before notebooks existed needed no
migration; `page` is the same trick one level down — it appears on tasks and
notes, never on events, and is absent for its notebook's **default page of
work**, whichever page that currently is — a page says it is the default by
carrying `def`, and absent on all of them means the first live page of its
kind, so a journal written before the default could be moved reads back
unchanged. A note is always written down explicitly, even on
its own default page: absence has one meaning in the file and it is the page
of work, so a build that has not updated yet still reads every file the same
way. The two defaults are alike in where a new line lands and unalike in what
reaches the disk, which is the right place for them to differ.

`kind` is the field that says which a page is: absent on a page of work, which
is what a page has always been and so what it still means to say nothing, then
`"notes"` on a page of notes, `"profile"` on a page about one person and
`"iou"` on a page of what is owed. A retired fifth, `"qa"`, **arrives as
`"notes"`** — the other phone's cached build can still write one, so the
rename happens every time the file is read rather than once, on a flag.
`archived` is the notebook's own flag one level
down and the same kind of filter: absent on a page you are working with, `true`
on one you have put away — never on the default page of work. A page of any
kind can carry `def`, one to a kind to a notebook, and a file claiming two of a
kind has the first honoured and the rest dropped. Where the two flags collide the work and the rest part company:
on a page of work `def` wins and the archive is dropped, because page-less
tasks must stay readable; on a page of notes the archive wins and the
page stops being the default, because nothing resolves to it by absence and a
new note landing somewhere you cannot turn to would be far worse. Every
notebook is guaranteed a live page of work: one whose pages are all notes, or
all archived, gains one on the next load, because absence has to go on meaning
exactly one page and that page has to be one a task can be read on. `group` is the trick one level
down again: a page carries the name of the group it is under, and absent means
it is under none, so there is no list of groups anywhere in the file — and a field the app does not recognise is kept as it was, so an
export from a newer version survives a trip through an older one.

## Coming from the dated journal

The first time this version opens on a device holding a `bujo.v1` journal, it
migrates it once and shows a summary of what moved. The rules:

| old | new |
|---|---|
| task | Journal — the date is dropped, `created` already records when it was written |
| a free-standing note | becomes a task, words and notes intact — a migrating notebook has no page of notes to arrive on |
| event with a date | Calendar — the date is kept, the time of day is dropped |
| event with no date | becomes a task; a calendar has nowhere to put it |
| Someday tasks | ordinary tasks on the page — there is no pile here for what you are not doing yet |
| `moved` stubs (`›`) | discarded — they pointed at dated pages that no longer exist |
| `doing` | `open`; board pages were the only place it could be set |
| repeating rules | the rule is stripped and the line stays as one ordinary task |
| tags | dropped — a tag was a group read on a page this version does not have |

Notebooks, stars, per-line notes, theme and text size all carry over. Page size
(day/week/fortnight) is gone, so notebooks lose it. Every notebook arrives with
its default page and every line on it.

Old notes arrive as ordinary tasks, sitting on the page where you can see
them: they are not actionable, so expect to strike out or delete a few. That
is deliberate — filing them somewhere tidy would have meant never reading them
again. Make a page of notes and move the keepers onto it from their sheets,
which is the one thing the old journal had nowhere to put them.

Repeats generated their occurrences on the fly rather than storing them, so a
series collapses to a single line; occurrences you had actually completed are
real entries and are kept as history. **The old `bujo.v1` key is never written
to or cleared** — it stays on the device as the backup.

## Running it

Four files and three PNGs, served by any static host. Locally:

```sh
cd web
./serve.sh          # prints the LAN URL; open it on your phone
./serve.sh 9000     # or pick a port
```

On Windows, `serve.bat` (or `serve.bat 9000`) does the same from `cmd` or
PowerShell; it needs `python` on the PATH. The first run may raise a Windows
Firewall prompt — allow it on private networks or the phone cannot connect.

*Add to Home Screen* and offline mode need HTTPS or localhost, so over the LAN
you get the app but not the installable layer. Pushes to `main` that touch
`web/` deploy to GitHub Pages automatically, to
<https://mohdejaz.github.io/bujo/> — the address **⋯ → Install on a phone**
prints, and the one place in `app.js` it is written down (`SITE`). It is a
constant and not read off `location`, because the copy you are looking at is
not the answer to *where do I get this*: a phone on the LAN is holding a dev
server that will be gone by the evening.

## Files

| file | |
|---|---|
| `index.html` | the shell — header, tabs, list, composer, sheet, toast |
| `styles.css` | the paper: colour tokens, dot grid, both themes, the type scale |
| `app.js` | store, migration, dates, render, gestures, sheets |
| `sw.js`, `manifest.webmanifest`, `icons/` | the installable/offline layer |
| `serve.sh`, `serve.bat` | LAN dev server (no-store headers), macOS/Linux and Windows |

## Design notes

The look comes from the physical object: warm paper, a dot grid you can
actually see, and one accent that only ever means *this is now*. Dark mode is
the same page at night, so every colour is a token redefined in one block.

The model is deliberately thin. There is one array of entries; the notebook
narrows it, the type of a line decides its page — the Calendar's, or the one
the Journal is reading, which is written in tasks or in notes and shows the
kind it is written in — and on the Journal the page of the notebook narrows it
once more. Today is the one filter that is not a
place at all — it narrows by the day, and so it reads past all three. No
filter ever rewrites an entry, which is why a notebook can be archived without
touching what it holds, why a page is four fields and a convention about
absence, why every claim Today reads is a star or a day — a deadline, the day
a line arrived, the day you chose it — rather than a flag that would need
sweeping, and why the whole store is small enough to read in one
sitting.

## Encryption

On first run over https or `localhost`, bujo asks you to choose a passphrase. It
then makes a random AES-256 key on the device and seals the whole journal with
it; the key is itself stored only wrapped by a key derived from the passphrase
(PBKDF2, 600k rounds). `localStorage` holds ciphertext, and the passphrase is
asked for once a session — where a session is **an hour since you last had bujo
open**. Inside that hour a reload, a return from the background and a fresh
launch all open straight in; an hour after you put it down the journal locks
itself and the passphrase is asked again. The clock restarts every time you
open it or leave it, so a day of picking it up and putting it down never asks
twice. What buys that is the data key sitting on the device in the clear until
the hour runs out, beside the ciphertext it opens: a copy of this phone's
storage taken inside the hour reads the journal without the passphrase, and one
taken after it reads noise. There is no recovery: forget the passphrase and the
journal is gone.
Over plain-http LAN the browser has no WebCrypto, so there the journal stays
unencrypted (and an already-encrypted one cannot be opened).

**Two exports, and the plain one is not a mistake.** **Export journal** writes
plain JSON by design: it is the way back from a bad moment, and what makes it
worth having is that any text editor on any machine opens it, for ever, with
nothing to remember. Keep that file somewhere safe. **Export encrypted** writes
the envelope exactly as `localStorage` holds it — a copy, not a second
encryption — for the copies that leave the house: a cloud drive, a USB stick,
mailing it to yourself. It carries its own salt, wrapped key and ivs, so it
opens on any device rather than only the one that wrote it.

Importing one asks for a passphrase, and the passphrase it wants is **the one
the device that exported the file uses** — not this device's. Each device seals
with a key of its own, and an import leaves that alone: the lines are re-sealed
under the local passphrase on the next save, so the phone goes on unlocking the
way it always did. If you use the same passphrase everywhere, none of this
shows.

A save that fails says so, in a toast that asks you to **export before
reloading**. Sealing happens after the change is on screen and nothing waits
on it, so without that the journal would go on looking saved while nothing
reached the disk, and the loss would only appear on the next load — by which
time the lines would be gone. Export reads the journal in memory, which is
still whole, so exporting and importing that file back is the way out.

**Letting the Keychain type it.** The lock screen is an ordinary password
form — `current-password` on the field, and an out-of-sight account name,
because iOS will not fill a password it has nowhere to file. Save the
passphrase to the Keychain and unlocking becomes a tap and a glance: the
journal is still sealed with the passphrase and nothing is stored any
differently, the phone is just doing the typing.

iOS will not *offer* to save it, though, and the markup cannot make it. Safari
raises that prompt on a real form submission, and this form cancels its own
and removes itself, so there is no navigation for Safari to notice. Add the
entry by hand instead — **Settings → Passwords → +**, website
`mohdejaz.github.io`, username `bujo` — and AutoFill works from then on,
in the installed app as well as in Safari, because the Keychain is the
system's and not the browser's.
