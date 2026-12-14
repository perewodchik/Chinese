import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BOOKS, bandLine, bandSpan, bookEntryOf, chapterOfSetId, chapterSetId } from './charBook';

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

  it('writes the bands lowest first, off the lists last', () => {
    assert.equal(bandLine(new Map([[0, 1], [7, 2], [1, 20]])), 'HSK 1: 20, HSK 7–9: 2, off the lists: 1');
  });
});
