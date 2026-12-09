# 撒野 (巫哲): how this book is written

Read this before writing the next chapter of 撒野. It holds what was settled
with the learner (9 December 2026), so every chapter comes out the same.

## What it is

A book read with help, Ilya Frank's way (`docs/frank-reading.md`): each
paragraph first with the unknown words' pinyin and meaning in the line, then
plain. The session is marked `reading: 'help'` (`texts add --help-reading`).
It is the learner's own reading, never put in the catalogue.

## Source and how much is kept

- The novel: https://www.zhenhunxiaoshuo.com/saye/ (143 chapters plus
  extras; chapter n's page is linked from that index). Read the original
  chapters in the built-in browser with `get_page_text`.
- The learner asked for a short retelling of the main story, not the whole
  novel ("143 главы я хуй знает сколько их читать буду"). **About 3–4 of the
  novel's chapters make one chapter here**, 250–350 characters each, so the
  book is about 35–40 chapters. The quiet stretches (school days, meals,
  banter) go faster, five or six to a chapter; the turns of the story get a
  chapter of their own.
- Keep the people, the order of events and the turns; tell it in our own
  simple sentences, at HSK 1–2 with about 20–25% of the characters helped.
  Never copy the novel's sentences; a famous line (撕票吧) may be kept short.

## Done so far

| Ours | Novel | titleZh | title |
|---|---|---|---|
| 1 | 1–3 | 新来的 | The new one |
| 2 | 3–6 | 同桌 | The desk mate |

Chapters 1–2 were written on the Windows machine (sources in its git-ignored
`.cache/saye/`, built JSON beside them) and tried on a test database; put
them on the learner's account from a machine that has `.env`, or with
HANZI_SITE and HANZI_TOKEN. Next: chapter 3 from the novel's chapter 7.

## The people (names are helped once per chapter, kind `name`)

| 汉字 | pinyin | who (meaning to give) |
|---|---|---|
| 蒋丞 | Jiǎng Chéng | the hero, 17, sent back to his birth father |
| 顾飞 | Gù Fēi | a local guy, his desk mate |
| 顾淼 | Gù Miǎo | Gu Fei's little sister, does not speak |
| 李保国 | Lǐ Bǎoguó | Jiang Cheng's birth father |
| 潘智 | Pān Zhì | Jiang Cheng's best friend from home |
| 李炎 | Lǐ Yán | Gu Fei's friend |
| 老徐 | Lǎo Xú | the class teacher |
| 四中 | Sì Zhōng | No. 4 High School |

## Writing a chapter

The source file is written in the help notation and built into the add
command's JSON by `scripts/texts/help-notation.py` (see its head): every
piece of every line, separated by spaces, `zh=py=meaning=kind`; a function
word as `zh=py`; punctuation bare. Each line is followed by `EN:` (natural
English with the context) and `LIT:` (word for word, in the Chinese order).
A blank line starts a paragraph. Every piece but a function word gets a
meaning, known to the learner or not: the app decides at reading time what
to show.

Then:

```bash
python scripts/texts/help-notation.py <chapter.txt> "<titleZh>" "<title>" > <chapter.json>
npm run -s texts -- add <chapter.json> --set "撒野" --story --help-reading --genre story
```

(`--new-set "撒野"` for the first chapter only.) Words off the HSK lists need
a `vocab` entry, or `add` refuses: add them to the notation file's `VOCAB:`
lines.
