export const OPEN_AFTER = 150;
export const LEAVE_GRACE = 250;
export const WARM_FOR = 300;

const phases = ['idle', 'waiting', 'shown', 'leaving'];
const eventTypes = ['enter', 'leave', 'card', 'focus', 'blur', 'escape', 'scroll', 'press', 'tick'];

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validId(id) {
  return id !== null && id.length >= 1 && id.length <= 64;
}

function validateState(state) {
  if (!isRecord(state)) throw new TypeError('state must be a record');
  const { phase, id, at, warmUntil, now } = state;
  if (typeof phase !== 'string') throw new TypeError('state.phase must be a string');
  if (id !== null && typeof id !== 'string') throw new TypeError('state.id must be null or a string');
  if (!Number.isFinite(at) || !Number.isFinite(warmUntil) || !Number.isFinite(now)) {
    throw new TypeError('state times must be finite numbers');
  }

  if (!phases.includes(phase)) throw new RangeError('unknown phase');
  if (phase === 'idle' ? id !== null : !validId(id)) throw new RangeError('invalid id for the phase');
  if (at < 0 || warmUntil < 0 || now < 0 || at > now) throw new RangeError('invalid state times');
}

function validateEvent(event) {
  if (!isRecord(event)) throw new TypeError('event must be a record');
  const { type, at } = event;
  if (typeof type !== 'string') throw new TypeError('event.type must be a string');
  if (!Number.isFinite(at)) throw new TypeError('event.at must be a finite number');
  const needsId = type === 'enter' || type === 'focus' || type === 'press';
  if (needsId && typeof event.id !== 'string') throw new TypeError('event.id must be a string');

  if (!eventTypes.includes(type)) throw new RangeError('unknown event type');
  if (at < 0) throw new RangeError('event.at must be nonnegative');
  if (needsId && !validId(event.id)) throw new RangeError('event.id must have 1 to 64 characters');
}

export function startIntent() {
  return { phase: 'idle', id: null, at: 0, warmUntil: 0, now: 0 };
}

export function nextIntent(state, event) {
  validateState(state);
  validateEvent(event);

  const now = Math.max(state.now, event.at);
  let { phase, id, warmUntil } = state;
  let open = null;
  switch (event.type) {
    case 'enter':
      id = event.id;
      if (phase === 'idle') phase = now < warmUntil ? 'shown' : 'waiting';
      else if (phase === 'leaving') phase = 'shown';
      break;
    case 'leave':
      if (phase === 'waiting') {
        phase = 'idle';
        id = null;
      } else if (phase === 'shown') {
        phase = 'leaving';
      }
      break;
    case 'card':
      if (phase === 'leaving') phase = 'shown';
      break;
    case 'focus':
      phase = 'shown';
      id = event.id;
      break;
    case 'blur':
      if (phase === 'shown' || phase === 'leaving') warmUntil = now + WARM_FOR;
      phase = 'idle';
      id = null;
      break;
    case 'escape':
    case 'scroll':
    case 'press':
      if (event.type === 'press') open = event.id;
      phase = 'idle';
      id = null;
      warmUntil = 0;
      break;
    case 'tick':
      if (phase === 'waiting' && now >= state.at + OPEN_AFTER) {
        phase = 'shown';
      } else if (phase === 'leaving' && now >= state.at + LEAVE_GRACE) {
        phase = 'idle';
        id = null;
        warmUntil = now + WARM_FOR;
      }
      break;
  }

  const at = phase === state.phase && id === state.id ? state.at : now;
  const show = phase === 'shown' || phase === 'leaving' ? id : null;
  let wake = null;
  if (phase === 'waiting') wake = at + OPEN_AFTER;
  if (phase === 'leaving') wake = at + LEAVE_GRACE;
  return { state: { phase, id, at, warmUntil, now }, show, open, wake };
}
