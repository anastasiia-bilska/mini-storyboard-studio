import type { BoardSnapshot, LlmShot } from '@studio/shared';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(path, {
    method: init.method,
    headers: init.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });

  const body = await res.json().catch(() => ({}));

  if (!res.ok) throw new ApiError(res.status, body.message ?? `HTTP ${res.status}`, body.code);

  return body as T;
}

export const getBoard = (sceneId: string | null) =>
  request<BoardSnapshot>(`/api/board${sceneId ? `?scene=${encodeURIComponent(sceneId)}` : ''}`);

export const createScene = (text: string) =>
  request<{ sceneId: string }>('/api/scenes', { method: 'POST', body: { text } });

export const resplitScene = (sceneId: string) =>
  request<unknown>(`/api/scenes/${encodeURIComponent(sceneId)}/split`, { method: 'POST' });

export const generate = (shotIds: string[], mode: 'all' | 'one' | 'retry') =>
  request<{ enqueued: number }>('/api/generate', { method: 'POST', body: { shotIds, mode } });

export const approveTake = (shotId: string, takeId: string) =>
  request<{ ok: true }>(`/api/shots/${encodeURIComponent(shotId)}/approve`, {
    method: 'POST',
    body: { takeId },
  });

export const removeApproval = (shotId: string) =>
  request<{ ok: true }>(`/api/shots/${encodeURIComponent(shotId)}/approve`, { method: 'DELETE' });

export const patchShot = (
  shotId: string,
  body: { baseVersion: number; action: string; line: LlmShot['line'] },
) => request<{ ok: true }>(`/api/shots/${encodeURIComponent(shotId)}`, { method: 'PATCH', body });

export const reorderShots = (sceneId: string, shotIds: string[]) =>
  request<{ ok: true }>(`/api/scenes/${encodeURIComponent(sceneId)}/order`, {
    method: 'PUT',
    body: { shotIds },
  });

export const renameScene = (sceneId: string, title: string) =>
  request<{ ok: true }>(`/api/scenes/${encodeURIComponent(sceneId)}`, {
    method: 'PATCH',
    body: { title },
  });
