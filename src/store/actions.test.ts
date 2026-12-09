import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_SCOPE, type Collection } from '../domain/collection';
import { DEFAULT_RADICAL_SCOPE } from '../domain/radicals/sets';
import { DEFAULT_RADICAL_SHEET } from '../domain/radicals/sheet';
import { defaultSheet } from '../domain/sheet';
import { shelfEntries, shelve, taughtTexts, type GeneratedText, type TextPlan } from '../domain/text';
import { coalesce, reduce, type Action } from './actions';
import { mergeStates } from './merge';
import { emptyState, type AppState } from './state';

const collection = (id: string, items: string[], at = 1): Collection => ({
  id,
  name: id,
  items,
  sheet: defaultSheet(),
  scope: { ...DEFAULT_SCOPE },
  createdAt: at,
  updatedAt: at,
});

const plan = (id: string): TextPlan => ({
  id,
  name: id,
  createdAt: 1,
  setId: null,
  basis: [],
  basisCount: 150,
  met: [],
  supplement: '',
  script: 'simplified',
  specs: [],
  response: '',
  step: 'plan',
});

const run = (state: AppState, ...actions: Action[]) => actions.reduce(reduce, state);

describe('reduce', () => {
  it('keeps what another device added when a reorder is replayed', () => {
    const start = run(emptyState(), { type: 'collection/create', collection: collection('c', ['c一', 'c二', 'c三']) });
    const elsewhere = run(start, { type: 'collection/addItems', id: 'c', items: ['c四'], at: 2 });
    const replayed = run(elsewhere, { type: 'collection/reorder', id: 'c', items: ['c三', 'c一', 'c二'], at: 3 });
    assert.deepEqual(replayed.collections[0].items, ['c三', 'c一', 'c二', 'c四']);
  });

  it('adds nothing when what it adds is already there', () => {
    const start = run(emptyState(), { type: 'collection/create', collection: collection('c', ['c好']) });
    assert.equal(run(start, { type: 'collection/addItems', id: 'c', items: ['c好'], at: 2 }), start);
  });

  it('does not count the marks on one sheet twice', () => {
    const sheet = { id: 's', name: 'From memory', items: ['c好'], printedAt: 1, gradedAt: null };
    const mark: Action = { type: 'sheet/grade', id: 's', results: [{ id: 'c好', rating: 'good' }], at: 10 };
    const twice = run(emptyState(), { type: 'sheet/record', sheet }, mark, mark);
    assert.equal(twice.recall['c好'].write?.reps, 1);
  });

  it('keeps the day a character was first marked when it is marked again', () => {
    const tick: Action = { type: 'recall/setLearned', ids: ['c好'], value: true, at: 1_000 };
    const marked = run(emptyState(), tick);
    // Missed twice, so it no longer counts as learned — and ticking it again
    // is a renewed claim about the same character, not a new one.
    const miss: Action = {
      type: 'recall/grade',
      results: [{ id: 'c好', skill: 'recognise', rating: 'again' }],
      at: 5_000,
    };
    const missed = run(marked, miss, { ...miss, at: 6_000 });
    const again = run(missed, { type: 'recall/setLearned', ids: ['c好'], value: true, at: 9_000 });
    assert.equal(again.recall['c好'].recognise?.since, 1_000);
    assert.equal(again.recall['c好'].recognise?.last, 9_000);
  });

  it('adds a text once however many times the action is replayed', () => {
    const text = {
      id: 't',
      title: 'A day',
      titleZh: '一天',
      topic: '',
      length: 'short' as const,
      level: 'edge' as const,
      genre: 'story' as const,
      createdAt: 1,
      model: 'Claude',
      lines: [{ zh: '你好。', py: 'nǐ hǎo.', en: 'Hello.' }],
      vocab: [],
      questions: [],
      grammar: [],
      note: '',
      teach: [],
      glosses: {},
      basis: [],
      read: false,
    };
    const add: Action = { type: 'text/add', texts: [text], newSet: { id: 'set', name: 'Week one', createdAt: 1 } };
    const twice = run(emptyState(), add, add);
    assert.equal(twice.texts.length, 1);
    assert.equal(twice.sets.length, 1);
  });

  it('leaves a writing session alone when the change was meant for another one', () => {
    const state = run(emptyState(), { type: 'plan/start', plan: plan('mine') });
    const after = run(state, { type: 'plan/patch', planId: 'other', patch: { name: 'Renamed' } }, { type: 'plan/discard', planId: 'other' });
    assert.equal(after.plan?.name, 'mine');
  });

  it('takes away the claim when a character is unticked, but not what was earned', () => {
    const ticked = run(emptyState(), { type: 'recall/setLearned', ids: ['c好'], value: true, at: 1 });
    assert.ok(ticked.learned.has('c好'));

    const written = run(ticked, { type: 'recall/grade', results: [{ id: 'c好', skill: 'write', rating: 'good' }], at: 2 });
    const unticked = run(written, { type: 'recall/setLearned', ids: ['c好'], value: false, at: 3 });
    assert.equal(unticked.learned.has('c好'), false);
    assert.equal(unticked.recall['c好'].recognise, undefined);
    assert.ok(unticked.recall['c好'].write);
  });
});

