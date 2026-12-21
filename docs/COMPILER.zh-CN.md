# 独立编译器

从仓库根目录执行 `npm ci`、`npm run build:lib`。工作区包尚未发布。编译器仅处理语法和资源预算，输出可结构化克隆的 `iui/0.1` Document，包含节点、声明、源码位置和诊断。编译过程不会执行表达式、加载资源或运行 HTML。需要校验、交互或渲染时，继续使用 Core 和 React 的宿主授权与隔离机制。

## 完整输入与追加流

```ts
import { compile, IncrementalCompiler } from '@open-intelligent-ui/compiler';

const source = '<box><text>已完成</text><text>7</text></box>';
const doc = compile(source, 'message-1');
const stream = new IncrementalCompiler('message-1');
const preview = stream.append('<box><text>已完成</text><te');
const final = stream.finish('xt>7</text></box>');
// final 与 doc 等价。preview 中只有第一个 text，外层 box 仍未闭合。
```

- 每次只传新增字符串。编译器复用已确定的节点、容器栈和计数，`committedOffset` 表示可继续扫描的 UTF-16 偏移。跨块未完成的语法会从安全位置重新扫描，原始块结束行在换行或最终确认前仍可能变化。
- 返回值是只读使用的完整快照，非增量补丁。构造、传递大快照仍有成本，建议按帧或短时间窗口合并小块。预览的 `complete` 固定为 false，只用于展示。最终检查 `complete` 和 `diagnostics`，失败时保留 Markdown。预览阶段不执行 AppBlock 或宿主动作。
- 内容被替换时调用 `reset()` 并重新输入。结束后再次追加也需先重置。预算按整条消息累计，超过 200,000 字节会释放输入并保留超限状态直到重置。不同消息使用不同实例。组件交互状态由宿主管理。
- Core 继续导出 `parseDsl`、`parseDslPreview`、`StreamParser`。旧版 `StreamParser` 在容器闭合前隐藏其内容，新的 `IncrementalCompiler` 可展示已完成的子节点。

## 浏览器模块 Worker

```ts
import { createWorkerCompiler } from '@open-intelligent-ui/compiler/client';

const client = createWorkerCompiler({ timeoutMs: 5000 });
try {
  await client.reset('message-1');
  const preview = await client.append('<box><text>进度</text>');
  const final = await client.finish('</box>');
  const another = await client.compile('<text>独立请求</text>', 'message-2');
} finally {
  client.dispose();
}
```

每个客户端拥有一个专用 Worker 和一条追加流。`compile` 不改变当前流。请求按编号配对，`reset` 按队列顺序开始新流。切换会话需要立即取消旧请求时调用 `dispose()`。超时包含排队时间，超时或线程异常将终止 Worker 并拒绝全部待处理请求。调用方可保留正文并在下一次请求时新建客户端。

默认入口通过 `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })` 加载。构建工具需要支持模块 Worker，并让站点的 worker-src 策略允许该资源。如需自行托管，可将 Compiler 的整个 dist 目录按原结构部署到同源静态目录，再传入 `{ worker: new Worker('/iui/worker.js', { type: 'module' }) }`。不要在页面主线程直接导入 `/worker`。Worker 仅隔离编译开销，表达式执行和 HTML 沙箱仍由各自的运行时负责。
