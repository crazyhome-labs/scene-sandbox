import type { Entries, Hass, SceneConfig, SceneListItem } from '../types';
import { nameOf } from './entry';

export const RESTORE_ID = 'scene_sandbox_restore';
const RESTORE_ENTITY = `scene.${RESTORE_ID}`;

export function listScenes(hass: Hass): SceneListItem[] {
  return Object.values(hass.states)
    .filter((s) => s.entity_id.startsWith('scene.') && s.entity_id !== RESTORE_ENTITY)
    .map((s) => ({
      entity_id: s.entity_id,
      name: nameOf(s, s.entity_id),
      icon: s.attributes.icon,
      id: s.attributes.id ? String(s.attributes.id) : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

const path = (id: string) => `config/scene/config/${id}`;

export const loadScene = (hass: Hass, id: string): Promise<SceneConfig> => hass.callApi<SceneConfig>('GET', path(id));

export async function saveScene(hass: Hass, c: SceneConfig): Promise<void> {
  const body: SceneConfig = { id: c.id, name: c.name.trim(), entities: c.entities };
  if (c.icon) body.icon = c.icon;
  await hass.callApi('POST', path(c.id), body);
}

export async function deleteScene(hass: Hass, id: string): Promise<void> {
  await hass.callApi('DELETE', path(id));
}

/** The only place (with restoreScene) that talks to devices. Snapshot first, apply only if it worked. */
export async function testScene(hass: Hass, entities: Entries): Promise<void> {
  await hass.callService('scene', 'create', { scene_id: RESTORE_ID, snapshot_entities: Object.keys(entities) });
  await hass.callService('scene', 'apply', { entities });
}

export async function restoreScene(hass: Hass): Promise<void> {
  await hass.callService('scene', 'turn_on', { entity_id: RESTORE_ENTITY });
}
