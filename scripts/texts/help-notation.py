"""
A chapter of a book read with help (docs/frank-reading.md), from the notation
it is written in, to the JSON `texts add --help-reading` takes.

The notation, one sentence a line:

    蒋丞=Jiǎng Chéng=Jiang Cheng=name 坐=zuò=sat 了=le 火车=huǒchē=the train 。
    EN: Jiang Cheng took the train.
    LIT: Jiang Cheng sat already the train.

- pieces are separated by a space; a new piece starts only at a Chinese
  character or Chinese punctuation, so pinyin and meanings may hold spaces;
- each piece is `zh=py=meaning=kind` (kind: word, the default, or phrase,
  name, grammar), `zh=py` for a function word, or bare punctuation;
- `EN:` the sentence as English says it, `LIT:` word for word;
- a blank line starts a new paragraph;
- `VOCAB: 词=cí=meaning` lines anywhere give the chapter's off-list words.

Usage: python scripts/texts/help-notation.py <file> "<titleZh>" "<title>"
"""

import json
import re
import sys

sys.stdout.reconfigure(encoding='utf-8')


PIECE = re.compile(r' +(?=[　-〿一-鿿＀-￯“”‘’])')


def piece(token: str) -> dict:
    parts = token.split('=')
    zh = parts[0]
    py = parts[1] if len(parts) > 1 else ''
    en = parts[2] if len(parts) > 2 else ''
    kind = parts[3] if len(parts) > 3 else 'word'
    return {'zh': zh, 'py': py, 'en': en, 'kind': kind}


def main() -> None:
    path, title_zh, title = sys.argv[1], sys.argv[2], sys.argv[3]
    lines, vocab, new_para = [], [], False
    for raw in open(path, encoding='utf-8').read().splitlines():
        row = raw.strip()
        if not row:
            new_para = bool(lines)
            continue
        if row.startswith('VOCAB:'):
            w, py, d = row[6:].strip().split('=')
            vocab.append({'w': w, 'py': py, 'd': d})
        elif row.startswith('EN:'):
            lines[-1]['en'] = row[3:].strip()
        elif row.startswith('LIT:'):
            lines[-1]['lit'] = row[4:].strip()
        else:
            help_ = [piece(t.strip()) for t in PIECE.split(row) if t.strip()]
            line = {
                'zh': ''.join(p['zh'] for p in help_),
                'py': ' '.join(p['py'] for p in help_ if p['py']),
                'en': '',
                'help': help_,
            }
            if new_para:
                line['p'] = True
                new_para = False
            lines.append(line)
    for i, l in enumerate(lines):
        if not l['en'] or not l.get('lit'):
            sys.exit(f'line {i + 1} ({l["zh"]}) has no EN: or LIT:')
    text = {'title': title, 'titleZh': title_zh, 'lines': lines, 'vocab': vocab, 'questions': [], 'grammar': [], 'note': ''}
    json.dump({'texts': [text]}, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
