import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { addPoint, drawingsFrom, frameType, hasDrawings, inkFrame, mergeDrawings, packStroke, touches, unpackStroke } from './ink';

describe('drawing on the page', () => {
  it('a stroke packs to a short string and back, to a tenth of a pixel', () => {
    const packed = packStroke({
      tool: 'pen',
      points: [10.04, 20, 12.5, 21.26, 30, 5],
    });
    assert.equal(packed, 'p100,200,25,13,175,-163');
    assert.deepEqual(unpackStroke(packed), {
      tool: 'pen',
      points: [10, 20, 12.5, 21.3, 30, 5],
    });
    assert.equal(unpackStroke('x1,2'), null);
    assert.equal(unpackStroke('p1,2,3'), null);
  });

  it('points too close together are not kept', () => {
    const pts: number[] = [];
    addPoint(pts, 0, 0);
    addPoint(pts, 0.5, 0.5);
    addPoint(pts, 3, 0);
    assert.deepEqual(pts, [0, 0, 3, 0]);
  });

  it('the eraser takes a stroke it touches', () => {
    const s = { tool: 'pencil' as const, points: [0, 0, 50, 0] };
    assert.ok(touches(s, 48, 6, 8));
    assert.ok(!touches(s, 25, 30, 8));
  });

  it('the frame says width and type; the type alone tells another size', () => {
    const f = inkFrame(640.4, 1.2, 'brush', 'normal');
    assert.equal(f, '640|1.2|brush|normal');
    assert.equal(frameType(f), '1.2|brush|normal');
  });

  it('stored drawings are checked, and of two devices each paragraph keeps the later', () => {
    const d = drawingsFrom({
      '3': { at: 5, frame: 'f', strokes: ['p1,2', 'bad', 7] },
      '4h': { at: 1, frame: 'f', strokes: [] },
      '4p': { at: 2, frame: 'g', strokes: [] },
      '0wh': { at: 3, frame: 'g', strokes: [] },
      x: {},
      '5': { at: 'no' },
    });
    assert.deepEqual(d, {
      '3': { at: 5, frame: 'f', strokes: ['p1,2'] },
      '4h': { at: 1, frame: 'f', strokes: [] },
      '4p': { at: 2, frame: 'g', strokes: [] },
      '0wh': { at: 3, frame: 'g', strokes: [] },
    });
    const later = mergeDrawings(d, { '3': { at: 9, frame: 'f', strokes: [] } });
    assert.deepEqual(later!['3']!.strokes, []);
    assert.equal(hasDrawings(later), false);
    assert.equal(hasDrawings(d), true);
  });
});
