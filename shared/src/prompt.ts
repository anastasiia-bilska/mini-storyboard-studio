import type { Character } from './fixtures';
import type { Shot } from './types';

/** Image prompt of the shot's current version: type, setting, action, who is in frame (ADR-006). */
export function buildImagePrompt(shot: Shot, characters: Character[]): string {
  const cast = shot.characters.flatMap((id) => {
    const c = characters.find((x) => x.id === id);
    return c ? [`${c.name}: ${c.look}, wearing ${c.outfit}`] : [];
  });
  return [
    shot.shotType && `Shot type: ${shot.shotType.replace('_', ' ')}.`,
    shot.setting && `Setting: ${shot.setting}.`,
    `Action: ${shot.action}`,
    cast.length > 0 && `Characters: ${cast.join('; ')}.`,
    shot.extras.length > 0 && `Extras: ${shot.extras.join(', ')}.`,
  ]
    .filter(Boolean)
    .join('\n');
}
