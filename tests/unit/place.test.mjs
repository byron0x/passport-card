import assert from 'node:assert/strict';
import test from 'node:test';
import { placeCard } from '../../site/passport/place.js';

function layout(left, top, width = 60, height = 40) {
  return {
    trigger: { left, top, width: 0, height: 0 },
    card: { width: 20, height: 10 },
    view: { width, height },
    gap: 2,
    margin: 5,
  };
}

test('a card can sit flush against each of the four margins', () => {
  const cases = [
    [layout(33, 20), { left: 35, top: 15, side: 'right' }],
    [layout(27, 20, 45), { left: 5, top: 15, side: 'left' }],
    [layout(21, 23, 40), { left: 11, top: 25, side: 'below' }],
    [layout(21, 17, 40, 24), { left: 11, top: 5, side: 'above' }],
  ];
  for (const [input, expected] of cases) assert.deepEqual(placeCard(input), expected);
});

test('crossing a fit threshold by a quarter pixel chooses the next side before rounding', () => {
  assert.deepEqual(placeCard(layout(33.25, 20)), { left: 11, top: 15, side: 'left' });
  assert.deepEqual(placeCard(layout(21, 23.25, 40)), { left: 11, top: 11, side: 'above' });
});

test('empty hold ranges use the margin independently on each axis', () => {
  assert.deepEqual(placeCard(layout(10, 14, 20, 40)), { left: 5, top: 16, side: 'below' });
  assert.deepEqual(placeCard(layout(10, 6, 20, 13)), { left: 5, top: 5, side: 'over' });
});

test('half pixels round toward positive infinity, including an offscreen trigger', () => {
  assert.deepEqual(placeCard(layout(20.5, -4.5, 40)), { left: 11, top: -2, side: 'below' });
  assert.ok(Object.is(placeCard(layout(20.5, -2.5, 40)).top, 0));
});

test('a later field with the wrong type takes precedence over an invalid dimension', () => {
  const input = layout(10, 10);
  input.trigger.height = -1;
  for (const other of [
    { card: [] },
    { view: { width: 40, height: Infinity } },
    { gap: null },
    { margin: -Infinity },
  ]) {
    assert.throws(() => placeCard({ ...input, ...other }), TypeError);
  }
  assert.throws(() => placeCard(input), RangeError);
});

test('unrelated fields are ignored and every call returns a fresh placement', () => {
  const input = layout(12, 13);
  const first = placeCard(input);
  const second = placeCard({ ...input, side: 'above', trigger: { ...input.trigger, right: 900 } });
  assert.deepEqual(second, first);
  assert.notStrictEqual(placeCard(input), first);
});
