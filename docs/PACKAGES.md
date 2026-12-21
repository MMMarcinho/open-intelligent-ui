# Workspace and distribution boundaries

Keep the dependency direction one-way: host integrations consume `core` and/or `react`, React depends on core, core depends on the standalone compiler, and the compiler has no runtime dependencies. Shared reply and host wiring under `services/` is internal. A new public package is worthwhile when it has a separate consumer or delivery channel, not just a different directory.

| Workspace | Consume or distribute |
| --- | --- |
| `@open-intelligent-ui/compiler` | Compile full documents or append chunks. The optional `/client` manages a dedicated module worker. See the [compiler guide](COMPILER.zh-CN.md). |
| `@open-intelligent-ui/core` | Server and framework-independent use. Import the package root for parsing, schema, validation, runtime, and host contracts. |
| `@open-intelligent-ui/react` | UI renderer, components, theme, and the separate `/styles.css` export. React and React DOM are peer dependencies supplied by the host. |
| `@open-intelligent-ui/chrome-extension` | Private workspace. Build and load `dist/chrome-extension` as MV3. The npm name is a workspace identifier, not a Chrome install mechanism. |
| `open-intelligent-ui-dsh-plugin` | Bundled DSH server entry, browser client, and Cordis patch. Keeps the existing npm name, loader ID and installation commands. See the [plugin guide](../packages/dsh-plugin/README.md). |
| `@open-intelligent-ui/muse-app-adapter` | Private compiler/bridge workspace. The existing root `/muse-app-adapter` export still works. |

From the root, using Node 24:

```sh
npm ci
npm run typecheck
npm test
npm run build
npm pack --workspace @open-intelligent-ui/compiler --dry-run
npm pack --workspace @open-intelligent-ui/core --dry-run
npm pack --workspace @open-intelligent-ui/react --dry-run
npm pack --workspace open-intelligent-ui-dsh-plugin --dry-run
```

The test suite packs Compiler, Core and React and exercises those tarballs from a separate consumer directory. The existing root exports forward to the same scoped SDK instances. No version is published by these commands. When switching an external server or React host from vendored artifacts, pin the SDKs to the tested compatible versions, verify against the existing snapshots, and switch only in that host's own change. Visualization persistence, compact message history and summary inputs belong to the host, not the renderer SDK.
