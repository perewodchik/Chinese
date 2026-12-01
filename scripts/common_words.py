"""
The thousand commonest words, each with up to three example sentences.

The learner asked for the top 1000 words with two or three examples each.
words.json already holds every syllabus word, band by band, with two examples
for bands 1-4; what it does not hold is how common a word is across bands.
This step adds that, in place, to the words.json build_data.py wrote:

- `top`: the word's place among the thousand commonest, 1 for 的. The rank is
  complete-hsk-vocabulary's frequency rank (`q`, the same file and commit the
  lists come from), so the order is the corpus's and not the bands'.
- `ex`: up to three sentences for each of those words, whatever its band. The
  ones a word already has are kept first; new ones come from Tatoeba, chosen
  as pick_examples chooses (the fewest words harder than this one, then the
  shortest), and transcribed as build_data transcribes the rest.

Nothing else in the file changes. A word of the thousand that Tatoeba has no
clean sentence for keeps what it had (the build log says how many).

    python3 scripts/common_words.py      # after build_data.py; reads .cache/
"""
from __future__ import annotations

import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
import build_data  # noqa: E402
import hsk_words  # noqa: E402

TOP = 1000

# Where Tatoeba's sentences use the character in a reading the word is not:
# 地 is dì, "ground", but its sentences have the particle de (高兴地玩); 得 is
# the particle de, but 你得走了 is děi; every sentence for 间 is 时间. These
# three get sentences written for the reading they are listed with.
OVERRIDE = {
    "地": [("他坐在地上。", "tā zuò zài dì shang", "He is sitting on the ground."),
           ("地上有一本书。", "dì shang yǒu yì běn shū", "There is a book on the floor."),
           ("这块地很大。", "zhè kuài dì hěn dà", "This piece of land is very big.")],
    "得": [("她跑得很快。", "tā pǎo de hěn kuài", "She runs fast."),
           ("你说得很好。", "nǐ shuō de hěn hǎo", "You speak very well."),
           ("他写得很漂亮。", "tā xiě de hěn piào liang", "He writes beautifully.")],
    "间": [("这间房子很大。", "zhè jiān fáng zi hěn dà", "This room is very big."),
           ("我住在那间屋子里。", "wǒ zhù zài nà jiān wū zi li", "I live in that room."),
           ("这间教室很新。", "zhè jiān jiào shì hěn xīn", "This classroom is new.")],
}
EXAMPLES = 3
OUT = os.path.join(build_data.ROOT, "public", "data", "words.json")


def main() -> None:
    doc = json.load(open(OUT, encoding="utf-8"))
    words = doc["items"]
    src = json.load(open(os.path.join(build_data.CACHE, hsk_words.SOURCE_FILE), encoding="utf-8"))
    rank = {e["s"]: e.get("q") or 999_999 for e in src}

    ranked = sorted((w for w in words if w["w"] in rank), key=lambda w: (rank[w["w"]], w["hsk"], w["w"]))
    top = ranked[:TOP]
    for w in words:
        w.pop("top", None)
    for i, w in enumerate(top, 1):
        w["top"] = i

    ced = build_data.load_cedict()
    pairs = build_data.load_sentence_pairs(build_data.traditional_only(ced))
    chars = json.load(open(os.path.join(build_data.ROOT, "public", "data", "characters.json"), encoding="utf-8"))
    char_py = {c["c"]: (c["py"][0] if isinstance(c["py"], list) else c["py"]) for c in chars["items"] if c.get("py")}
    char_py.update(build_data.SENTENCE_READING)
    # Each word's chosen reading first, so a sentence with 东西 says dōng xi, as the word does.
    chosen = dict(ced)
    for w in words:
        if len(w["w"]) > 1:
            chosen[w["w"]] = [{"py": w["py"], "defs": [w["d"]]}] + ced.get(w["w"], [])

    band = {w["w"]: w["hsk"] for w in words}
    want = {w["w"] for w in top}
    seg = hsk_words.Segmenter(set(band) | {k for k in ced if 2 <= len(k) <= 4 and hsk_words.CJK.match(k)})
    by_word: dict[str, list[tuple]] = {}
    seen: set[str] = set()
    for zh, en in pairs:
        key = "".join(c for c in zh if "一" <= c <= "鿿")
        if key in seen or hsk_words.GRIM.search(en):
            continue
        seen.add(key)
        tokens = seg.cut(zh)
        for t in set(tokens):
            if t not in want:
                continue
            above = sum(1 for x in tokens if x != t and band.get(x, 99) > band[t])
            by_word.setdefault(t, []).append((above, len(zh), zh, en))

    added = short = 0
    for w in top:
        have = list(w.get("ex", []))
        keys = {"".join(c for c in e["zh"] if "一" <= c <= "鿿") for e in have}
        for _, _, zh, en in sorted(by_word.get(w["w"], [])):
            if len(have) >= EXAMPLES:
                break
            k = "".join(c for c in zh if "一" <= c <= "鿿")
            # A space inside a sentence (天气真好 ！) breaks the games that cut it into words.
            if k in keys or any(c.isspace() for c in zh):
                continue
            keys.add(k)
            have.append({"zh": zh, "py": build_data.sentence_pinyin(zh, chosen, char_py), "en": en})
            added += 1
        if w["w"] in OVERRIDE:
            have = [{"zh": zh, "py": py, "en": en} for zh, py, en in OVERRIDE[w["w"]]]
        if have:
            w["ex"] = have
        if len(have) < 2:
            short += 1

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, separators=(",", ":"))
    print(f"top {len(top)} words: {added} examples added, {short} with fewer than two, "
          f"{os.path.getsize(OUT) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
