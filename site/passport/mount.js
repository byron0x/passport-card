import { passportMarkup, passportWords } from './words.js';
import { placeCard } from './place.js';
import { nextIntent, startIntent } from './intent.js';

function validateOptions(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be a record');
  }
  const { root, member, ask, open, base = '' } = options;
  if (!root || typeof root !== 'object') throw new TypeError('root must be an element');
  if (typeof member !== 'function') throw new TypeError('member must be a function');
  if (ask != null && typeof ask !== 'function') throw new TypeError('ask must be a function');
  if (typeof open !== 'function') throw new TypeError('open must be a function');
  if (typeof base !== 'string') throw new TypeError('base must be a string');
  if (base !== '' && base !== 'https://app.joinhans.io') throw new RangeError('unknown base');
}

function unusedId(document) {
  let tree = document.body;
  while (tree.parentElement) tree = tree.parentElement;
  for (let serial = 1; ; serial++) {
    const id = 'ppc-pop-' + serial;
    if (tree.getAttribute('id') !== id && !tree.querySelector('[id="' + id + '"]')) return id;
  }
}

function leanCoordinate(point, start, size) {
  if (!size) return '0';
  const unit = Math.max(-1, Math.min(1, 2 * (point - start) / size - 1));
  return String(Math.round(unit * 100) / 100);
}

/** Mount one delegated passport controller and return its matching teardown. */
export function mountPassports(options, env) {
  validateOptions(options);
  const { root, member, ask, open, base = '' } = options;
  const { document: doc, window: win } = env ?? { document, window };
  const removals = [];
  let state = startIntent();
  let popup = null;
  let article = null;
  let shown = null;
  let anchor = null;
  let described = null;
  let timer = null;
  let touchFocus = false;
  let destroyed = false;

  function listen(target, type, handler, capture = false) {
    target.addEventListener(type, handler, capture);
    removals.push(() => target.removeEventListener(type, handler, capture));
  }

  function describe(element) {
    if (described === element) return;
    const id = popup.getAttribute('id');
    if (described) {
      const remaining = (described.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(x => x && x !== id);
      if (remaining.length) described.setAttribute('aria-describedby', remaining.join(' '));
      else described.removeAttribute('aria-describedby');
    }
    described = element;
    if (described) {
      const ids = (described.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
      if (!ids.includes(id)) ids.push(id);
      described.setAttribute('aria-describedby', ids.join(' '));
    }
  }

  function resolveTrigger(target) {
    const element = target?.closest?.('[data-passport]');
    if (!element || !root.contains(element) || popup?.contains(element)) return null;
    const id = element.getAttribute('data-passport');
    const record = member(id);
    try {
      passportWords(record);
    } catch (error) {
      if (error instanceof TypeError || error instanceof RangeError) return null;
      throw error;
    }
    return { id, element, record };
  }

  const reduced = () => win.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function makePopup() {
    popup = doc.createElement('div');
    popup.classList.add('ppc-pop');
    popup.setAttribute('id', unusedId(doc));
    popup.hidden = true;
    doc.body.appendChild(popup);
    listen(popup, 'pointerover', e => {
      if (shown && e.pointerType !== 'touch' && !popup.contains(e.relatedTarget)) feed('card');
    });
    listen(popup, 'pointerout', e => {
      if (!shown || e.pointerType === 'touch' || popup.contains(e.relatedTarget)) return;
      if (!reduced()) {
        article.style.setProperty('--ppc-tx', '0');
        article.style.setProperty('--ppc-ty', '0');
      }
      feed('leave');
    });
    listen(popup, 'pointermove', e => {
      if (!shown || e.pointerType === 'touch' || reduced()) return;
      const box = popup.getBoundingClientRect();
      article.style.setProperty('--ppc-tx', leanCoordinate(e.clientX, box.left, box.width));
      article.style.setProperty('--ppc-ty', leanCoordinate(e.clientY, box.top, box.height));
    });
    listen(popup, 'click', e => {
      if (!shown || !e.target.closest?.('.ppc-full')) return;
      e.preventDefault();
      feed('press', shown);
    });
  }

  function display(id) {
    if (id === null) {
      if (popup) popup.hidden = true;
      describe(null);
    } else if (id !== shown) {
      const requested = state;
      // The page can remove a trigger or refresh its member while the hover timer is running.
      const current = resolveTrigger(anchor.element);
      if (destroyed || state !== requested) return;
      if (!current || current.id !== id) {
        feed('escape');
        return;
      }
      const button = ask?.(current.record);
      // Page callbacks can dismiss the card or focus a different trigger before returning.
      if (destroyed || state !== requested) return;
      const markup = passportMarkup(current.record, { base, ask: button != null });
      if (!popup) makePopup();
      popup.innerHTML = markup;
      article = popup.querySelector('.ppc');
      if (button) {
        button.setAttribute('tabindex', '-1');
        popup.querySelector('[data-slot="ask"]').appendChild(button);
      }
      popup.hidden = false;
      const placement = placeCard({
        trigger: anchor.element.getBoundingClientRect(), card: popup.getBoundingClientRect(),
        view: { width: win.innerWidth, height: win.innerHeight },
      });
      popup.style.setProperty('left', placement.left + 'px');
      popup.style.setProperty('top', placement.top + 'px');
      popup.setAttribute('data-side', placement.side);
    }
    if (id !== null) describe(anchor.element);
    shown = id;
  }

  function feed(type, id) {
    if (destroyed) return;
    const result = nextIntent(state, { type, id, at: win.performance.now() });
    state = result.state;
    if (timer !== null) win.clearTimeout(timer);
    timer = null;
    if (result.open !== null) open({ name: result.open, card: shown === result.open ? article : null });
    if (destroyed || state !== result.state) return;
    display(result.show);
    if (!destroyed && state === result.state && result.wake !== null) {
      timer = win.setTimeout(() => feed('tick'), Math.max(0, result.wake - win.performance.now()));
    }
  }

  function fromTrigger(event, type) {
    const hit = resolveTrigger(event.target);
    if (!hit) return;
    if (type === 'press') event.preventDefault();
    anchor = hit;
    feed(type, hit.id);
  }

  listen(root, 'pointerover', e => {
    if (e.pointerType !== 'touch') fromTrigger(e, 'enter');
  });
  listen(root, 'pointerout', e => {
    if (e.pointerType === 'touch') return;
    const hit = resolveTrigger(e.target);
    if (hit && !hit.element.contains(e.relatedTarget)) feed('leave');
  });
  listen(doc, 'pointerdown', e => {
    if (e.pointerType !== 'touch') touchFocus = false;
    else if (root.contains(e.target)) touchFocus = true;
  }, true);
  listen(root, 'focusin', e => {
    if (!touchFocus) fromTrigger(e, 'focus');
  });
  listen(root, 'focusout', e => {
    const hit = resolveTrigger(e.target);
    if (hit && !hit.element.contains(e.relatedTarget) && !popup?.contains(e.relatedTarget)) feed('blur');
  });
  listen(root, 'click', e => fromTrigger(e, 'press'));
  listen(root, 'keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') fromTrigger(e, 'press');
  });
  listen(doc, 'keydown', e => {
    touchFocus = false;
    if (e.key === 'Escape') feed('escape');
  });
  listen(win, 'scroll', () => feed('scroll'), true);

  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const remove of removals) remove();
      if (timer !== null) win.clearTimeout(timer);
      describe(null);
      popup?.remove();
    },
  };
}