describe('coalesce', () => {
  it('folds a run of edits to one collection into one action with the same effect', () => {
    const start = run(emptyState(), { type: 'collection/create', collection: collection('c', []) });
    const a: Action = { type: 'collection/update', id: 'c', patch: { name: 'Food' }, at: 2 };
    const b: Action = { type: 'collection/update', id: 'c', patch: { sheet: { layout: 'drill' } }, at: 3 };
    const c: Action = { type: 'collection/update', id: 'c', patch: { sheet: { palette: 'pine' } }, at: 4 };

    const ab = coalesce(a, b);
    assert.ok(ab);
    const abc = coalesce(ab, c);
    assert.ok(abc);
    assert.deepEqual(run(start, abc), run(start, a, b, c));
  });

  it('keeps apart what cannot be folded', () => {
    const rename = (id: string): Action => ({ type: 'collection/update', id, patch: { name: 'x' }, at: 1 });
    assert.equal(coalesce(rename('c'), rename('d')), null);
    const grade: Action = { type: 'recall/grade', results: [], at: 1 };
    assert.equal(coalesce(grade, grade), null);
  });
});

describe('mergeStates', () => {
  it('keeps everything from both sides, and the later review of a character both have', () => {
    const account = run(
      emptyState(),
      { type: 'collection/create', collection: collection('pc', ['c好']) },
      { type: 'recall/grade', results: [{ id: 'c好', skill: 'recognise', rating: 'good' }], at: 100 },
    );
    const browser = run(
      emptyState(),
      { type: 'collection/create', collection: collection('old', ['c人']) },
      { type: 'recall/grade', results: [{ id: 'c好', skill: 'recognise', rating: 'again' }], at: 200 },
      { type: 'recall/grade', results: [{ id: 'c人', skill: 'write', rating: 'good' }], at: 50 },
    );

    const merged = mergeStates(account, browser);
    assert.deepEqual(
      merged.collections.map((c) => c.id),
      ['pc', 'old'],
    );
    assert.equal(merged.recall['c好'].recognise?.last, 200);
    assert.equal(merged.recall['c人'].write?.last, 50);
  });
});

