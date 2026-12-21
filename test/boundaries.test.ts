import { test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseDsl, parseDslPreview, Runtime, validateDocument } from '../packages/core/src/index.js';
import { parseReplyParts } from '../services/reply-coordinator.js';

const { UIRenderer } = await import(new URL('../dist/lib/packages/react/src/index.js', import.meta.url).href);
const array = JSON.stringify(Array.from({ length: 20 }, (_, i) => i));
const loop = (levels: number) => Array.from({ length: levels }, (_, i) => `{#each ${array} as item${i}}`).join('') +
  '<text>leaf</text>' + '{/each}'.repeat(levels);
const markup = (runtime: Runtime) => renderToStaticMarkup(React.createElement(UIRenderer, { runtime }));

test('fences match marker length, standalone closing lines, indentation and CRLF', () => {
  const cases = [
    '````md\n```\n<box><button>inert</button></box>\n````',
    '```md\ninline ```\n<box><text>inert</text></box>\n```',
    '~~~md\n~~~ trailing text\n<box><text>inert</text></box>\n~~~',
    '   ~~~~md\r\n~~~\r\n<box><text>inert</text></box>\r\n  ~~~~~',
    '````md\n```\n<box><text>unclosed fence</text></box>',
  ];
  for (const source of cases) {
    const document = parseDsl(source);
    assert.equal(document.children.some(n => n.kind !== 'text'), false, source);
    assert.equal(parseReplyParts(source, 'fenced'), null, source);
    if (source.endsWith('```') || source.endsWith('~~~~~')) {
      const after = parseDsl(`${source}\n<box><text>active</text></box>`);
      assert.equal(after.children.filter(n => n.kind === 'element').length, 1);
    }
  }
});

test('conditions, loops and mixed containers enforce the same depth limit in final and preview parsing', () => {
  for (const [open, close] of [['{#if true}', '{/if}'], ['{#each [1] as x}', '{/each}'], ['<box>{#if true}', '{/if}</box>']]) {
    const source = open.repeat(100) + 'text' + close.repeat(100);
    for (const document of [parseDsl(source), parseDslPreview(source)]) {
      assert.equal(document.complete, false);
      assert.ok(document.diagnostics.some(d => d.code === 'depth_budget'));
    }
  }
  const valid = parseDsl('{#if true}'.repeat(32) + 'text' + '{/if}'.repeat(32));
  assert.equal(valid.complete, true);
  assert.equal(validateDocument(valid).ok, true);
});

test('validator rejects malformed JSON shapes without throwing', () => {
  const base = parseDsl('<text>valid</text>');
  const span = { start: 0, end: 1 };
  const invalid = [
    null, [], { ...base, declarations: [null] }, { ...base, declarations: [[]] },
    { ...base, declarations: [{ name: 'x', expression: '1', state: true, setter: 1, span }] },
    { ...base, children: [{ kind: 'text', span }] },
    { ...base, children: [{ kind: 'expression', source: false, span }] },
    { ...base, children: [{ kind: 'if', children: [], span }] },
    { ...base, children: [{ kind: 'each', source: '[1]', item: 1, children: [], span }] },
    { ...base, children: [{ kind: 'element', name: 'text', attributes: [], children: [], span }] },
    { ...base, children: [{ kind: 'element', name: 'text', attributes: { value: { kind: 'expression', value: true, span } }, children: [], span }] },
    { ...base, diagnostics: [null] }, { ...base, diagnostics: [{ code: 'x', message: 'x', severity: 'oops', span }] },
    { ...base, children: [{ kind: 'text', text: 'x', span: { start: 2, end: 1 } }] },
  ];
  for (const value of invalid) assert.equal(validateDocument(value).ok, false, JSON.stringify(value));
  assert.equal(validateDocument(base).ok, true);
  assert.equal(validateDocument(parseDslPreview('<box><text>x</text>')).ok, true);
});

test('nested loops stop at a message budget in both preview validation and React rendering', () => {
  const source = `<box>${loop(3)}</box>`;
  const document = parseDsl(source);
  assert.equal(document.complete, true);
  assert.equal(parseReplyParts(source, 'large'), null);
  const html = markup(new Runtime(document));
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, />leaf</);
  assert.ok(html.length < 1000);
  const small = `<box>${loop(1)}</box>`;
  assert.ok(parseReplyParts(small, 'small'));
  assert.equal((markup(new Runtime(parseDsl(small))).match(/>leaf</g) || []).length, 20);
});

test('the expansion budget is shared by roots and resets after state changes', async () => {
  const root = `<box>${loop(2)}</box>`;
  const source = '{@body const [large,setLarge]=DIL.useState(false)}' +
    `{#if large}${root.repeat(3)}{/if}<text>ready</text>`;
  const runtime = new Runtime(parseDsl(source));
  assert.doesNotMatch(markup(runtime), /role="alert"/);
  await runtime.event('()=>setLarge(true)');
  assert.match(markup(runtime), /role="alert"/);
  assert.equal(parseReplyParts(root.repeat(3), 'roots'), null);
  await runtime.event('()=>setLarge(false)');
  assert.doesNotMatch(markup(runtime), /role="alert"/);
});
