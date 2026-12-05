import assert from 'node:assert/strict';
import test from 'node:test';
import { passportMarkup, passportWords } from '../../site/passport/words.js';

const member = {
  name: '007', hansian: '0000', image: null, level: 0, residency: 'temp', status: 'visitor',
  badges: [], testNetwork: true,
};
const options = { base: '', ask: false };
const catalogue = [
  ['first-task', 'First task', false], ['first-bug', 'First bug', false], ['top-marks', 'Top marks', true],
  ['builder', 'Builder', true], ['bug-hunter', 'Bug hunter', true], ['all-rounder', 'All-rounder', false],
  ['guardian', 'Guardian', true], ['on-a-roll', 'On a roll', true], ['pioneer', 'Pioneer', false],
  ['factory-top-3', 'Factory top 3', true], ['society-top-3', 'Society top 3', true], ['hub-voice', 'Hub voice', true],
];
const badges = catalogue.map(([id, , tiered]) => ({ id, tier: tiered ? 1 : 0 }));

test('both entry points validate badges beyond the two shown, before markup options', () => {
  const cases = [
    [[...badges, { id: 'pioneer', tier: '0' }], TypeError],
    [[...badges, badges[0]], RangeError],
    [[...badges.slice(0, 11), { id: 'hub-voice', tier: 1.5 }], RangeError],
    [[...badges.slice(0, 11), badges[0]], RangeError],
    [[{ id: 'unknown', tier: 0 }, badges[0], { id: 'builder' }], TypeError],
  ];
  for (const [list, error] of cases) {
    const input = { ...member, badges: list };
    assert.throws(() => passportWords(input), error);
    assert.throws(() => passportMarkup(input, null), error);
  }
  assert.equal(passportWords({ ...member, badges }).more, 10);
});

test('every badge has the prescribed spelling and tier suffix', () => {
  const suffixes = ['', ' I', ' II', ' III'];
  for (const [id, name, tiered] of catalogue) {
    for (const tier of tiered ? [1, 2, 3] : [0]) {
      const badge = Object.freeze({ id, tier, note: 'extra field' });
      const input = Object.freeze({ ...member, badges: Object.freeze([badge]) });
      const first = passportWords(input);
      const second = passportWords(input);
      assert.deepEqual(first.badges, [{ id, tier, label: name + suffixes[tier] }]);
      assert.equal(first.more, 0);
      assert.notEqual(first.badges[0], badge);
      assert.notEqual(second.badges, first.badges);
      assert.notEqual(second.badges[0], first.badges[0]);
    }
  }
});

test('name and preview boundaries preserve valid spelling and refuse near misses', () => {
  const image = '/hansians/previews/0000-012345abcdef.webp';
  for (const name of ['007', 'a'.repeat(19) + '_']) {
    const input = { ...member, name, image };
    assert.equal(passportWords(input).handle, '@' + name);
    const picture = '<div class="ppc-portrait"><img src="' + image + '" alt="Hansian #0000"></div>';
    assert.ok(passportMarkup(input, options).includes(picture));
  }
  for (const changes of [
    { name: '007 ' }, { name: '007'.padStart(21, '_') }, { hansian: '00000' },
    { image: image.replace('abcdef', 'abcdeF') }, { image: image.replace('012345', '12345') },
    { image: image.replace('0000-', '0001-') },
  ]) {
    assert.throws(() => passportWords({ ...member, ...changes }), RangeError);
    assert.throws(() => passportMarkup({ ...member, ...changes }, options), RangeError);
  }
});

test('a numbered member without a portrait retains its alt text and optional sections in order', () => {
  const input = { ...member, badges: [{ id: 'pioneer', tier: 0 }, { id: 'guardian', tier: 2 }] };
  const html = passportMarkup(input, { base: 'https://app.joinhans.io', ask: true });
  const portrait = '<div class="ppc-portrait">';
  const body = portrait + '<img src="art/silhouette.svg" alt="Hansian #0000"></div>'
    + '<strong class="ppc-name">@007</strong><span class="ppc-hansian">Hansian #0000</span>'
    + '<ul class="ppc-facts"><li class="ppc-level"><img src="art/levels/level-0.svg" alt=""><span>Level 0</span></li>'
    + '<li class="ppc-residency"><img src="art/residency/temp.svg" alt=""><span>Temp Resident</span></li>'
    + '<li class="ppc-test">Test network</li></ul><ul class="ppc-badges">'
    + '<li class="ppc-badge" data-tier="0"><img src="art/badges/pioneer.svg" alt="Pioneer" title="Pioneer"></li>'
    + '<li class="ppc-badge" data-tier="2"><img src="art/badges/guardian.svg" alt="Guardian II" title="Guardian II">'
    + '</li></ul><div class="ppc-ask" data-slot="ask"></div></article>';
  assert.equal(html.slice(html.indexOf(portrait)), body);
});
