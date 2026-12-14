import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { CharacterEntry, ComponentGloss, Library } from '../data/types';
import { bookEntryOf, chapterEntries, WCME } from './charBook';
import { keyGloss, keyMap, partTies, sameKey, wordsOf } from './charKeys';

const data = JSON.parse(readFileSync('public/data/characters.json', 'utf8')) as {
  items: CharacterEntry[];
  components: Record<string, ComponentGloss>;
};
const chars = data.items;
const lib: Library = {
  characters: chars,
  themes: [],
  components: data.components,
  strokes: {},
  byChar: new Map(chars.map((c) => [c.c, c])),
  words: [],
  byWord: new Map(),
};
const c = (ch: string) => lib.byChar.get(ch)!;

describe('characters by key', () => {
  it('groups a pile by key, the biggest family first, and keeps the loners apart', () => {
    const m = keyMap(lib, ['他', '好', '你', '她', '们', '数', '龘']);
    assert.deepEqual(
      m.groups.map((g) => [g.key, g.chars.map((x) => x.c).join('')]),
      [
        ['亻', '他你们'],
        ['女', '好她'],
      ],
    );
    assert.deepEqual(
      m.loners.map((x) => x.c),
      ['数'],
    );
    assert.deepEqual(m.unknown, ['龘']);
  });

  it('book chapter 2 is mostly people: 亻 is its biggest key', () => {
    const pile = chapterEntries(WCME, 2).map((e) => e.c);
    const m = keyMap(lib, pile);
    assert.equal(m.groups[0].key, '亻');
    const placed = m.groups.reduce((n, g) => n + g.chars.length, 0) + m.loners.length + m.unknown.length;
    assert.equal(placed, pile.length);
  });

  it('ties characters by a part that is not the key, each named once', () => {
    assert.deepEqual(partTies(lib, c('他'), ['他', '她', '你', '地']), [{ part: '也', chars: ['她', '地'] }]);
    assert.deepEqual(partTies(lib, c('你'), ['他', '她']), []);
  });

  it('finds the others with the same key', () => {
    assert.deepEqual(sameKey(lib, c('他'), ['你', '他', '好', '们']), ['你', '们']);
  });

  it('glosses a key by its first sense', () => {
    assert.ok(keyGloss(lib, '女').length > 0);
    assert.ok(!keyGloss(lib, '女').includes(';'));
  });
});

describe('a character’s words', () => {
  it('puts the book’s words first and shows a word in both once, as the book’s', () => {
    const found = bookEntryOf('数');
    assert.ok(found);
    const words = wordsOf(c('数'), found.entry);
    const book = words.filter((w) => w.book).map((w) => w.w);
    assert.deepEqual(book, found.entry.words.map((w) => w.w));
    assert.equal(new Set(words.map((w) => w.w)).size, words.length);
    assert.ok(words.findIndex((w) => !w.book) === -1 || words.findIndex((w) => !w.book) >= book.length);
  });

  it('is the common words alone for a character in no book', () => {
    const words = wordsOf(c('吃'), null);
    assert.equal(words.length, c('吃').words.length);
    assert.ok(words.every((w) => !w.book));
  });
});
