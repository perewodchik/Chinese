import assert from 'node:assert/strict';
import test from 'node:test';
import { helpedCount, helpedPassages, helpProblem, hasHelp, isHelpText, MAX_GLOSS } from './helpReading';
import type { HelpPiece, TextLine } from './text';

const w = (zh: string, py: string, en: string, kind: HelpPiece['kind'] = 'word'): HelpPiece => ({ zh, py, en, kind });
const f = (zh: string): HelpPiece => ({ zh, py: '', en: '', kind: 'word' });

// The opening of the mockup's chapter: two paragraphs, the hero named in both.
const lines: TextLine[] = [
  {
    zh: '蒋丞到了北方。',
    py: '',
    en: 'Jiang Cheng arrived in the north.',
    help: [w('蒋丞', 'Jiǎng Chéng', 'the hero', 'name'), w('到了', 'dào le', 'arrived'), w('北方', 'běifāng', 'the north'), f('。')],
    lit: 'Jiang Cheng arrived the north.',
  },
  { zh: '天很冷。', py: '', en: 'It was cold.', help: [w('天', 'tiān', 'the weather'), w('很', 'hěn', 'very'), w('冷', 'lěng', 'cold'), f('。')] },
  {
    zh: '晚上，蒋丞抽烟。',
    py: '',
    en: 'In the evening Jiang Cheng smoked.',
    p: true,
    help: [w('晚上', 'wǎnshang', 'in the evening'), f('，'), w('蒋丞', 'Jiǎng Chéng', 'the hero', 'name'), w('抽烟', 'chōu yān', 'smoked'), f('。')],
  },
];
const text = { lines, genre: 'story' as const };
const known = new Set(['到了', '天', '很', '冷', '晚上']);
const reader = { knows: (zh: string) => known.has(zh) };

test('a paragraph is a passage, and only what the reader does not know is helped', () => {
  const passages = helpedPassages(text, reader);
  assert.equal(passages.length, 2);
  assert.deepEqual(passages[0]!.lines, [0, 1]);
  assert.deepEqual(
    passages[0]!.sentences[0]!.pieces,
    [
      { zh: '蒋丞', help: { py: 'Jiǎng Chéng', en: 'the hero' } },
      { zh: '到了' },
      { zh: '北方', help: { py: 'běifāng', en: 'the north' } },
      { zh: '。' },
    ],
  );
  // bare pieces in a row come as one run
  assert.deepEqual(passages[0]!.sentences[1]!.pieces, [{ zh: '天很冷。' }]);
});

test('a name is helped the first time in the chapter only, known or not', () => {
  const passages = helpedPassages(text, { knows: () => true });
  assert.deepEqual(passages[0]!.sentences[0]!.pieces[0], { zh: '蒋丞', help: { py: 'Jiǎng Chéng', en: 'the hero' } });
  assert.deepEqual(passages[1]!.sentences[0]!.pieces, [{ zh: '晚上，蒋丞抽烟。' }]);
});

test('a paragraph with nothing to help is marked so, to be shown once', () => {
  const passages = helpedPassages(text, { knows: () => true });
  assert.equal(passages[0]!.helped, true); // the name
  assert.equal(passages[1]!.helped, false);
});

test('a word put aside is never helped', () => {
  const passages = helpedPassages(text, { ...reader, skip: new Set(['抽烟']) });
  assert.ok(passages[1]!.sentences[0]!.pieces.every((p) => !p.help));
});

test('a line without usable help data is shown bare', () => {
  const broken: TextLine = { zh: '他很累。', py: '', en: 'He was tired.', help: [w('他', 'tā', 'he'), f('很累')] };
  assert.equal(hasHelp(broken), false);
  const passages = helpedPassages({ lines: [broken], genre: 'story' }, reader);
  assert.deepEqual(passages[0]!.sentences[0]!.pieces, [{ zh: '他很累。' }]);
  assert.equal(passages[0]!.helped, false);
});

test('a text is a help text when every line with words has help data', () => {
  assert.equal(isHelpText(text), true);
  assert.equal(isHelpText({ lines: [...lines, { zh: '他走了。', py: 'tā zǒu le', en: 'He left.' }] }), false);
  assert.equal(isHelpText({ lines: [] }), false);
});

test('the head counts each helped piece once', () => {
  assert.equal(helpedCount(helpedPassages(text, reader)), 3); // 蒋丞, 北方, 抽烟
});

test('the check refuses help that does not join up, overlong meanings and unnamed names', () => {
  assert.equal(helpProblem(lines[0]!), null);
  assert.equal(helpProblem({ zh: '你好' }), null);
  assert.match(helpProblem({ zh: '你好。', help: [w('你好', 'nǐ hǎo', 'hello')] })!, /not the line/);
  assert.match(helpProblem({ zh: '你', help: [w('你', 'nǐ', 'x'.repeat(MAX_GLOSS + 1))] })!, /too long/);
  assert.match(helpProblem({ zh: '顾飞', help: [w('顾飞', 'Gù Fēi', '', 'name')] })!, /says nothing/);
  assert.match(helpProblem({ zh: '你', help: [w('你', 'nǐ', 'you')], lit: ' ' })!, /word-for-word/);
});
