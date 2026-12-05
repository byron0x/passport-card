const BADGE_NAMES = {
  'first-task': 'First task', 'first-bug': 'First bug', 'top-marks': 'Top marks', builder: 'Builder',
  'bug-hunter': 'Bug hunter', 'all-rounder': 'All-rounder', guardian: 'Guardian', 'on-a-roll': 'On a roll',
  pioneer: 'Pioneer', 'factory-top-3': 'Factory top 3', 'society-top-3': 'Society top 3', 'hub-voice': 'Hub voice',
};
const UNTIERED = new Set(['first-task', 'first-bug', 'all-rounder', 'pioneer']);
const TIER_SUFFIX = ['', ' I', ' II', ' III'];
const RESIDENCY_NAMES = {
  visitor: 'Visitor', temp: 'Temp Resident', permanent: 'Permanent Resident', citizen: 'Citizen', founder: 'Founder',
};
const IMAGE = /^\/hansians\/previews\/([0-9]{4})-[a-f0-9]{12}\.webp$/;
const FULL_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"'
  + ' stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-6 6"/><path d="M10 20H4v-6M4 20l6-6"/>'
  + '</svg>';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function requireType(valid, field) {
  if (!valid) throw new TypeError('Invalid type for ' + field);
}

function requireValue(valid, field) {
  if (!valid) throw new RangeError('Invalid value for ' + field);
}

function validateMember(member) {
  requireType(isRecord(member), 'member');
  const { name, hansian, image, level, residency, status, badges, testNetwork } = member;
  requireType(typeof name === 'string', 'name');
  requireType(hansian === null || typeof hansian === 'string', 'hansian');
  requireType(image === null || typeof image === 'string', 'image');
  requireType(Number.isFinite(level), 'level');
  requireType(typeof residency === 'string', 'residency');
  requireType(typeof status === 'string', 'status');
  requireType(Array.isArray(badges), 'badges');

  // R2 applies each badge rule to the whole list before moving to the next field.
  requireType(badges.every(isRecord), 'badge');
  requireType(badges.every(badge => typeof badge.id === 'string'), 'badge id');
  requireType(badges.every(badge => Number.isFinite(badge.tier)), 'badge tier');
  requireType(typeof testNetwork === 'boolean', 'testNetwork');

  requireValue(/^[a-z0-9_]{3,20}$/.test(name), 'name');
  requireValue(hansian === null || /^[0-9]{4}$/.test(hansian), 'hansian');
  if (image !== null) {
    const match = IMAGE.exec(image);
    requireValue(match !== null, 'image');
    requireValue(match[1] === hansian, 'image number');
  }
  requireValue(Number.isInteger(level) && level >= 0 && level <= 3, 'level');
  requireValue(['visitor', 'temp', 'permanent'].includes(residency), 'residency');
  requireValue(['visitor', 'resident', 'citizen', 'founder'].includes(status), 'status');
  requireValue(badges.length <= 12, 'badge count');
  requireValue(badges.every(badge => Object.hasOwn(BADGE_NAMES, badge.id)), 'badge id');
  for (const { id, tier } of badges) {
    requireValue(UNTIERED.has(id) ? tier === 0 : [1, 2, 3].includes(tier), 'badge tier');
  }
  requireValue(new Set(badges.map(badge => badge.id)).size === badges.length, 'duplicate badges');
}

/** The words shared by the card and its accessible labels. */
export function passportWords(member) {
  validateMember(member);
  const { name, hansian, level, status, residency, badges, testNetwork } = member;
  const handle = '@' + name;
  const number = hansian === null ? null : 'Hansian #' + hansian;
  const residencyIcon = status === 'citizen' || status === 'founder' ? status : residency;
  return {
    handle,
    hansian: number ?? 'Your story starts here',
    portraitAlt: number ?? 'Anonymous Hansian',
    level: 'Level ' + level,
    residency: RESIDENCY_NAMES[residencyIcon],
    residencyIcon,
    badges: badges.slice(0, 2).map(({ id, tier }) => ({ id, tier, label: BADGE_NAMES[id] + TIER_SUFFIX[tier] })),
    more: Math.max(0, badges.length - 2),
    full: 'Full profile of ' + handle,
    testNetwork: testNetwork ? 'Test network' : null,
  };
}

function badgeList({ badges, more }) {
  if (badges.length === 0) return '';
  const items = badges.map(({ id, tier, label }) =>
    `<li class="ppc-badge" data-tier="${tier}"><img src="art/badges/${id}.svg" alt="${label}" title="${label}"></li>`);
  if (more > 0) items.push(`<li class="ppc-more">+${more}</li>`);
  return '<ul class="ppc-badges">' + items.join('') + '</ul>';
}

/** Render only validated member data and the fixed Passport vocabulary. */
export function passportMarkup(member, options) {
  const words = passportWords(member);
  requireType(isRecord(options), 'options');
  const { base, ask } = options;
  requireType(typeof base === 'string', 'base');
  requireType(typeof ask === 'boolean', 'ask');
  requireValue(base === '' || base === 'https://app.joinhans.io', 'base');

  const { name, level, image } = member;
  const { handle, hansian, residencyIcon, residency, testNetwork, portraitAlt, full } = words;
  const src = image === null ? 'art/silhouette.svg' : base + image;
  return `<article class="ppc" data-name="${name}" data-level="${level}" data-residency="${residencyIcon}">`
    + '<div class="ppc-head"><img class="ppc-mark" src="art/hans-mark.svg" alt="">'
    + '<span class="ppc-society">HANS SOCIETY</span>'
    + `<button class="ppc-full" type="button" tabindex="-1" aria-label="${full}">${FULL_ICON}</button></div>`
    + `<div class="ppc-portrait"><img src="${src}" alt="${portraitAlt}"></div>`
    + `<strong class="ppc-name">${handle}</strong><span class="ppc-hansian">${hansian}</span>`
    + `<ul class="ppc-facts"><li class="ppc-level"><img src="art/levels/level-${level}.svg" alt="">`
    + `<span>${words.level}</span></li>`
    + `<li class="ppc-residency"><img src="art/residency/${residencyIcon}.svg" alt=""><span>${residency}</span></li>`
    + (testNetwork ? `<li class="ppc-test">${testNetwork}</li>` : '')
    + '</ul>' + badgeList(words)
    + (ask ? '<div class="ppc-ask" data-slot="ask"></div>' : '')
    + '</article>';
}