describe('a book of the shared catalogue', () => {
  const shelf = (catalog?: { id: string; version: number }) => ({ id: 's', name: 'Pikachu', createdAt: 1, ...(catalog && { catalog }) });

  it('marks a shelf as the book it was published as', () => {
    const state = run({ ...emptyState(), sets: [shelf()] }, { type: 'set/catalog', id: 's', catalog: { id: 'b1', version: 2 } });
    assert.deepEqual(state.sets[0]?.catalog, { id: 'b1', version: 2 });
  });

  it('keeps the newer version of the book when two devices meet', () => {
    const merged = (a?: { id: string; version: number }, b?: { id: string; version: number }) =>
      mergeStates({ ...emptyState(), sets: [shelf(a)] }, { ...emptyState(), sets: [shelf(b)] }).sets[0]?.catalog;
    assert.deepEqual(merged({ id: 'b1', version: 1 }, { id: 'b1', version: 2 }), { id: 'b1', version: 2 });
    assert.deepEqual(merged({ id: 'b1', version: 3 }, { id: 'b1', version: 2 }), { id: 'b1', version: 3 });
    assert.deepEqual(merged(undefined, { id: 'b1', version: 1 }), { id: 'b1', version: 1 });
    assert.equal(merged(undefined, undefined), undefined);
  });
});

describe('a book read with help', () => {
  it('stays read with help when two devices meet, whichever had it', () => {
    const shelf = (reading?: 'help') => ({ id: 's', name: '撒野', createdAt: 1, ...(reading && { reading }) });
    const merged = (a?: 'help', b?: 'help') => mergeStates({ ...emptyState(), sets: [shelf(a)] }, { ...emptyState(), sets: [shelf(b)] }).sets[0]?.reading;
    assert.equal(merged(undefined, 'help'), 'help');
    assert.equal(merged('help', undefined), 'help');
    assert.equal(merged(undefined, undefined), undefined);
  });
});

describe('radicals', () => {
  it('adds a radical to a set once, however often the change is replayed', () => {
    const set = {
      id: 'r',
      name: 'Hands and water',
      items: [64],
      sheet: DEFAULT_RADICAL_SHEET,
      scope: { ...DEFAULT_RADICAL_SCOPE },
      createdAt: 1,
      updatedAt: 1,
    };
    const add: Action = { type: 'radicals/add', id: 'r', items: [85, 64], at: 2 };
    const twice = run(emptyState(), { type: 'radicals/create', set }, add, add);
    assert.deepEqual(twice.radicals.sets[0].items, [64, 85]);
  });

  it('keeps the moment a radical was first marked known', () => {
    const state = run(
      emptyState(),
      { type: 'radicals/setKnown', items: [85], value: true, at: 5 },
      { type: 'radicals/setKnown', items: [85], value: true, at: 9 },
    );
    assert.equal(state.radicals.known[85], 5);
  });
});

