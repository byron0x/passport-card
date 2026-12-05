import assert from 'node:assert/strict';
import test from 'node:test';
import { board, chat, members } from '../../site/data/members.js';
import { mountPassports } from '../../site/passport/mount.js';
import { makeStage } from '../public/fake-dom.mjs';

const lookup = name => members.find(member => member.name === name) ?? null;

function addList(document, root, entries) {
  const list = root.appendChild(document.createElement('ul'));
  const buttons = new Map();
  for (const { name } of entries) {
    const item = list.appendChild(document.createElement('li'));
    const button = item.appendChild(document.createElement('button'));
    button.setAttribute('data-passport', name);
    button.appendChild(document.createElement('span'));
    buttons.set(name, button);
  }
  return buttons;
}

test('triggers added to either demo list after mount delegate presses from nested content', () => {
  const { document, window, stage } = makeStage();
  const root = document.body.appendChild(document.createElement('main'));
  const opened = [];
  const handle = mountPassports({ root, member: lookup, open: event => opened.push(event) }, { document, window });
  for (const entries of [board, chat]) {
    const buttons = addList(document, root, entries);
    for (const { name } of entries) {
      const count = opened.length;
      const event = stage.click(buttons.get(name).children[0]);
      if (lookup(name)) {
        assert.equal(event.defaultPrevented, true, name);
        assert.equal(opened.length, count + 1);
        assert.deepEqual(opened[count], { name, card: null });
      } else {
        assert.equal(event.defaultPrevented, false, name);
        assert.equal(opened.length, count);
      }
    }
  }
  assert.equal(stage.writes.length, 0);
  handle.destroy();
});

test('moving between lists transfers the description while preserving the card, position and profile callback', () => {
  const { document, window, stage } = makeStage();
  const root = document.body.appendChild(document.createElement('main'));
  const first = addList(document, root, board).get('ada');
  const second = addList(document, root, chat).get('ada');
  stage.box(first, { left: 20, top: 80, width: 30, height: 30 });
  stage.box(second, { left: 1180, top: 640, width: 40, height: 20 });
  const observe = [];
  const open = ({ name, card }) => observe.push({ name, card, visible: !card.parentElement.hidden });
  const handle = mountPassports({ root, member: lookup, open }, { document, window });
  stage.pointTo(first.children[0]);
  stage.advance(150);
  const pop = document.body.querySelector('.ppc-pop');
  const card = pop.querySelector('.ppc');
  const originalBox = pop.getBoundingClientRect();
  stage.pointTo(second.children[0]);
  assert.equal(first.hasAttribute('aria-describedby'), false);
  assert.equal(second.getAttribute('aria-describedby'), pop.getAttribute('id'));
  assert.equal(pop.querySelector('.ppc'), card);
  assert.deepEqual(pop.getBoundingClientRect(), originalBox);
  assert.equal(stage.writes.length, 1);
  assert.equal(stage.click(second.children[0]).defaultPrevented, true);
  assert.deepEqual(observe, [{ name: 'ada', card, visible: true }]);
  assert.equal(pop.hidden, true);
  assert.equal(second.hasAttribute('aria-describedby'), false);
  handle.destroy();
});

test('two roots have independent card identities, timers and listener lifetimes', () => {
  const { document, window, stage } = makeStage();
  const env = { document, window };
  const makeList = entries => {
    const root = document.body.appendChild(document.createElement('section'));
    const buttons = addList(document, root, entries);
    const handle = mountPassports({ root, member: lookup, open() {} }, env);
    return { buttons, handle };
  };
  const left = makeList(board);
  const right = makeList(chat);
  const a = left.buttons.get('ada');
  const b = right.buttons.get('ada');
  stage.focus(a);
  stage.pointTo(b);
  stage.advance(150);
  const ids = [a, b].map(trigger => trigger.getAttribute('aria-describedby'));
  assert.ok(ids.every(id => typeof id === 'string' && id.startsWith('ppc-pop')));
  assert.notEqual(ids[0], ids[1]);
  stage.pointTo(null);
  assert.equal(stage.timerCount(), 1);
  left.handle.destroy();
  left.handle.destroy();
  assert.equal(a.hasAttribute('aria-describedby'), false);
  assert.equal(stage.all(document.body, '.ppc-pop').length, 1);
  assert.equal(b.getAttribute('aria-describedby'), ids[1]);
  stage.advance(250);
  assert.equal(b.hasAttribute('aria-describedby'), false);
  stage.focus(right.buttons.get('mira'));
  assert.equal(right.buttons.get('mira').getAttribute('aria-describedby'), ids[1]);
  right.handle.destroy();
  assert.equal(stage.timerCount(), 0);
  assert.equal(stage.listenerCount(), 0);
});

