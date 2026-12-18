// The open scene lives in the URL as ?scene=<id>, so a reload opens the same scene (ADR-010).
export const readSceneParam = (): string | null =>
  new URLSearchParams(window.location.search).get('scene');

export function writeSceneParam(sceneId: string | null) {
  const url = new URL(window.location.href);
  if (sceneId) url.searchParams.set('scene', sceneId);
  else url.searchParams.delete('scene');
  window.history.replaceState(null, '', url);
}
