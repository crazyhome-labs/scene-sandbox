import { describe, it, expect } from 'vitest';
import { listScenes, loadScene, saveScene, deleteScene, testScene, restoreScene, RESTORE_ID } from '../src/core/api';
import { makeHass } from './fixtures';

describe('api', () => {
  it('lists scenes, editable only with an id', () => {
    const items = listScenes(makeHass());
    expect(items.map((i) => [i.name, i.id])).toEqual([['Good night', '1700000000001'], ['Movie', '1700000000002'], ['YAML only', null]]);
    expect(items[1].icon).toBe('mdi:movie');
  });
  it('hides the temporary restore scene', () => {
    const h = makeHass();
    h.states['scene.scene_sandbox_restore'] = { entity_id: 'scene.scene_sandbox_restore', state: 'unknown', attributes: { friendly_name: 'x' } };
    expect(listScenes(h).some((i) => i.entity_id === 'scene.scene_sandbox_restore')).toBe(false);
  });
  it('load / save / delete use the config endpoints', async () => {
    const h = makeHass();
    expect((await loadScene(h, '1700000000001')).name).toBe('Good night');
    expect(h.callApi).toHaveBeenCalledWith('GET', 'config/scene/config/1700000000001');
    await saveScene(h, { id: '9', name: 'N', icon: '', entities: { 'switch.coffee': { state: 'on' } } });
    expect(h.callApi).toHaveBeenCalledWith('POST', 'config/scene/config/9', { id: '9', name: 'N', entities: { 'switch.coffee': { state: 'on' } } });
    await deleteScene(h, '9');
    expect(h.callApi).toHaveBeenCalledWith('DELETE', 'config/scene/config/9');
    expect(h.callService).not.toHaveBeenCalled();
  });
  it('test = snapshot then apply; restore = turn_on snapshot', async () => {
    const h = makeHass();
    const ents = { 'light.living_room': { state: 'on', brightness: 10 }, 'cover.kitchen': { state: 'closed' } };
    await testScene(h, ents);
    expect(h.callService.mock.calls).toEqual([
      ['scene', 'create', { scene_id: RESTORE_ID, snapshot_entities: ['light.living_room', 'cover.kitchen'] }],
      ['scene', 'apply', { entities: ents }],
    ]);
    h.callService.mockClear();
    await restoreScene(h);
    expect(h.callService.mock.calls).toEqual([['scene', 'turn_on', { entity_id: 'scene.scene_sandbox_restore' }]]);
  });
  it('test does not apply when the snapshot fails', async () => {
    const h = makeHass();
    h.callService.mockRejectedValueOnce(new Error('boom'));
    await expect(testScene(h, { 'switch.coffee': { state: 'on' } })).rejects.toThrow();
    expect(h.callService).toHaveBeenCalledTimes(1);
  });
});
