import type { Value } from '@open-intelligent-ui/compiler';
export { limits, type Value, type Document, type Node, type Span, type Declaration, type Diagnostic, type Attribute } from '@open-intelligent-ui/compiler';
export type HostAction = { kind: 'copy' | 'issueNewTurn'; payload: string; id: string; messageId: string };
export type ResourceRequest = { kind: string; query?: Value; url?: string; props: Record<string, Value>; messageId: string };
export type AppBlockRequest = { messageId: string; id: string; title?: string; html: string };
export type HostAdapter = {
  requestAction?: (action: HostAction) => Promise<{ ok: boolean; message?: string }>;
  resolveResource?: (request: ResourceRequest) => Promise<{ ok: boolean; value?: Value; message?: string }>;
  /** Called only after a user presses Run. The host must review/allowlist this content. */
  /** 没有预审适配器时，宿主可按次向用户展示并确认完整源码。 */
  reviewGeneratedAppBlock?: (request: Readonly<AppBlockRequest>) => Promise<boolean>;
  authorizeAppBlock?: (request: AppBlockRequest) => Promise<{ ok: boolean; html?: string; message?: string }>;
};