describe('text collections', () => {
  const text = (id: string, setId?: string, createdAt = 1): GeneratedText => ({
    id,
    setId,
    title: id,
    titleZh: id,
    topic: '',
    length: 'short',
    level: 'edge',
    genre: 'story',
    createdAt,
    model: 'test',
    lines: [{ zh: '你好。', py: 'nǐ hǎo', en: 'Hello.' }],
    vocab: [],
    questions: [],
    grammar: [],
    note: '',
    teach: [],
    glosses: {},
    basis: [],
    read: false,
  });
  const start = (): AppState => ({
    ...emptyState(),
    sets: [
      { id: 'a', name: 'A', createdAt: 1 },
      { id: 'b', name: 'B', createdAt: 2 },
    ],
    texts: [text('a1', 'a', 1), text('a2', 'a', 2), text('b1', 'b', 3), text('loose')],
  });

  it('merges whole sets and loose texts into a new one, and drops the sets it empties', () => {
    const state = run(start(), {
      type: 'texts/collect',
      textIds: ['b1', 'loose', 'a1'],
      set: { id: 'n', name: 'Merged', createdAt: 5, order: ['b1', 'loose', 'a1'] },
    });
    assert.deepEqual(
      state.sets.map((s) => s.id),
      ['n', 'a'],
    );
    assert.deepEqual(shelve(state.texts, state.sets).bySet.get('n')?.map((t) => t.id), ['b1', 'loose', 'a1']);
  });

  it('adds to an existing set in the order it is given', () => {
    const state = run(start(), {
      type: 'texts/collect',
      textIds: ['b1'],
      set: { id: 'a', name: 'A', createdAt: 1, order: ['a2', 'a1', 'b1'] },
    });
    assert.deepEqual(state.sets.map((s) => s.id), ['a']);
    assert.deepEqual(shelve(state.texts, state.sets).bySet.get('a')?.map((t) => t.id), ['a2', 'a1', 'b1']);
  });

  it('reads a reordered set in its new order, with newcomers after', () => {
    const state = run(start(), { type: 'set/reorder', id: 'a', order: ['a2'] });
    assert.deepEqual(shelve(state.texts, state.sets).bySet.get('a')?.map((t) => t.id), ['a2', 'a1']);
  });

  it('keeps everything done with a text, from either side, and never undoes it', () => {
    let state = run(start(), { type: 'text/study', id: 'a1', study: { heard: 5, written: ['好'] } });
    state = run(state, { type: 'text/study', id: 'a1', study: { heard: 3, written: ['你'], answered: [1], copied: 12 } });
    state = run(state, { type: 'text/study', id: 'a1', study: { copied: 4 } });
    assert.deepEqual(state.texts.find((t) => t.id === 'a1')?.study, { heard: 5, written: ['好', '你'], answered: [1], copied: 12 });
    const other = run(start(), { type: 'text/study', id: 'a1', study: { translated: 9, answered: [0] } });
    const merged = mergeStates(state, other).texts.find((t) => t.id === 'a1')?.study;
    assert.deepEqual(merged, { heard: 5, translated: 9, written: ['好', '你'], answered: [1, 0], copied: 12 });
  });

  it('keeps a pasted text’s explanation from either device, whichever was read more', () => {
    const bare = (): AppState => ({ ...start(), texts: start().texts.map((t) => (t.id === 'a1' ? { ...t, model: 'paste', lines: [{ zh: '你好。', py: 'nǐ hǎo', en: '' }] } : t)) });
    const explained = run(bare(), {
      type: 'text/explain',
      id: 'a1',
      patch: { lines: [{ zh: '你好。', py: 'nǐ hǎo', en: 'Hello.' }], vocab: [], questions: [], grammar: [], note: 'Say it warmly.', title: 'Hello', model: 'explained' },
      at: 3,
    });
    const readMore = run(bare(), { type: 'text/markRead', id: 'a1', at: 5 });
    for (const merged of [mergeStates(explained, readMore), mergeStates(readMore, explained)]) {
      const t = merged.texts.find((x) => x.id === 'a1')!;
      assert.equal(t.lines[0]!.en, 'Hello.');
      assert.equal(t.note, 'Say it warmly.');
      assert.equal(t.reads, 1);
    }
  });

  it('keeps the text as it was edited last, on whichever device', () => {
    const fix = (zh: string, at: number): Action => ({ type: 'text/edit', id: 'a1', patch: { lines: [{ zh, py: '', en: '' }], title: zh, titleZh: zh }, at });
    const early = run(start(), fix('你好！', 5), { type: 'text/markRead', id: 'a1', at: 6 });
    const late = run(start(), fix('您好。', 9));
    for (const merged of [mergeStates(early, late), mergeStates(late, early)]) {
      const t = merged.texts.find((x) => x.id === 'a1')!;
      assert.equal(t.lines[0]!.zh, '您好。');
      assert.equal(t.editedAt, 9);
      assert.equal(t.reads, 1);
    }
  });

  it('keeps the answers written to a text’s questions, an edit over the answer before it', () => {
    let state = run(start(), { type: 'text/study', id: 'a1', study: { answered: [0], answers: { '0': '在家' } } });
    state = run(state, { type: 'text/study', id: 'a1', study: { answered: [1], answers: { '1': '吃饭' } } });
    state = run(state, { type: 'text/study', id: 'a1', study: { answered: [0], answers: { '0': '在家里' } } });
    assert.deepEqual(state.texts.find((t) => t.id === 'a1')?.study, { answered: [0, 1], answers: { '0': '在家里', '1': '吃饭' } });
  });

  it('keeps a shelf’s own list of things to learn, once each, and takes them off again', () => {
    let state = run(start(), { type: 'set/study', id: 'a', items: ['w你好', 'c好'], add: true });
    state = run(state, { type: 'set/study', id: 'a', items: ['c好', 'w谢谢'], add: true });
    assert.deepEqual(state.sets.find((s) => s.id === 'a')?.study, ['w你好', 'c好', 'w谢谢']);
    state = run(state, { type: 'set/study', id: 'a', items: ['c好'], add: false });
    assert.deepEqual(state.sets.find((s) => s.id === 'a')?.study, ['w你好', 'w谢谢']);
    assert.equal(run(state, { type: 'set/study', id: 'gone', items: ['c你'], add: true }), state);
  });

  it('puts a book’s words aside, off its list, and takes them back', () => {
    let state = run(start(), { type: 'set/study', id: 'a', items: ['w孙悟空', 'c好'], add: true });
    state = run(state, { type: 'set/skip', id: 'a', words: ['孙悟空', '唐僧'], skip: true });
    state = run(state, { type: 'set/skip', id: 'a', words: ['唐僧'], skip: true });
    let set = state.sets.find((s) => s.id === 'a');
    assert.deepEqual(set?.skip, ['孙悟空', '唐僧']);
    assert.deepEqual(set?.study, ['c好']);
    state = run(state, { type: 'set/skip', id: 'a', words: ['孙悟空'], skip: false });
    set = state.sets.find((s) => s.id === 'a');
    assert.deepEqual(set?.skip, ['唐僧']);
    assert.equal(run(state, { type: 'set/skip', id: 'gone', words: ['你'], skip: true }), state);
  });

  it('reads a retelling and the book’s passage with the same title as one text with two versions', () => {
    const easy = { ...text('e', 'a', 1), titleZh: '为什么？', title: 'Why? (easier)', model: 'Claude · adapted from 十万个为什么' };
    const book = { ...text('o', 'a', 2), titleZh: '为什么？', title: 'Why?', model: 'Book · 十万个为什么' };
    const entries = shelfEntries([easy, book, text('x', 'a', 3)]);
    assert.equal(entries.length, 2);
    assert.equal(entries[0]?.main.id, 'o');
    assert.equal(entries[0]?.easier?.id, 'e');
    assert.equal(entries[1]?.easier, null);
    // The shelf's words and characters come from what is read: the retelling, not the book's passage too.
    assert.deepEqual(taughtTexts([easy, book, text('x', 'a', 3)]).map((t) => t.id), ['e', 'x']);
  });
});

