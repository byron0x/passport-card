import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// Keep tokens in quoted strings and comments out of declaration and brace matching.
const css = readFileSync(new URL('../../site/passport/card.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ');
const declarations = [...css.matchAll(/(?:^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)(?=[;}])/g)]
  .map(([, property, value]) => [property, value.trim()]);

test('relative lengths never hide a fixed pixel inside a calculation', () => {
  for (const [property, value] of declarations) {
    const functions = [];
    for (const [token, name] of value.matchAll(/([\w-]+)\s*\(|\(|\)|-?(?:\d*\.)?\d+px\b/gi)) {
      if (token.endsWith('(')) functions.push((name ?? '').toLowerCase());
      else if (token === ')') functions.pop();
      else {
        const insideMath = functions.some(fn => ['calc', 'min', 'max', 'clamp'].includes(fn));
        assert.ok(!insideMath, property + ': ' + value);
      }
    }
  }
});

test('both pointer coordinates reach the stylesheet and local variables resolve', () => {
  const external = ['--ppc-tx', '--ppc-ty'];
  const defined = new Set([...external, ...declarations.map(([property]) => property)]);
  const used = new Set();
  for (const [, value] of declarations) {
    for (const [, name, separator] of value.matchAll(/var\(\s*(--ppc-[\w-]+)\s*([,)])/g)) {
      used.add(name);
      assert.ok(defined.has(name) || separator === ',', 'no local definition or fallback for ' + name);
    }
  }
  for (const name of external) assert.ok(used.has(name), 'missing pointer coordinate ' + name);
});

test('reduced-motion blocks never introduce a new animation or transition', () => {
  const media = [...css.matchAll(/@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{/gi)];
  assert.ok(media.length > 0);
  for (const match of media) {
    const start = match.index + match[0].length;
    let depth = 1;
    let end = start;
    while (depth > 0 && end < css.length) {
      if (css[end] === '{') depth += 1;
      if (css[end] === '}') depth -= 1;
      end += 1;
    }
    assert.equal(depth, 0, 'unterminated reduced-motion block');
    const block = css.slice(start, end - 1);
    for (const [, property, value] of block.matchAll(/[;{]\s*(animation|transition)\s*:\s*([^;{}]+)(?=[;}])/gi)) {
      assert.equal(value.trim().toLowerCase(), 'none', property + ' in reduced motion');
    }
  }
});
