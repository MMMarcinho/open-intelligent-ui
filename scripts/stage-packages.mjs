import { cp, copyFile, mkdir, rm, writeFile } from 'node:fs/promises';

for (const name of ['compiler', 'core', 'react']) {
  const entry = new URL(`../packages/${name}/`, import.meta.url);
  const dist = new URL('dist/', entry);
  await rm(dist, { recursive: true, force: true });
  await cp(new URL(`../dist/lib/packages/${name}/src/`, import.meta.url), dist, { recursive: true });
  await copyFile(new URL('../LICENSE', import.meta.url), new URL('LICENSE', entry));
  if (name === 'react') await copyFile(new URL('src/styles.css', entry), new URL('styles.css', dist));
}

const compat = new URL('../dist/lib/compat/', import.meta.url);
await mkdir(compat, { recursive: true });
for (const name of ['core', 'react']) {
  for (const extension of ['js', 'd.ts']) {
    await writeFile(new URL(`${name}.${extension}`, compat), `export * from '@open-intelligent-ui/${name}';\n`);
  }
}