describe('marking a text read or not read by hand', () => {
  const withParas = (paras: number[], read = false): AppState => ({
    ...emptyState(),
    texts: [
      {
        id: 'a1', title: 'A', titleZh: '甲', topic: '', length: 'short', level: 'edge', genre: 'story', createdAt: 1, model: 't',
        lines: [], vocab: [], questions: [], grammar: [], note: '', teach: [], glosses: {}, basis: [],
        read, study: { parasRead: paras, heard: 1 },
      },
    ],
  });
  const a1 = (s: AppState) => s.texts.find((t) => t.id === 'a1')!;

  it('takes every part read with it when not read', () => {
    const s = run(withParas([0, 1, 2, 3], true), { type: 'text/setRead', id: 'a1', read: false });
    assert.equal(a1(s).read, false);
    assert.deepEqual(a1(s).study, { heard: 1 });
  });

  it('takes only the named part when given its paragraphs', () => {
    const s = run(withParas([0, 1, 2, 3]), { type: 'text/setRead', id: 'a1', read: false, paras: [2, 3] });
    assert.deepEqual(a1(s).study?.parasRead, [0, 1]);
  });

  it('keeps two parts marked not read in a row as two changes', () => {
    const one: Action = { type: 'text/setRead', id: 'a1', read: false, paras: [0] };
    const two: Action = { type: 'text/setRead', id: 'a1', read: false, paras: [1] };
    assert.equal(coalesce(one, two), null);
  });
});
