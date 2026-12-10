import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hydrate, serialise } from './migrations';

/**
 * Radicals used to live among the characters: a radical collection was a
 * collection, and a radical you had ticked sat in the learned list beside them.
 * Opening one of those documents has to move all of it across without losing
 * anything — this is the one migration that can quietly drop somebody's work.
 */
describe('a workspace written before radicals had a place of their own', () => {
  const stored = {
    version: 5,
    collections: [
      {
        id: 'a',
        name: 'HSK 1',
        kind: 'char',
        items: ['c好', 'c你'],
        sheet: { perPage: 2 },
        scope: { mode: 'all', from: 1, count: 20 },
        createdAt: 1,
        updatedAt: 2,
      },
      {
        id: 'b',
        name: 'Radicals I keep missing',
        kind: 'radical',
        items: ['r61', 'r85'],
        sheet: { perPage: 5, practiceRows: 2, palette: 'plum' },
        scope: { mode: 'unlearned', from: 1, count: 20 },
        createdAt: 3,
        updatedAt: 4,
      },
    ],
    recall: {
      'c好': { recognise: { s: 3, d: 5, last: 10, due: 20, reps: 1, lapses: 0 } },
      r61: { recognise: { s: 9, d: 5, last: 11, due: 30, reps: 1, lapses: 0 } },
    },
    learned: ['c好', 'r61', 'r85'],
    sheets: [],
    texts: [],
    sets: [],
    plan: null,
    settings: { radicalLimit: 100, hskBand: 2 },
  };
  const state = hydrate(stored);

  it('leaves the character collections alone and makes the radical one a set', () => {
    assert.deepEqual(
      state.collections.map((c) => c.id),
      ['a'],
    );
    assert.deepEqual(
      state.radicals.sets.map((s) => s.id),
      ['b'],
    );
    const set = state.radicals.sets[0];
    assert.deepEqual(set.items, [61, 85]);
    assert.equal(set.name, 'Radicals I keep missing');
    assert.equal(set.sheet.palette, 'plum');
    // "Not yet learned" is "not known yet" now, and five a page is not offered.
    assert.equal(set.scope.mode, 'unknown');
    assert.equal(set.sheet.perPage, 4);
  });

  it('keeps a ticked radical as known, and out of the review book', () => {
    assert.deepEqual(Object.keys(state.recall), ['c好']);
    assert.equal(state.radicals.known[61], 11);
    assert.ok(state.radicals.known[85]);
    assert.ok(![...state.learned].some((id) => id.startsWith('r')));
  });

  it('carries the library filter over to the radicals page', () => {
    assert.equal(state.radicals.limit, 100);
    assert.equal(state.settings.hskBand, 2);
  });

  it('writes the workspace back at the version it has now', () => {
    const written = serialise(state);
    assert.equal(written.version, 11);
    assert.equal(written.radicals.sets.length, 1);
  });
});

/**
 * Words are items since version 7. A document carrying them has to come back
 * with every one of them — dropping them on the way in is exactly what an
 * older build does, and what the server refuses to let it save.
 */
describe('a workspace with words in it', () => {
  const stored = {
    version: 7,
    collections: [
      {
        id: 'w',
        name: 'HSK 1 words',
        items: ['w东西', 'c东', 'w好', 'r61'],
        sheet: {},
        scope: { mode: 'all', from: 1, count: 20 },
        createdAt: 1,
        updatedAt: 2,
      },
    ],
    recall: {
      'w东西': { recognise: { s: 3, d: 5, last: 10, since: 10, due: 20, reps: 1, lapses: 0 } },
      'w好': { recognise: { s: 0.5, d: 5, last: 11, since: 11, due: 12, reps: 1, lapses: 0 } },
    },
    learned: ['w东西'],
    sheets: [],
    texts: [],
    sets: [],
    plan: null,
    settings: {},
  };
  const state = hydrate(stored);

  it('keeps words in collections, beside characters, and nothing else', () => {
    assert.deepEqual(state.collections[0].items, ['w东西', 'c东', 'w好']);
  });

  it('keeps what is known about each word, and counts it as learned the same way', () => {
    assert.deepEqual(Object.keys(state.recall).sort(), ['w东西', 'w好']);
    assert.ok(state.learned.has('w东西'));
    // Asked once and barely held: not learned yet.
    assert.ok(!state.learned.has('w好'));
  });

  it('writes the words back out', () => {
    const written = serialise(state);
    assert.deepEqual(written.collections[0].items, ['w东西', 'c东', 'w好']);
    assert.ok(written.recall['w东西']);
  });
});

