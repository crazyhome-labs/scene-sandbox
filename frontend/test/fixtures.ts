import { vi } from 'vitest';
import type { Hass, HassEntity } from '../src/types';

const e = (entity_id: string, state: string, attributes: Record<string, any> = {}): HassEntity => ({ entity_id, state, attributes: { friendly_name: entity_id, ...attributes } });

// Fictional home, no real data.
export const states: Record<string, HassEntity> = Object.fromEntries([
  e('light.living_room', 'on', { friendly_name: 'Living room', brightness: 128, color_mode: 'color_temp', color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: ['color_temp', 'xy'], supported_features: 44 }),
  e('light.hall', 'on', { friendly_name: 'Hall', brightness: 255, color_mode: 'rgb', rgb_color: [255, 0, 128], supported_color_modes: ['rgb'] }),
  e('light.desk', 'off', { friendly_name: 'Desk', supported_color_modes: ['onoff'] }),
  e('switch.coffee', 'on', { friendly_name: 'Coffee machine' }),
  e('fan.bedroom', 'on', { friendly_name: 'Bedroom fan', percentage: 66 }),
  e('lock.front_door', 'locked', { friendly_name: 'Front door' }),
  e('media_player.tv', 'playing', { friendly_name: 'TV', volume_level: 0.35 }),
  e('cover.kitchen', 'open', { friendly_name: 'Kitchen blind', current_position: 80 }),
  e('climate.hall', 'heat', { friendly_name: 'Hall heating', hvac_modes: ['off', 'heat', 'auto'], min_temp: 7, max_temp: 30, temperature: 19.5, current_temperature: 20 }),
  e('sensor.outdoor_temp', '12.3', { friendly_name: 'Outdoor', unit_of_measurement: '°C' }),
  e('input_text.door_message', 'Welcome', { friendly_name: 'Door message' }),
  e('scene.good_night', 'unknown', { friendly_name: 'Good night', id: '1700000000001' }),
  e('scene.movie', 'unknown', { friendly_name: 'Movie', id: '1700000000002', icon: 'mdi:movie' }),
  e('scene.yaml_only', 'unknown', { friendly_name: 'YAML only' }),
].map((x) => [x.entity_id, x]));

export const configs: Record<string, any> = {
  '1700000000001': { id: '1700000000001', name: 'Good night', entities: { 'light.living_room': { state: 'off' }, 'cover.kitchen': { state: 'closed', current_position: 0 } } },
  '1700000000002': { id: '1700000000002', name: 'Movie', icon: 'mdi:movie', entities: { 'light.living_room': { state: 'on', brightness: 40 } } },
};

export function makeHass(over: Partial<Hass> = {}): Hass & { callService: ReturnType<typeof vi.fn>; callApi: ReturnType<typeof vi.fn> } {
  const callApi = vi.fn(async (method: string, path: string, body?: any) => {
    const m = path.match(/^config\/scene\/config\/(.+)$/);
    if (method === 'GET' && m) {
      if (configs[m[1]]) return structuredClone(configs[m[1]]);
      throw Object.assign(new Error('Not Found'), { status_code: 404 });
    }
    return { result: 'ok' };
  });
  const callService = vi.fn(async () => undefined);
  return { states: structuredClone(states), locale: { language: 'en' }, user: { is_admin: true }, callService, callApi, ...over } as any;
}
