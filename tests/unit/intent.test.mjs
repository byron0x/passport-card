import assert from 'node:assert/strict';
import test from 'node:test';
import { nextIntent, startIntent } from '../../site/passport/intent.js';

test('only a tick opens a pending card, even when a different event reaches the deadline first', () => {
  const waiting = nextIntent(startIntent(), { type: 'enter', id: 'ivy', at: 0.75 }).state;
  const onCard = nextIntent(waiting, { type: 'card', at: 200.5 });
  assert.deepEqual(onCard, {
    state: { phase: 'waiting', id: 'ivy', at: 0.75, now: 200.5, warmUntil: 0 },
    show: null, open: null, wake: 150.75,
  });
  const shown = nextIntent(onCard.state, { type: 'tick', at: 150.75 });
  assert.deepEqual(shown, {
    state: { phase: 'shown', id: 'ivy', at: 200.5, now: 200.5, warmUntil: 0 },
    show: 'ivy', open: null, wake: null,
  });
});

test('a late grace timer starts warmth when handled and uses the effective clock for the next member', () => {
  const leaving = { phase: 'leaving', id: 'lee', at: 10.5, now: 100, warmUntil: 7 };
  const justBefore = nextIntent(leaving, { type: 'tick', at: 260.25 });
  assert.equal(justBefore.show, 'lee');
  assert.equal(justBefore.wake, 260.5);
  const expired = nextIntent(justBefore.state, { type: 'tick', at: 400.5 });
  assert.deepEqual(expired, {
    state: { phase: 'idle', id: null, at: 400.5, now: 400.5, warmUntil: 700.5 },
    show: null, open: null, wake: null,
  });
  const edge = nextIntent(expired.state, { type: 'tick', at: 700.5 });
  const entered = nextIntent(edge.state, { type: 'enter', id: 'ivy', at: 700.25 });
  assert.deepEqual(entered, {
    state: { phase: 'waiting', id: 'ivy', at: 700.5, now: 700.5, warmUntil: 700.5 },
    show: null, open: null, wake: 850.5,
  });
});

test('focusing a second member cancels either timer and a stale tick leaves their card visible', () => {
  for (const phase of ['waiting', 'shown', 'leaving']) {
    const prior = { phase, id: 'ivy', at: 100, now: 120, warmUntil: 70 };
    const focused = nextIntent(prior, { type: 'focus', id: 'lee', at: 105 });
    assert.deepEqual(focused, {
      state: { phase: 'shown', id: 'lee', at: 120, now: 120, warmUntil: 70 },
      show: 'lee', open: null, wake: null,
    });
    const stale = nextIntent(focused.state, { type: 'tick', at: 350 });
    assert.deepEqual(stale, { ...focused, state: { ...focused.state, now: 350 } });
  }
});

test('dismissal clears warmth in every phase and pressing opens the member on the event', () => {
  for (const phase of ['idle', 'waiting', 'shown', 'leaving']) {
    const id = phase === 'idle' ? null : 'lee';
    const previous = Object.freeze({ phase, id, at: 10, now: 30, warmUntil: 200 });
    for (const type of ['escape', 'scroll', 'press']) {
      const event = Object.freeze({ type, at: 20, id: type === 'press' ? 'ivy' : 123 });
      const result = nextIntent(previous, event);
      assert.deepEqual(result, {
        state: { phase: 'idle', id: null, at: phase === 'idle' ? 10 : 30, now: 30, warmUntil: 0 },
        show: null, open: type === 'press' ? 'ivy' : null, wake: null,
      });
      assert.notEqual(result.state, previous);
    }
  }
});

test('state validity precedes event validity and all three member events accept exactly 64 code units', () => {
  const idle = startIntent();
  const invalidEvent = { type: 'enter', id: false, at: -1 };
  assert.throws(() => nextIntent({ ...idle, warmUntil: -1 }, invalidEvent), RangeError);
  assert.throws(() => nextIntent({ ...idle, phase: 'unknown', at: null }, invalidEvent), TypeError);
  const longest = 'x'.repeat(64);
  for (const type of ['enter', 'focus', 'press']) {
    const event = { type, id: longest, at: 0 };
    assert.doesNotThrow(() => nextIntent(idle, event));
    assert.throws(() => nextIntent(idle, { ...event, id: longest + 'x' }), RangeError);
    assert.throws(() => nextIntent(idle, { ...event, at: -1, id: null }), TypeError);
    const active = { ...idle, phase: 'shown', id: longest };
    assert.doesNotThrow(() => nextIntent(active, event));
    assert.throws(() => nextIntent({ ...active, id: longest + 'x' }, event), RangeError);
  }
});