/**
 * A passage marks the words you do not know now, rather than every word by
 * its band. The bands are turned off once, for a document from before words,
 * and after that stay however they were left.
 */
describe('the reader marks, from before words', () => {
  it('turns the band marks off in a document from before words, and the unknown words on', () => {
    const s = hydrate({ version: 6, collections: [], settings: { markAbove: true } }).settings;
    assert.equal(s.markAbove, false);
    assert.equal(s.markUnknown, true);
  });

  it('leaves them as they were left in a document from since', () => {
    const s = hydrate({ version: 7, collections: [], settings: { markAbove: true, markUnknown: false } }).settings;
    assert.equal(s.markAbove, true);
    assert.equal(s.markUnknown, false);
  });
});

describe('a word list Claude wrote, from before words were items', () => {
  const list = {
    id: 'doc',
    name: 'At the doctor’s',
    items: ['c挂', 'c号'],
    sheet: {},
    scope: { mode: 'all', from: 1, count: 20 },
    createdAt: 1,
    updatedAt: 1,
    words: [
      { w: '挂号', py: 'guà hào', d: 'to register', hsk: 5, explain: '', examples: [] },
      { w: '我想要…', py: '', d: 'I would like…', hsk: null, explain: '', examples: [] },
      { w: '号', py: 'hào', d: 'number', hsk: 1, explain: '', examples: [] },
    ],
  };

  it('puts its words in as words, once, after its characters', () => {
    const items = hydrate({ version: 6, collections: [list] }).collections[0].items;
    assert.deepEqual(items, ['c挂', 'c号', 'w挂号', 'w号']);
  });

  it('does not put back a word taken out since', () => {
    const items = hydrate({ version: 7, collections: [list] }).collections[0].items;
    assert.deepEqual(items, ['c挂', 'c号']);
  });
});

/**
 * A sheet was eight settings and is a layout and an optional colour now. The
 * colour everybody had by default must not become a choice they never made,
 * or changing the one in Settings would skip every old collection.
 */
describe('a collection written when a sheet had eight settings', () => {
  const sheetOf = (sheet: Record<string, unknown>, settings: Record<string, unknown> = {}) =>
    hydrate({
      version: 9,
      collections: [
        { id: 'a', name: 'A', items: ['c好'], sheet, scope: { mode: 'all', from: 1, count: 20 }, createdAt: 1, updatedAt: 1 },
      ],
      settings,
    });

  it('keeps two a page as Study and takes three or four as Drill', () => {
    assert.equal(sheetOf({ perPage: 2 }).collections[0].sheet.layout, 'study');
    assert.equal(sheetOf({ perPage: 3 }).collections[0].sheet.layout, 'drill');
    assert.equal(sheetOf({ perPage: 4, squareSize: 'small' }).collections[0].sheet.layout, 'drill');
  });

  it('lets the old default colour follow Settings, and keeps a colour picked on purpose', () => {
    assert.equal(sheetOf({ perPage: 2, palette: 'cinnabar', style: 'workbook' }).collections[0].sheet.palette, null);
    assert.equal(sheetOf({ perPage: 2, palette: 'plum' }).collections[0].sheet.palette, 'plum');
    assert.equal(sheetOf({ layout: 'study', palette: 'cinnabar' }).collections[0].sheet.palette, 'cinnabar');
  });

  it("makes the texts' colour the print colour", () => {
    assert.equal(sheetOf({}, { readerPalette: 'pine' }).settings.printPalette, 'pine');
    assert.equal(sheetOf({}).settings.printPalette, 'cinnabar');
  });
});

