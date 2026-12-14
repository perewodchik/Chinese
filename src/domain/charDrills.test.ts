import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import type { CharacterEntry, Library } from '../data/types';
import { chapterEntries, WCME } from './charBook';
import { buildRounds, builtRight, flipOrder, keyRounds, seeded } from './charDrills';

const chars = (JSON.parse(readFileSync('public/data/characters.json', 'utf8')) as { items: CharacterEntry[] }).items;
const lib = { byChar: new Map(chars.map((c) => [c.c, c])) } as unknown as Library;

describe('drills on a pile of characters', () => {
  for (const n of [1, 2]) {
    const pile = chapterEntries(WCME, n).map((e) => e.c);

    it(`chapter ${n}: which key has a full round, the answer among four different options`, () => {
      const rounds = keyRounds(lib, pile, seeded(1));
      assert.ok(rounds.length >= 5, `only ${rounds.length} rounds`);
      for (const r of rounds) {
        assert.equal(r.options.length, 4);
        assert.equal(new Set(r.options).size, 4);
        assert.ok(r.options.includes(r.answer));
        assert.equal(r.answer, r.c.rad);
        assert.notEqual(r.c.c, r.answer);
      }
    });

    it(`chapter ${n}: build it offers six parts, the character's own among them`, () => {
      const rounds = buildRounds(lib, pile, seeded(2));
      assert.ok(rounds.length >= 5, `only ${rounds.length} rounds`);
      for (const r of rounds) {
        assert.equal(r.options.length, 6);
        assert.equal(new Set(r.options).size, 6);
        for (const p of r.answer) assert.ok(r.options.includes(p));
        assert.ok(builtRight(r, [...r.answer].reverse()));
        assert.ok(!builtRight(r, r.answer.slice(1)));
      }
    });
  }

  it('the same seed builds the same round', () => {
    const pile = chapterEntries(WCME, 2).map((e) => e.c);
    assert.deepEqual(
      keyRounds(lib, pile, seeded(7)).map((r) => r.c.c + r.options.join('')),
      keyRounds(lib, pile, seeded(7)).map((r) => r.c.c + r.options.join('')),
    );
  });

  it('flips what is not known first', () => {
    const order = flipOrder(['一', '二', '三', '四'], (c) => c === '一' || c === '二', seeded(3));
    assert.deepEqual(new Set(order.slice(0, 2)), new Set(['三', '四']));
  });
});
