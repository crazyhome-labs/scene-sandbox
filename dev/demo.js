// Demo page for the README GIF: a fake house on the left mirrors what devices really do.
import '../custom_components/scene_sandbox/www/scene-sandbox-panel.js';
const e = (id, state, a = {}) => [id, { entity_id: id, state, attributes: { friendly_name: id, ...a } }];
const live = {
  'light.living_room': { state: 'on', brightness: 255, color_temp_kelvin: 4000 },
  'light.hall': { state: 'on', brightness: 255, rgb_color: [255, 255, 255] },
  'cover.kitchen': { state: 'open', current_position: 100 },
};
const states = Object.fromEntries([
  e('light.living_room', 'on', { friendly_name: 'Living room', brightness: 255, color_mode: 'color_temp', color_temp_kelvin: 4000, min_color_temp_kelvin: 2000, max_color_temp_kelvin: 6500, supported_color_modes: ['color_temp'] }),
  e('light.hall', 'on', { friendly_name: 'Hall', brightness: 255, color_mode: 'rgb', rgb_color: [255, 255, 255], supported_color_modes: ['rgb'] }),
  e('cover.kitchen', 'open', { friendly_name: 'Kitchen blind', current_position: 100 }),
  e('scene.good_night', 'unknown', { friendly_name: 'Good night', id: '1' }),
  e('scene.movie', 'unknown', { friendly_name: 'Movie night', id: '2' }),
  e('scene.morning', 'unknown', { friendly_name: 'Morning', id: '3' }),
]);
const configs = {
  1: { id: '1', name: 'Good night', entities: { 'light.living_room': { state: 'on', brightness: 255, color_temp_kelvin: 4000 }, 'light.hall': { state: 'on', brightness: 255, rgb_color: [255, 255, 255] }, 'cover.kitchen': { state: 'open', current_position: 100 } } },
  2: { id: '2', name: 'Movie night', entities: {} }, 3: { id: '3', name: 'Morning', entities: {} },
};
let snapshot = null; let sent = 0;
function paint() {
  const L = live['light.living_room'], H = live['light.hall'], K = live['cover.kitchen'];
  const glow = (on, b, rgb) => on === 'on' ? `rgba(${rgb.join(',')},${0.25 + 0.75 * (b / 255)})` : '#2a2a2a';
  const k2rgb = (k) => k < 3000 ? [255, 170, 80] : [255, 240, 210];
  const set = (id, bg, txt) => { const d = document.getElementById(id); d.querySelector('.bulb').style.background = bg; d.querySelector('.bulb').style.boxShadow = bg === '#2a2a2a' ? 'none' : `0 0 28px ${bg}`; d.querySelector('small').textContent = txt; };
  set('d-living', glow(L.state, L.brightness ?? 255, k2rgb(L.color_temp_kelvin ?? 4000)), L.state === 'on' ? `On · ${Math.round((L.brightness ?? 255) / 2.55)}%` : 'Off');
  set('d-hall', glow(H.state, H.brightness ?? 255, H.rgb_color ?? [255, 255, 255]), H.state === 'on' ? `On · ${Math.round((H.brightness ?? 255) / 2.55)}%` : 'Off');
  set('d-kitchen', K.state === 'open' ? '#3a5f7a' : '#2a2a2a', K.state === 'open' ? `Open · ${K.current_position}%` : 'Closed');
  document.getElementById('n').textContent = sent;
}
window.caption = (t) => { document.getElementById('cap').textContent = t; };
const hass = {
  states, locale: { language: 'en' }, user: { is_admin: true }, areas: {}, entities: {},
  callService: async (domain, service, data) => {
    sent++;
    if (service === 'create') snapshot = structuredClone(live);
    if (service === 'apply') for (const [id, v] of Object.entries(data.entities)) live[id] = { ...live[id], ...v };
    if (service === 'turn_on' && snapshot) Object.assign(live, snapshot);
    paint();
  },
  callApi: async (m, path) => { const id = path.split('/').pop(); return m === 'GET' ? structuredClone(configs[id]) : {}; },
};
const el = document.createElement('scene-sandbox-panel');
el.hass = hass; el.narrow = false;
document.getElementById('app').appendChild(el);
paint();