test('touch suppression ends on the next keyboard interaction and destroying a pending hover cancels it', () => {
  const { document, window, stage } = makeStage();
  const root = document.body.appendChild(document.createElement('main'));
  const buttons = addList(document, root, chat);
  const opened = [];
  const handle = mountPassports({ root, member: lookup, open: event => opened.push(event) }, { document, window });
  stage.tap(buttons.get('ada'));
  stage.focus(buttons.get('kenji_m'));
  stage.advance(500);
  assert.deepEqual(opened, [{ name: 'ada', card: null }]);
  assert.equal(stage.writes.length, 0);
  stage.key(buttons.get('kenji_m'), 'Tab');
  stage.focus(buttons.get('zed'));
  assert.equal(document.body.querySelector('.ppc').getAttribute('data-name'), 'zed');
  stage.key(buttons.get('zed'), 'Escape');
  stage.pointTo(buttons.get('mira'));
  stage.advance(149);
  assert.equal(stage.timerCount(), 1);
  handle.destroy();
  stage.advance(1000);
  assert.equal(stage.writes.length, 1);
  assert.equal(stage.timerCount(), 0);
  assert.equal(document.body.querySelector('.ppc-pop'), null);
});

test('a malformed badge beyond the displayed pair does not turn a press into a profile action', () => {
  const { document, window, stage } = makeStage();
  const root = document.body.appendChild(document.createElement('main'));
  const buttons = addList(document, root, board);
  const ada = lookup('ada');
  const invalid = { ...ada, badges: [...ada.badges.slice(0, 2), { id: 'builder', tier: 0 }] };
  const member = name => name === 'ada' ? invalid : lookup(name);
  const opened = [];
  const handle = mountPassports({ root, member, open: event => opened.push(event) }, { document, window });
  stage.focus(buttons.get('mira'));
  const pop = document.body.querySelector('.ppc-pop');
  assert.equal(stage.click(buttons.get('ada')).defaultPrevented, false);
  assert.equal(stage.key(buttons.get('ada'), ' ').defaultPrevented, false);
  assert.deepEqual(opened, []);
  assert.equal(pop.hidden, false);
  assert.equal(pop.querySelector('.ppc').getAttribute('data-name'), 'mira');
  assert.equal(buttons.get('mira').getAttribute('aria-describedby'), pop.getAttribute('id'));
  handle.destroy();
});

test('a page callback can dismiss the pending card before it is painted', () => {
  const { document, window, stage } = makeStage();
  const root = document.body.appendChild(document.createElement('main'));
  const trigger = addList(document, root, board).get('ada');
  const ask = () => {
    stage.key(trigger, 'Escape');
    return null;
  };
  const handle = mountPassports({ root, member: lookup, ask, open() {} }, { document, window });
  stage.focus(trigger);
  assert.equal(stage.writes.length, 0);
  assert.equal(trigger.hasAttribute('aria-describedby'), false);
  assert.equal(stage.timerCount(), 0);
  handle.destroy();
});

test('a member removed before the hover deadline is skipped and the next hover still works', () => {
  const { document, window, stage } = makeStage();
  const root = document.body.appendChild(document.createElement('main'));
  const buttons = addList(document, root, board);
  const live = new Map(members.map(member => [member.name, { ...member }]));
  const handle = mountPassports({ root, member: name => live.get(name) ?? null, open() {} }, { document, window });
  stage.pointTo(buttons.get('ada'));
  live.delete('ada');
  stage.advance(150);
  assert.equal(stage.writes.length, 0);
  assert.equal(stage.timerCount(), 0);
  stage.pointTo(buttons.get('mira'));
  stage.advance(150);
  assert.equal(document.body.querySelector('.ppc').getAttribute('data-name'), 'mira');
  handle.destroy();
});