describe('what has been done with a text, and a shelf’s list (version 11)', () => {
  const base = {
    version: 11,
    collections: [],
    recall: {},
    sheets: [],
    learned: [],
    plan: null,
    settings: {},
    sets: [{ id: 's', name: 'Book', createdAt: 1, study: ['w面包', 'c孔', 5, ''] }],
    texts: [
      {
        id: 't',
        setId: 's',
        lines: [{ zh: '你好。', py: 'nǐ hǎo', en: 'Hello.' }],
        study: { heard: 7, translated: 'yesterday', written: ['孔', 3], answered: [0, -1, 1.5, 2] },
      },
      { id: 'u', lines: [{ zh: '好。', py: 'hǎo', en: 'Good.' }], study: { written: [] } },
    ],
  };

  it('keeps what is well formed and drops the rest', () => {
    const state = hydrate(base);
    assert.deepEqual(state.sets[0]?.study, ['w面包', 'c孔']);
    assert.deepEqual(state.texts.find((t) => t.id === 't')?.study, { heard: 7, written: ['孔'], answered: [0, 2] });
    assert.equal(state.texts.find((t) => t.id === 'u')?.study, undefined);
  });

  it('keeps highlights and notes, and drops the malformed ones', () => {
    const marked = {
      ...base,
      texts: [
        {
          id: 'm',
          lines: [{ zh: '好。', py: 'hǎo', en: 'Good.' }],
          study: { marks: { '0': { at: 5, note: '  remember 了  ' }, '1': { at: 6, off: true }, x: { at: 1 }, '2': { note: 'no time' }, '3': 'nope' } },
        },
      ],
    };
    const state = hydrate(marked);
    assert.deepEqual(state.texts[0]?.study, { marks: { '0': { at: 5, note: 'remember 了' }, '1': { at: 6, off: true } } });
    // and back again unchanged
    assert.deepEqual(hydrate(serialise(state)).texts[0]?.study, state.texts[0]?.study);
  });

  it('writes them back as they are', () => {
    const written = serialise(hydrate(base));
    assert.deepEqual(written.sets[0]?.study, ['w面包', 'c孔']);
    assert.deepEqual(written.texts.find((t) => t.id === 't')?.study, { heard: 7, written: ['孔'], answered: [0, 2] });
  });
});

describe('a text edited by hand (T7)', () => {
  it('keeps when it was edited, and nothing that is not a time', () => {
    const texts = (editedAt: unknown) => hydrate({ version: 11, collections: [], texts: [{ id: 't', lines: [{ zh: '好。', py: 'hǎo', en: 'Good.' }], editedAt }] }).texts;
    assert.equal(texts(1234)[0]?.editedAt, 1234);
    assert.equal('editedAt' in texts('soon')[0]!, false);
  });
});

describe('a shelf that is a book of the shared catalogue', () => {
  const stored = (catalog: unknown) => ({ version: 11, collections: [], sets: [{ id: 's', name: 'Pikachu', createdAt: 1, catalog }] });

  it('keeps which book and which version, and writes them back', () => {
    const state = hydrate(stored({ id: 'b1', version: 3 }));
    assert.deepEqual(state.sets[0]?.catalog, { id: 'b1', version: 3 });
    assert.deepEqual(serialise(state).sets[0]?.catalog, { id: 'b1', version: 3 });
  });

  it('reads anything else as no book, and an old shelf as it was', () => {
    for (const bad of [null, 'b1', { id: 'b1' }, { id: '', version: 1 }, { id: 'b1', version: 0 }, { id: 'b1', version: 1.5 }]) {
      assert.equal('catalog' in (hydrate(stored(bad)).sets[0] ?? {}), false, JSON.stringify(bad));
    }
  });
});

describe('a book read with help, and its helped lines (docs/frank-reading.md)', () => {
  const help = [
    { zh: '蒋丞', py: 'Jiǎng Chéng', en: 'the hero', kind: 'name' },
    { zh: '冷', py: 'lěng', en: 'cold', kind: 'word' },
    { zh: '。', py: '', en: '', kind: 'word' },
  ];
  const stored = (reading: unknown) => ({
    version: 11,
    collections: [],
    sets: [{ id: 's', name: '撒野', createdAt: 1, reading }],
    texts: [{ id: 't', setId: 's', title: 'The new one', lines: [{ zh: '蒋丞冷。', py: '', en: 'Jiang Cheng was cold.', help, lit: 'Jiang Cheng cold.' }] }],
  });

  it('keeps the book’s way of reading and the lines’ help, and writes them back', () => {
    const state = hydrate(stored('help'));
    assert.equal(state.sets[0]?.reading, 'help');
    assert.deepEqual(state.texts[0]?.lines[0]?.help, help);
    assert.equal(state.texts[0]?.lines[0]?.lit, 'Jiang Cheng cold.');
    const back = serialise(state);
    assert.equal(back.sets[0]?.reading, 'help');
    assert.deepEqual(back.texts[0]?.lines[0]?.help, help);
  });

  it('reads anything else as an ordinary book', () => {
    for (const bad of [undefined, null, 'frank', true]) {
      assert.equal('reading' in (hydrate(stored(bad)).sets[0] ?? {}), false, String(bad));
    }
  });
});
