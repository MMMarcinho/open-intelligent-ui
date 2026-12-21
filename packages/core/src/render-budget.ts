import { limits } from './types.js';

export class RenderBudgetExceeded extends Error {
  constructor() { super('UI 展开超过消息级节点或深度上限'); }
}

/** Share one budget across roots and all loop iterations in a message. */
export class RenderBudget {
  private remaining = limits.renderNodes;
  visit(depth: number): void {
    if (depth > limits.depth || --this.remaining < 0) throw new RenderBudgetExceeded();
  }
}
