# Reading with help (Ilya Frank's method)

A way of reading a few chosen books, the first of them 撒野 retold at the
learner's level: each paragraph comes twice, first with the meaning of every
word the learner does not know yet written in after it, then the same
paragraph plain, to read on their own. Nothing to tap, no dictionary, no
stopping: the help is already in the line.

Status: the mockup was approved on 9 December 2026 (the "Reading with
help (Frank) — 撒野" design canvas). Being built, step by step below.

## Brief

- **Who and when:** the learner, HSK 1–2, in the evening on the iPad (on its
  side on a table, or in the hand) and on the iPhone, a chapter in one sitting
  of their 20–30 minutes.
- **The job:** read a real, grown-up story a little above their level without
  breaking off: what they do not know is explained right where it stands,
  in its sense in that sentence, and then they read the paragraph again
  without help.
- **Done looks like:** a chapter of 撒野 opens with each paragraph twice, the
  first time sentence by sentence, with pinyin over the unknown words and
  their meanings after them, the second time clean; the words they
  already know carry no help; nothing
  on the page but the text.
- **Not in it:** comics, stories with choices, traditional characters, the
  PDFs, the shared catalogue (撒野 is the learner's own and is never
  published), any change to how other books read.
- **Open questions:** in the list at the end.

## What the method is, and how it is changed here

Frank's books cut the text into short passages. Each passage comes first
"adapted": after a word or phrase, in brackets, its translation literally
and in context, sometimes a short note. Then the same passage comes again
unadapted. The reader never looks anything up; the repetition comes from the
text itself.

Changed here:
- **The help quiet.** The meaning follows the word in the line, as in
  Frank's books, so it reads as reading; but small and in pencil, and the
  pinyin never pushes the characters apart, so the eye keeps to them.
- **Help only on what you do not know.** The app knows each word's level for
  this learner. A word known (level 2 or 3: Known, Solid) gets no help.
  The book's help thins as the learner learns, without rewriting anything.
- **The text is a retelling, not the novel.** Written at the learner's
  level with somewhat more unknown words than an ordinary text, because the
  help carries them (see Writing).
- **Meanings in English,** as everywhere in the app (the standing rule).

## Rules

Each one is one sentence the code implements once.

1. **A word is helped** when its level for the learner is under 2 (new,
   or seen but not known) and it is not a word put aside.
2. **A name is helped once per chapter,** the first time it comes: pinyin
   and who it is ("Jiāng Chéng, the hero"). After that, never.
3. **The help is what the writer wrote for this place in this sentence,**
   never the dictionary's first sense. A phrase that means more than its
   words (一下子, 不得不, 撒野) is helped as one piece.
4. **The help is fixed when the chapter opens.** Marking a word Known while
   reading does not take its help away until the chapter is opened again
   (otherwise the paragraph would jump under the reader's eyes).
5. **A passage is a whole paragraph** of several sentences (about four to
   eight, 60–120 characters), never one sentence: the reader goes through
   the paragraph with help, then reads the whole paragraph again plain. The
   retelling is written in paragraphs of that size.
6. **The plain passage is the page's text:** full reading size, set as a
   book's paragraph, on a well. The helped one is its crib: a little
   smaller, on the page, above it.
7. **The helped passage runs on as a paragraph:** over each helped word
   its pinyin, and right after it its meaning in this sentence, small and in
   pencil, in brackets. It is read through, not looked up. A word and its
   bracket stay together on one line.
   **Holding a sentence** highlights it and floats a card over the text
   under it, which moves nothing: the sentence word for word, keeping the
   Chinese order and grammar ("Sky very cold, wind very big."), and in
   English as a writer would put it, with the context in mind ("It was
   cold, and the wind was strong."). A tap elsewhere, or holding another
   sentence, closes it. Free, as all help is: nothing is counted.
8. **A tap on a word opens its card,** in either passage, as everywhere.
   There is no other control in the text.
9. **Listening reads the plain passages only,** and the highlighter follows
   the sentence there.
10. **A chapter without help data reads as an ordinary chapter.** Nothing
   breaks; it just has no help.

## Writing (the story and add-text skills)

- **Source:** the chapters of 撒野 from the learner (photos or text, as
  `/add-text` takes them). The retelling keeps the story, the people and
  the order of events; it does not quote the novel at length.
- **How much is known:** about 75–80% of the characters counted as read,
  against about 85–90% for an ordinary story. The rest is helped.
- **Length:** a chapter of 250–350 characters of retelling. With the helped
  passage that is 500–700 to read, about 20–25 minutes.
- **Help data per line,** written with the line: the line cut into pieces,
  each with its pinyin and its meaning in this sentence, and a kind (word,
  phrase, name, grammar). Every piece that is not a function word gets a
  meaning, known to the learner or not, because the app decides what to show
  at reading time.
- **Meanings are short:** two to five English words, the sense here ("got
  into trouble", not "to bump; to touch; to meet"). A note only where the
  grammar is the point ("了: it has happened").
- **A word-for-word sentence per line,** beside the ordinary translation:
  English in the Chinese order, keeping its grammar (topic first, no
  invented "is", 了 as "already" or past, measure words as "one"), readable
  but not smoothed.
- **Checked when it comes in:** the pieces joined give the line exactly;
  every piece of Chinese characters, except function words, has a meaning;
  no meaning longer than about 40 characters.

## Data

- `TextLine.help?: Array<{ zh: string; py: string; en: string; kind: 'word' | 'phrase' | 'name' | 'grammar' }>`.
  The pieces, in order, covering the whole line. Function words and
  punctuation are pieces with `en: ''`.
  `TextLine.lit?: string`: the sentence word for word. The natural
  translation is the line's `en`, as now, written with the context in mind.
  Kept in the account with the text, synced as the text's lines are
  (an edit of the lines replaces it; the newer edit wins).
- `TextSet.reading?: 'help'`. The book is read with help. Set by the skill
  when the book is made; the learner can turn it off for the device (below).
  Merged between devices as the set's other fields are.
- On the device: `hanzi.reader.help` = `on | off`, the learner's choice in
  Aa for books that have help. Default on.
- Old data: texts and sets without these fields read as they do now.

## The screen

### The bar
As every chapter: back, the chapter (第三章 撒野 ▾), Listen, Aa, and the
hairline of how far down the chapter you are. Nothing added.

### The chapter's head
第三章, the title, its English, and the quiet line under it gains one fact:
"12 min · 18 words helped".

### The passages
- **Helped passage:** on the page, as a paragraph (not justified: a word
  and its bracket never part, so the right edge is ragged).
  - Chinese at 21px on a phone, 25px on an iPad (the page's size less
    about 12%), line height 1.85: just room for a row of pinyin.
  - Pinyin over each helped piece (`--py`, Fira 11px), centred on it and
    never widening it: the characters keep their spacing.
  - After the piece, a thin space and its meaning in brackets, Fira 13px,
    `--ink-3`.
  - **Held:** the sentence on the highlighter, and a card floating under
    it over the text (`--card`, radius 14, `--shadow`, 10×12 inside): two
    rows, each a pencil label and the text, Fira 14.5px, "Word for word" in
    `--ink-2`, "In English" in `--ink`. Nothing under it moves.
  - Under the chapter's head, once: "Hold a sentence for its translation."
- **Plain passage:** right under it, 8px apart, on a well (`--card-2`,
  radius 14, 8–14px inside), at the page's reading size, line height 1.55, indented two
  characters, as a book's paragraph. No pinyin, no underlines, no marks.
- 20px between one pair and the next, so the pairs read as pairs.

### What goes quiet in this mode
Underlines of unknown words, the new-word glosses in the margin, pinyin over
words, the sentence's English on hold. The tap's word card stays. A
paragraph's picture stays, beside the first passage as in any text (over it,
the column's width, on a phone), with square corners; a tap shows it whole
in a dialog the screen's whole width.

### Aa
The page colour, the type, the size and the spacing as now. In place of
Pinyin, English, Pictures and New-word glosses, one row:
**Help** · With help / Plain. "Plain" reads the book as any other chapter
(for a second reading).

### The end of the chapter
As now: 第三章 · 完, the parts as rows, the next chapter with its cover and
the page's one button. On a phone the parts' tab strip along the bottom is
not shown in this mode: the parts are reached from the end of the chapter.

## Drawing on the page (iPad)

Asked for with the approval: on the iPad, write and draw on the page with
the Pencil (circle a word, underline, a note in the margin), and find it
there next time, on either device.

- **Where:** any chapter on a page 700px or wider (an iPad, either way up).
  A pen button in the bar, between Listen and Aa. Not on a phone: the
  column is too narrow to write in.
- **Drawing:** the pen button pressed, the Pencil draws and a finger still
  scrolls; out of it, nothing draws. A slim tool row drops under the bar:
  Pencil (grey), Pen (blue ink), Highlighter (yellow), Eraser (a whole
  stroke), Undo, and Done. The word card does not open while drawing, nor
  the picture's dialog.
- **What is kept:** the strokes of the whole page: one layer lies over the
  passage, title, pictures and margins included, so the Pencil draws
  anywhere, and the strokes are stored with the chapter (or the part of it
  shown) in the page's own coordinates. The page with help and the plain
  page are laid out differently, so each has its own drawing (keys
  `<first line>wh` and `<first line>w`). Drawings made before, one per
  paragraph, are kept but no longer shown.
- **Text size:** strokes are kept with the column width, size and type they
  were drawn at. At another size they are not drawn (the words would have
  moved under them); the chapter's head says "Your drawing is at another
  text size" with a button that sets that size back.
- **Saved:** in the account with the text's other study records, synced
  between devices; each paragraph's strokes as one record, the later of two
  wins. Points are rounded to a tenth of a pixel and packed, so a page of
  notes stays a few kilobytes.
- **Cleared:** Undo while drawing (this visit's strokes, one at a time);
  Clear in the tool row takes everything drawn on the chapter, with a
  confirmation. (Not under ⋯: a book's chapter has no ⋯ of its own.)
- **Built:** `src/domain/ink.ts` (packing, the frame, the merge),
  `src/features/reader/Ink.tsx` (the layer over each paragraph, the tool
  row). Strokes are kept by the paragraph's first line in the whole
  chapter, `h` after it for the helped passage.

## States

| Ask | Here |
|---|---|
| The book | read with help; with help but this device set to Plain; an ordinary book (unchanged) |
| The chapter | every line has help data; some lines have none (those show plain once); none (reads as ordinary) |
| The learner | knows almost nothing in it (help on most words); knows most (little help); a passage with nothing to help (the helped passage is not shown, only the plain one) |
| A word | new; seen; known; put aside; a name, first time and later |
| Width | 375 phone, 430 phone, 768 iPad portrait, 1024 and 1194 iPad landscape |
| Page | Paper light and dark, Sepia, Night |
| Narrator | none; playing (the plain sentence highlighted); paused |
| Longest real content | a sentence of 30+ characters with five helped pieces; a long English meaning ("to act wild and pick fights") |
| Mid-reading | a word marked Known in its card (its help stays until reopened) |
| Drawing | none; some, at this size; some, at another size; drawing now with each tool; a phone (no pen button) |

## Steps

1. `src/domain/helpReading.ts`: passages, which pieces are helped, the
   names once; tests with real-shaped data.
2. The data: `help` on lines, `reading` on sets, hydration, merge,
   round-trip test, the add command's check.
3. The page: helped and plain passages in `Passage.tsx`, the quiet mode,
   the help fixed at opening. Seen at every width and colour, WebKit too.
4. Aa's Help row and the device choice; the head's line; the phone's tab
   strip.
5. Listening on the plain passages.
6. Drawing on the iPad: the strokes' record and merge, then the layer,
   the tool row and the pen button; seen in WebKit with a pointer of type
   pen.
7. The skills: writing help data, the 75–80% target, the book flag. Then
   the first three chapters of 撒野.

## Settled

- Meanings in English, as the rest of the app (the learner did not ask to
  change it).
- Pinyin only over the helped words; the plain passage has none.
- About 20–25% helped.
