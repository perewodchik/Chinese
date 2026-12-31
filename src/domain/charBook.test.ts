import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOOKS, WCME, bandChoices, bandSpan, bookEntryOf, bySection, chapterEntries, chapterOfSetId, chapterSetId } from './charBook';

describe('books of characters', () => {
  for (const book of BOOKS) {
    it(`${book.title}: every entry has a hint, a reading, a page and a section of its chapter`, () => {
      const seen = new Set<string>();
      for (const e of book.entries) {
        assert.ok(!seen.has(e.c), `${e.c} twice`);
        seen.add(e.c);
        assert.ok(e.hint.trim().length > 10, `${e.c} has no hint`);
        assert.ok(e.py.length > 0 && e.en, `${e.c} has no reading or meaning`);
        const ch = book.chapters.find((c) => c.n === e.ch);
        assert.ok(ch, `${e.c} is in chapter ${e.ch}, which the book does not list`);
        assert.ok(ch.sections.some((s) => s.id === e.sec), `${e.c}: no section ${e.sec}`);
        assert.ok(e.page > 0);
      }
    });

    it(`${book.title}: a chapter's set id comes back to the chapter`, () => {
      for (const ch of book.chapters) assert.equal(chapterOfSetId(chapterSetId(book, ch.n))?.chapter.n, ch.n);
      assert.equal(chapterOfSetId('book-nope-1'), null);
    });
  }

  it('finds a character in its book', () => {
    assert.equal(bookEntryOf('人')?.entry.ch, 2);
    assert.equal(bookEntryOf('龘'), null);
  });

  it('says the span of bands short, and the commonest', () => {
    const lib = { byChar: new Map([['一', { hsk: 1 }], ['二', { hsk: 1 }], ['龙', { hsk: 7 }], ['棕', { hsk: 0 }]]) } as never;
    assert.equal(bandSpan(lib, ['一', '二', '龙', '棕']), 'HSK 1–9, most in 1');
    assert.equal(bandSpan(lib, ['一']), 'HSK 1');
    assert.equal(bandSpan(lib, ['棕']), '');
  });

  it('offers the bands lowest first, off the lists last, each with its count', () => {
    const lib = { byChar: new Map([['一', { hsk: 1 }], ['二', { hsk: 1 }], ['龙', { hsk: 7 }], ['棕', { hsk: 0 }]]) } as never;
    assert.deepEqual(
      bandChoices(lib, ['棕', '龙', '一', '二']).map((b) => `${b.label}: ${b.n}`),
      ['1: 2', '7–9: 1', 'not listed: 1'],
    );
  });

  for (const book of BOOKS) {
    it(`${book.title}: the sections, read through, are the chapter in the book's order, page by page`, () => {
      for (const ch of book.chapters) {
        const entries = chapterEntries(book, ch.n);
        const all = entries.map((e) => e.c);
        const groups = bySection(book, ch.n, all);
        assert.deepEqual(groups.flatMap((g) => g.chars), all);
        assert.deepEqual(groups.filter((g) => g.section).map((g) => g.section), ch.sections, 'each section once, in order');
        assert.ok(entries.every((e, i) => i === 0 || entries[i - 1]!.page <= e.page), `chapter ${ch.n} goes back a page`);
      }
    });
  }

  it('keeps the book’s order whatever order the pile comes in, and drops an empty section', () => {
    assert.deepEqual(
      bySection(WCME, 1, ['二', '色', '一']).map((g) => [g.section?.id ?? null, g.page, g.chars.join('')]),
      [
        [null, 9, '色'],
        ['numbers', 10, '一二'],
      ],
    );
  });
});
