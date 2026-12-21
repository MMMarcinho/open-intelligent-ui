import type { Command, Reply, Request } from './messages.js';
import type { Document } from './types.js';

export interface WorkerOptions {
  /** The client takes ownership of this dedicated worker, including termination. */
  worker?: Worker;
  /** Per request, including queue time. A timeout invalidates the whole stream. */
  timeoutMs?: number;
}

export function createWorkerCompiler({ worker, timeoutMs = 5000 }: WorkerOptions = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError('Expected a positive timeout');
  const thread = worker ?? new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  let sequence = 0;
  let stopped: Error | undefined;
  const pending = new Map<number, {
    resolve: (value: Document | undefined) => void;
    reject: (error: unknown) => void;
    timer: ReturnType<typeof setTimeout>;
  }>();

  function stop(reason: Error) {
    if (stopped) return;
    stopped = reason;
    thread.terminate();
    for (const job of pending.values()) {
      clearTimeout(job.timer);
      job.reject(reason);
    }
    pending.clear();
  }

  thread.onerror = event => stop(new Error(event.message || 'Compiler worker failed'));
  thread.onmessageerror = () => stop(new Error('Invalid compiler worker message'));
  thread.onmessage = ({ data }: MessageEvent<Reply>) => {
    const job = pending.get(data.id);
    if (!job) return;
    pending.delete(data.id);
    clearTimeout(job.timer);
    if ('error' in data) job.reject(new Error(data.error));
    else job.resolve(data.document);
  };

  function request(command: Command): Promise<Document | undefined> {
    if (stopped) return Promise.reject(stopped);
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => stop(new Error('Compiler worker timed out')), timeoutMs);
      pending.set(id, { resolve, reject, timer });
      try {
        thread.postMessage({ ...command, id } satisfies Request);
      } catch (error) {
        stop(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  async function documentFor(command: Exclude<Command, {op:'reset'}>) {
    const result = await request(command);
    if (!result) throw new Error('Missing compiler document');
    return result;
  }

  return {
    compile: (source: string, messageId = 'preview') => documentFor({ op: 'compile', source, messageId }),
    reset: async (messageId = 'preview') => { await request({ op: 'reset', messageId }); },
    append: (chunk: string) => documentFor({ op: 'append', chunk }),
    finish: (chunk = '') => documentFor({ op: 'finish', chunk }),
    dispose: () => stop(new Error('Compiler worker disposed')),
  };
}
