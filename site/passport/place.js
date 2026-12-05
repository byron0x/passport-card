function checkRecord(value, field) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(field + ' must be a record');
  }
}

function checkBox(box, name, fields) {
  checkRecord(box, name);
  for (const field of fields) {
    if (!Number.isFinite(box[field])) throw new TypeError(name + '.' + field + ' must be a finite number');
  }
}

// The margin wins when the card is too large for the available span.
function hold(value, margin, max) {
  return Math.max(margin, Math.min(value, max));
}

function position(left, top, side) {
  return { left: Math.round(left) + 0, top: Math.round(top) + 0, side };
}

/** Prefer a horizontal placement, then a vertical one, then the center of the viewport. */
export function placeCard(input) {
  checkRecord(input, 'input');
  const { trigger, card, view, gap = 12, margin = 12 } = input;
  checkBox(trigger, 'trigger', ['left', 'top', 'width', 'height']);
  checkBox(card, 'card', ['width', 'height']);
  checkBox(view, 'view', ['width', 'height']);
  if (!Number.isFinite(gap) || !Number.isFinite(margin)) throw new TypeError('gap and margin must be finite numbers');

  if (trigger.width < 0 || trigger.height < 0) throw new RangeError('trigger sizes must be nonnegative');
  if (card.width <= 0 || card.height <= 0) throw new RangeError('card sizes must be positive');
  if (view.width <= 0 || view.height <= 0) throw new RangeError('view sizes must be positive');
  if (gap < 0 || margin < 0) throw new RangeError('gap and margin must be nonnegative');

  const maxLeft = view.width - margin - card.width;
  const maxTop = view.height - margin - card.height;
  const alignedTop = hold(trigger.top + trigger.height / 2 - card.height / 2, margin, maxTop);
  const right = trigger.left + trigger.width + gap;
  if (right + card.width <= view.width - margin) return position(right, alignedTop, 'right');
  const left = trigger.left - gap - card.width;
  if (left >= margin) return position(left, alignedTop, 'left');

  const alignedLeft = hold(trigger.left + trigger.width / 2 - card.width / 2, margin, maxLeft);
  const below = trigger.top + trigger.height + gap;
  if (below + card.height <= view.height - margin) return position(alignedLeft, below, 'below');
  const above = trigger.top - gap - card.height;
  if (above >= margin) return position(alignedLeft, above, 'above');

  return position(hold((view.width - card.width) / 2, margin, maxLeft),
    hold((view.height - card.height) / 2, margin, maxTop), 'over');
}
