import assert from 'node:assert/strict';
import test from 'node:test';
import { compile, IncrementalCompiler, limits, parseDslPreview, StreamParser } from '@open-intelligent-ui/compiler';
import { createWorkerCompiler } from '@open-intelligent-ui/compiler/client';
import { Runtime } from '@open-intelligent-ui/core';

const samples = [
  '中文🚀 {@body const [n,setN]=DIL.useState(1)}<box gap={2}><text>{n}</text><button onClick={()=>setN(n+1)}>+</button></box>',
  '<box>{#if x}{#each [1,2] as item, i}<text>{item}</text>{/each}{/if}</box>',
  '~~~md\r\n<text>literal</text>\r\n~~~\r\n<box>abc</box>',
  '```ts\n<box>literal</box>\n```\n<text>ok</text>',
  '<box><!-- <text> --> `<button>` \\<text>hi</text><custom><text/></custom>hello</box>',
  '<AppBlock title="a">\n<script>const x="</AppBlock>";</script>\n</AppBlock>suffix\n</AppBlock>\r\n<text>next</text>',
  '<box><CodeBlock>\n{a:1}\n</CodeBlock>\n<WritingBlock>\nhello\n</WritingBlock>\n</box>',
  'x<box><text>{n + "}"}</text><box broken=></wrong></box>',
  'bad<box>{#if missing}<text>incomplete',
  '<box>unclosed {expression <box/>',
  '<box><AppBlock bad={true}>\nx\n</AppBlock>',
  '<box>'.repeat(34) + 'hi' + '</box>'.repeat(34),
];

test('incremental previews equal fresh parses at every UTF-16 boundary', () => {
  for (const source of samples) {
    const stream = new IncrementalCompiler('id');
    const legacy = new StreamParser('id');
    for (let i = 0; i < source.length; i++) {
      const prefix = source.slice(0, i + 1);
      assert.deepEqual(stream.append(source[i]), parseDslPreview(prefix, 'id'), prefix);
      legacy.append(source[i]);
    }
    const expected = compile(source, 'id');
    assert.deepEqual(stream.finish(), expected, source);
    assert.deepEqual(legacy.finish(), expected, source);
    assert.deepEqual(structuredClone(expected), expected);
    for (let i = 0; i <= source.length; i++) {
      stream.reset();
      stream.append(source.slice(0, i));
      assert.deepEqual(stream.finish(source.slice(i)), expected, source.slice(0, i));
    }
  }
});

test('stable prefix inside an open container is reused and previous spans stay unchanged', () => {
  const stream = new IncrementalCompiler();
  const prefix = '<box><text>first</text>';
  const before = stream.append(prefix + '<te');
  const snapshot = structuredClone(before);
  assert.equal(stream.committedOffset, prefix.length);
  const final = stream.finish('xt>next</text></box>');
  assert.deepEqual(before, snapshot);
  assert.ok(final.complete);
  assert.doesNotThrow(() => new Runtime(final));
  assert.throws(() => stream.append('x'), /reset/);
  stream.reset();
  assert.equal(stream.committedOffset, 0);
  assert.deepEqual(stream.finish('new'), compile('new'));
});

test('source and node budgets are cumulative and bound retained input', () => {
  const stream = new IncrementalCompiler();
  stream.append('a'.repeat(limits.sourceBytes - 4) + '\ud83d');
  assert.ok(stream.append('\ude80').diagnostics.length === 0);
  assert.equal(stream.append('!').diagnostics[0].code,'source_budget');
  assert.equal(stream.text.length, 0);
  assert.equal(stream.finish('more').diagnostics[0].span.end, limits.sourceBytes + 3);
  stream.reset();
  stream.append('<text/>'.repeat(limits.nodes));
  assert.equal(stream.finish('<text/>').diagnostics[0].code,'resource_budget');
});

test('timeout, disposal and worker errors reject pending requests and terminate once', async () => {
  for (const reason of ['timed out', 'disposed', 'failed']) {
    let stops = 0;
    const worker = { terminate() { stops++; }, postMessage() {} } as unknown as Worker;
    const client = createWorkerCompiler({ worker, timeoutMs: 15 });
    const jobs = [client.append('a'), client.finish('b')];
    if (reason === 'disposed') client.dispose();
    if (reason === 'failed') worker.onerror?.call(worker, { message: 'failed' } as ErrorEvent);
    await Promise.all(jobs.map(job => assert.rejects(job, new RegExp(reason))));
    await assert.rejects(client.compile('late'), new RegExp(reason));
    client.dispose();
    assert.equal(stops, 1);
  }
});

test('legacy streams can append after a final snapshot', () => {
  const stream = new StreamParser('legacy');
  assert.equal(stream.append('<box>', true).complete, false);
  assert.deepEqual(stream.append('ok</box>', true), compile('<box>ok</box>', 'legacy'));
});
