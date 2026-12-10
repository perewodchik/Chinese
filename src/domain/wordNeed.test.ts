import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { CharacterEntry, Library, SyllabusWord, Theme } from '../data/types';
import { bandOf, isName, usesIn, wordNeed } from './wordNeed';

// The real lists, as the app loads them: the score is only as good as what it reads.
const read = <T>(f: string): T[] => {
  const j = JSON.parse(readFileSync(new URL(`../../public/data/${f}`, import.meta.url), 'utf8'));
  return Array.isArray(j) ? j : j.items;
};
const words = read<SyllabusWord>('words.json');
const characters = read<CharacterEntry>('characters.json');
const lib = {
  words,
  characters,
  themes: read<Theme>('themes.json'),
  byWord: new Map(words.map((w) => [w.w, w])),
  byChar: new Map(characters.map((c) => [c.c, c])),
} as unknown as Library;

// Words from a real book (撒野), as its texts gloss them.
const BOOK: Array<[string, string, string]> = [
  ['蒋丞', 'Jiǎng Chéng', 'Jiang Cheng (a name)'],
  ['四中', 'Sì Zhōng', 'No. 4 High School'],
  ['老徐', 'Lǎo Xú', 'Old Xu (a teacher)'],
  ['哨笛', 'shàodí', 'tin whistle'],
  ['剃头', 'tìtóu', 'to shave the head'],
  ['撕票', 'sī piào', 'to kill a hostage'],
  ['领养', 'lǐngyǎng', 'to adopt'],
  ['晕倒', 'yūndǎo', 'to faint'],
  ['烤肉', 'kǎoròu', 'barbecue'],
  ['十七', 'shíqī', 'seventeen'],
  ['回家', 'huí jiā', 'to go home'],
  ['吃饭', 'chīfàn', 'eating'],
  ['还有', 'hái yǒu', 'and also'],
];
const need = (w: string, uses = 0) => {
  const [, py, d] = BOOK.find((x) => x[0] === w)!;
  return wordNeed(lib, { w, py, d, uses });
};

describe('how much a book word is needed now', () => {
  it('stays within 0 to 10, in tenths', () => {
    for (const [w] of BOOK) {
      const n = need(w);
      assert.ok(n >= 0 && n <= 10, w);
      assert.equal(Math.round(n * 10) / 10, n, w);
    }
  });

  it('tells names from words', () => {
    assert.ok(isName('Jiǎng Chéng', 'Jiang Cheng (a name)'));
    assert.ok(isName('Sì Zhōng', 'No. 4 High School'));
    assert.ok(!isName('shíqī', 'seventeen'));
    assert.equal(bandOf(lib, '蒋丞', 'Jiǎng Chéng', 'Jiang Cheng (a name)'), 'name');
    assert.equal(bandOf(lib, '回家', 'huí jiā', 'to go home'), 'other');
    assert.equal(bandOf(lib, '领养', 'lǐngyǎng', 'to adopt'), 7);
  });

  it('puts everyday words before rare ones, and names last', () => {
    for (const everyday of ['十七', '回家', '吃饭', '还有'])
      for (const rare of ['哨笛', '剃头', '撕票', '领养', '晕倒']) assert.ok(need(everyday) > need(rare) + 2, `${everyday} over ${rare}`);
    for (const name of ['蒋丞', '四中', '老徐']) assert.ok(need(name) < 2, name);
    assert.ok(need('烤肉') > need('撕票'));
  });

  it('puts the low bands first among listed words', () => {
    const band = (b: number) => words.find((w) => w.hsk === b && !w.top)!;
    const at = (w: SyllabusWord) => wordNeed(lib, { w: w.w, py: w.py, d: w.d });
    assert.ok(at(band(1)) > at(band(3)));
    assert.ok(at(band(3)) > at(band(5)));
    assert.ok(at(band(5)) > at(band(7)));
  });

  it('counts a word the book keeps using for more', () => {
    assert.ok(need('烤肉', 6) > need('烤肉', 1));
    assert.equal(usesIn(['他回家了。我也回家。', '回家吧'], '回家'), 3);
  });
});
