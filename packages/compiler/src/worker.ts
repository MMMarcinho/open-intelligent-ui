import { compile, IncrementalCompiler } from './parser.js';
import type { Request, Reply } from './messages.js';

// Dedicated module worker only. One stream per worker, one-shot requests are independent.
let stream = new IncrementalCompiler();
function handle(request: Request): Reply {
  const { id } = request;
  switch (request.op) {
    case 'compile':
      return { id, document: compile(request.source, request.messageId) };
    case 'reset':
      stream = new IncrementalCompiler(request.messageId);
      return { id };
    case 'append':
    case 'finish':
      return { id, document: stream.append(request.chunk, request.op === 'finish') };
    default:
      throw new Error('Unknown compiler request');
  }
}

if (typeof self === 'undefined' || typeof document !== 'undefined') {
  throw new Error('Load the compiler worker as a dedicated module worker');
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  try {
    self.postMessage(handle(data));
  } catch (error) {
    self.postMessage({ id: data?.id, error: String(error) } satisfies Reply);
  }
};
