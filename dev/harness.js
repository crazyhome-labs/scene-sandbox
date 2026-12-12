// Local test page: mounts the built panel with a fake `hass`. No real Home Assistant involved.
import '../custom_components/scene_sandbox/www/scene-sandbox-panel.js';

const p = new URLSearchParams(location.search);
if (p.get('theme') === 'dark') document.documentElement.classList.add('dark');
const e = (id, state, a = {}) => [id, { entity_id: id, state, attributes: { friendly_name: id, ...a } }];
const states = Object.fromEntries([
  e('light.living_room', 'on', { friendly_name: 'Living room', brightness: 128, color_mode: 'color_temp', color_temp_kelvin: 3000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: ['color_temp', 'xy'] }),
  e('light.hall', 'on', { friendly_name: 'Hall', brightness: 255, color_mode: 'rgb', rgb_color: [255, 0, 128], supported_color_modes: ['rgb'] }),
  e('switch.coffee', 'on', { friendly_name: 'Coffee machine' }),
  e('fan.bedroom', 'on', { friendly_name: 'Bedroom fan', percentage: 66 }),
  e('lock.front_door', 'locked', { friendly_name: 'Front door' }),
  e('media_player.tv', 'playing', { friendly_name: 'TV', volume_level: 0.35 }),
  e('cover.kitchen', 'open', { friendly_name: 'Kitchen blind', current_position: 80 }),
  e('climate.hall', 'heat', { friendly_name: 'Hall heating', hvac_modes: ['off', 'heat', 'auto'], min_temp: 7, max_temp: 30, temperature: 19.5 }),
  e('sensor.outdoor_temp', '12.3', { friendly_name: 'Outdoor', unit_of_measurement: '°C' }),
  e('scene.good_night', 'unknown', { friendly_name: 'Good night', id: '1' }),
  e('scene.movie', 'unknown', { friendly_name: 'Movie', id: '2', icon: 'mdi:movie' }),
  e('scene.yaml_only', 'unknown', { friendly_name: 'YAML only' }),
]);
const configs = {
  1: { id: '1', name: 'Good night', entities: { 'light.living_room': { state: 'on', brightness: 26, color_temp_kelvin: 2200 }, 'light.hall': { state: 'on', brightness: 128, rgb_color: [255, 120, 40] }, 'cover.kitchen': { state: 'closed', current_position: 0 }, 'lock.front_door': { state: 'locked' }, 'climate.hall': { state: 'heat', temperature: 17 }, 'fan.bedroom': { state: 'on', percentage: 33 }, 'media_player.tv': { state: 'on', volume_level: 0.2 }, 'sensor.outdoor_temp': { state: '10', foo: 'bar' } } },
  2: { id: '2', name: 'Movie', icon: 'mdi:movie', entities: {} },
};
window.serviceCalls = [];
const hass = {
  states, locale: { language: p.get('lang') ?? 'en' }, user: { is_admin: true },
  areas: { living: { name: 'Living' } }, entities: {},
  callService: async (...a) => { window.serviceCalls.push(a); },
  callApi: async (m, path) => { const id = path.split('/').pop(); if (m === 'GET') return structuredClone(configs[id]); return {}; },
};
const el = document.createElement('scene-sandbox-panel');
el.hass = hass; el.narrow = innerWidth < 600;
document.body.appendChild(el);
window.panel = el;
