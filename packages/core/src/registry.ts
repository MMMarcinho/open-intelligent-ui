export { registry, componentNames, byName, type Support, type ComponentSpec } from '@open-intelligent-ui/compiler';
export const safeUrl = (url: string): string | null => {
  try {
    const u = new URL(url);
    if (!['https:', 'http:'].includes(u.protocol)) return null;
    return u.href;
  } catch { return null; }
};
export const safeCssSize = (value: unknown): string | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return `${Math.max(0, Math.min(2000, value))}px`;
  if (typeof value === 'string' && /^(?:\d+(?:\.\d+)?(?:px|%|rem|em|vh|vw)|auto)$/.test(value)) return value;
  return undefined;
};
export const safeColor = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  if (/^#[0-9a-fA-F]{3,8}$/.test(value)) return value;
  const colors: Record<string,string> = { primary:'var(--iui-primary)',success:'var(--iui-success)',warning:'var(--iui-warning)',danger:'var(--iui-danger)',info:'var(--iui-info)',secondary:'var(--iui-text-muted)',tertiary:'var(--iui-text-muted)',default:'var(--iui-text)',subtle:'var(--iui-border)','surface-secondary':'var(--iui-surface-muted)','surface-tertiary':'var(--iui-surface-tertiary)',surface:'var(--iui-surface)' };
  return colors[value];
};
