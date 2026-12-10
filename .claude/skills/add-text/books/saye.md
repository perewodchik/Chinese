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
| 3 | 7–9 | 学霸 | The star student |
| 4 | 10–11 | 别处的故乡 | A home somewhere else |
| 5 | 12–14 | 借来的外套 | The borrowed coat |

All five are on the learner's account (9 December 2026), in the session 撒野.
Chapters 3–5 were written again the same day, denser, to the learner's
target of **85–90% known** (87%, 90%, 90%, measured with the chapters before
counted as met): keep the novel's own words (讽刺, 下马威, 麻木, 扬言, 稀里哗啦)
rather than paraphrasing them into HSK 1–2, and cut sentences made only of
known characters. That makes a chapter 450–600 characters. Measure with
`check` before adding; a chapter already on the account counts its own
characters as known, so take it off first (`npm run texts -- remove <id>`).
Their notation sources are in the Windows machine's
git-ignored `.cache/saye/`. Pictures: chapter 1's six are on; the rest wait
until the learner asks. Next: chapter 6 from the novel's chapter 15
(`https://www.zhenhunxiaoshuo.com/7992.html`; chapter n is `7964 + 2(n−1)`).
New people met in 3–5: 王旭 (the class's self-made boss), 周敬 (in front,
talks too much), 老鲁 (the loud English teacher), 猴子 (a local thug),
李辉 and 李倩 (Jiang Cheng's brother and sister), 丁竹心 (心姐, Gu Fei's
old neighbour), Gu Fei's mother.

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

## Pictures: the style

Chosen with the learner (9 December 2026): **a cinematic gouache**, like
stills from a quiet art-house film. Not anime or manga, and nothing like the
official 撒野 art or the donghua.

- **Palette:** cold and muted (grey-blue snow, concrete, dusk, dirty white),
  with **one warm spot** a picture: the light of Gu Fei's shop, the barbecue
  fire, a street lamp, an orange jacket. The warmth grows as the book goes
  on: almost none in the first chapters, more and more towards the end.
- **Texture:** visible brush strokes and paper grain, soft edges, matte, no
  gloss, no hard digital outlines.
- **Framing:** a film's. Mostly wide shots, small figures in a big winter
  town; close-ups only at the turns. A low sun, fog, steam from breath.
- **Places:** a northern steel-mill town: five-storey blocks, tangled wires,
  little shops with plastic door curtains, an old school with wooden floors,
  a frozen lake, a railway station.
- **The people, the same in every picture:**
  - 蒋丞: 17, slim, black down jacket, knit cap, tired, slightly drooping
    eyes, a face mask pulled down to the chin;
  - 顾飞: 17, tall, long straight legs, a very short buzz cut with music
    notes shaved on the sides (a bass clef on one, a rest on the other), a
    grey sweater, a black motorbike;
  - 顾淼: about 10, shaved head, a green knit hat with little pink flowers, a
    blue boy's jacket, big dark eyes, always with her skateboard;
  - 李保国: in his fifties, a fur hat with ear flaps, stained fingers, a
    cigarette.

Fooocus (Juggernaut XL), style block to put after the scene:

> cinematic gouache painting, film still, muted cold palette of grey-blue
> and dirty white, one warm orange light source, visible brush strokes,
> paper texture, soft edges, matte, quiet melancholy, northern Chinese
> industrial town in winter, wide shot, atmospheric fog

Negative: `anime, manga, cel shading, glossy, 3d render, photo, hard
outlines, oversaturated, text, watermark`.
