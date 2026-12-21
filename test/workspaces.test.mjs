import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

test('compatibility exports share the scoped entry points', async () => {
  assert.equal((await import('open-intelligent-ui/protocol')).Runtime, (await import('@open-intelligent-ui/core')).Runtime);
  assert.equal((await import('open-intelligent-ui/react-ui')).UIRenderer, (await import('@open-intelligent-ui/react')).UIRenderer);
  assert.ok(import.meta.resolve('open-intelligent-ui/styles.css').endsWith('/styles.css'));
});

test('packed compiler runs alone, core works without React and React renders with host peers', () => {
  const temp = mkdtempSync(join(tmpdir(), 'oiui-pack-test-'));
  try {
    const dependencies = join(temp, 'node_modules');
    const scope = join(dependencies, '@open-intelligent-ui');
    mkdirSync(scope, { recursive: true });
    function pack(name) {
      const workspace = `@open-intelligent-ui/${name}`;
      const packed = JSON.parse(execFileSync(npm, [
        'pack', '--workspace', workspace, '--pack-destination', temp, '--json', '--ignore-scripts',
      ], { cwd: root, encoding: 'utf8' }));
      const { filename, files } = Array.isArray(packed) ? packed[0] : packed[workspace];
      const paths = files.map(({ path }) => path);
      for (const file of ['package.json', 'dist/index.js', 'dist/index.d.ts', 'LICENSE']) assert.ok(paths.includes(file), file);
      assert.ok(!paths.some(path => /^(src\/|dist\/export-schema)/.test(path)));
      const target = join(scope, name);
      mkdirSync(target);
      execFileSync('tar', ['-xzf', join(temp, filename), '--strip-components', '1', '-C', target]);
    }
    function linkDependency(name) {
      symlinkSync(dirname(require.resolve(`${name}/package.json`)), join(dependencies, name), 'junction');
    }
    function run(source) {
      execFileSync(process.execPath, ['--input-type=module', '-e', source], { cwd: temp, env: { ...process.env, NODE_PATH: '' } });
    }
    pack('compiler');
    run(`
      import assert from 'node:assert/strict';
      import { compile, IncrementalCompiler } from '@open-intelligent-ui/compiler';
      import { createWorkerCompiler } from '@open-intelligent-ui/compiler/client';
      assert.equal(typeof createWorkerCompiler, 'function');
      assert.ok(import.meta.resolve('@open-intelligent-ui/compiler/worker').endsWith('/worker.js'));
      assert.deepEqual(new IncrementalCompiler().finish('<text>ok</text>'), compile('<text>ok</text>'));
      assert.throws(() => import.meta.resolve('acorn'), { code: 'ERR_MODULE_NOT_FOUND' });
    `);
    pack('core');
    linkDependency('acorn');
    run(`
      import assert from 'node:assert/strict';
      import { parseDsl, Runtime, documentSchema } from '@open-intelligent-ui/core';
      assert.throws(() => import.meta.resolve('react'), { code: 'ERR_MODULE_NOT_FOUND' });
      assert.ok(new Runtime(parseDsl('<title>Node SDK</title>', 'pack')));
      assert.ok(documentSchema.properties);
    `);
    pack('react');
    linkDependency('react');
    linkDependency('react-dom');
    run(`
      import assert from 'node:assert/strict';
      import { existsSync } from 'node:fs';
      import React from 'react';
      import { renderToStaticMarkup } from 'react-dom/server';
      import { Runtime, parseDsl } from '@open-intelligent-ui/core';
      import { UIRenderer, ThemeProvider } from '@open-intelligent-ui/react';
      assert.ok(existsSync(new URL(import.meta.resolve('@open-intelligent-ui/react/styles.css'))));
      const runtime = new Runtime(parseDsl('<title>Packaged SDK</title>', 'pack'));
      assert.match(renderToStaticMarkup(React.createElement(ThemeProvider, null, React.createElement(UIRenderer, { runtime }))), /Packaged SDK/);
    `);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('module worker owns a stream and accepts independent one-shot requests', async () => {
  const { Worker } = await import('node:worker_threads');
  const { createWorkerCompiler } = await import('@open-intelligent-ui/compiler/client');
  const { compile } = await import('@open-intelligent-ui/compiler');
  const url = import.meta.resolve('@open-intelligent-ui/compiler/worker');
  // Adapt only the Web Worker messaging primitives. Run the built worker in another isolate.
  const bootstrap = `
    import { parentPort } from 'node:worker_threads';
    globalThis.self = { postMessage: data => parentPort.postMessage(data) };
    await import(${JSON.stringify(url)});
    parentPort.on('message', data => self.onmessage({ data }));
  `;
  const thread = new Worker(new URL('data:text/javascript,' + encodeURIComponent(bootstrap)));
  const port = {
    postMessage: data => thread.postMessage(data),
    terminate: () => thread.terminate(),
  };
  thread.on('message', data => port.onmessage({ data }));
  thread.on('error', error => port.onerror(error));
  const client = createWorkerCompiler({ worker: port });
  try {
    await client.reset('stream');
    const [preview, once, final] = await Promise.all([
      client.append('<box><text>one</text><te'),
      client.compile('<title>independent</title>', 'once'),
      client.finish('xt>two</text></box>'),
    ]);
    assert.equal(preview.children[0].children.length, 1);
    assert.equal(once.messageId, 'once');
    assert.deepEqual(final, compile('<box><text>one</text><text>two</text></box>', 'stream'));
    await assert.rejects(client.finish(), /reset/);
    await client.reset('next');
    assert.deepEqual(await client.finish('hello'), compile('hello', 'next'));
  } finally {
    client.dispose();
  }
});
