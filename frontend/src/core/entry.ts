import type { Entries, Entry, Hass, HassEntity, SceneConfig } from '../types';

export const domainOf = (id: string): string => id.split('.')[0];

export type ControlKind = 'light' | 'toggle' | 'fan' | 'lock' | 'media_player' | 'cover' | 'climate' | 'generic';

export function controlKind(entityId: string): ControlKind {
  switch (domainOf(entityId)) {
    case 'light': return 'light';
    case 'switch':
    case 'input_boolean': return 'toggle';
    case 'fan': return 'fan';
    case 'lock': return 'lock';
    case 'media_player': return 'media_player';
    case 'cover': return 'cover';
    case 'climate': return 'climate';
    default: return 'generic';
  }
}

const NOISE = new Set([
  'friendly_name', 'icon', 'supported_features', 'device_class', 'unit_of_measurement', 'state_class',
  'entity_picture', 'attribution', 'restored', 'editable', 'id', 'assumed_state', 'supported_color_modes',
]);

/** Snapshot of one live state as a scene entry. Reads only; never calls a service. */
/** Domains a scene can set. Everything else (sensors, automations, people…) is hidden from the picker. */
export const SCENE_DOMAINS = new Set([
  'light', 'switch', 'fan', 'cover', 'climate', 'media_player', 'lock', 'input_boolean', 'input_number',
  'input_select', 'input_text', 'input_datetime', 'select', 'number', 'text', 'humidifier', 'water_heater',
  'vacuum', 'valve', 'siren', 'remote', 'alarm_control_panel', 'group',
]);

/** Sensible target when the device is offline right now (a scene cannot store "unavailable"). */
export function defaultState(entityId: string): string {
  switch (domainOf(entityId)) {
    case 'cover': case 'valve': return 'closed';
    case 'lock': return 'locked';
    case 'climate': case 'water_heater': return 'off';
    case 'light': case 'switch': case 'fan': case 'input_boolean': case 'media_player':
    case 'siren': case 'remote': case 'humidifier': case 'group': return 'on';
    default: return '';
  }
}

export const isOffline = (st: HassEntity | undefined): boolean => !st || st.state === 'unavailable' || st.state === 'unknown';

export function entryFromState(st: HassEntity): Entry {
  const a = st.attributes ?? {};
  if (isOffline(st)) return { state: defaultState(st.entity_id) };
  const out: Entry = { state: st.state };
  const pick = (k: string) => { if (a[k] !== undefined && a[k] !== null) out[k] = a[k]; };
  switch (controlKind(st.entity_id)) {
    case 'light':
      if (st.state === 'on') {
        pick('brightness');
        if (a.color_mode === 'color_temp') pick('color_temp_kelvin');
        else if (['rgb', 'hs', 'xy', 'rgbw', 'rgbww'].includes(a.color_mode)) {
          if (a.rgb_color) out.rgb_color = a.rgb_color;
        }
      }
      break;
    case 'fan': pick('percentage'); break;
    case 'media_player': pick('volume_level'); break;
    case 'cover': pick('current_position'); break;
    case 'climate': pick('temperature'); break;
    case 'generic':
      for (const [k, v] of Object.entries(a)) if (!NOISE.has(k)) out[k] = v;
      break;
    default: break;
  }
  return out;
}

export function entriesFromStates(states: Record<string, HassEntity>, ids: string[]): Entries {
  const out: Entries = {};
  for (const id of ids) if (states[id]) out[id] = entryFromState(states[id]);
  return out;
}

export const pctToBrightness = (pct: number): number => Math.round((Math.max(0, Math.min(100, pct)) * 255) / 100);
export const brightnessToPct = (b: number | undefined): number => (b === undefined ? 100 : Math.round((b * 100) / 255));

export function kelvinBounds(st: HassEntity | undefined): [number, number] {
  const a = st?.attributes ?? {};
  return [a.min_color_temp_kelvin ?? 2000, a.max_color_temp_kelvin ?? 6500];
}

export function supportsColor(st: HassEntity | undefined): boolean {
  const m: string[] = st?.attributes?.supported_color_modes ?? [];
  return m.some((x) => ['rgb', 'hs', 'xy', 'rgbw', 'rgbww'].includes(x));
}
export function supportsKelvin(st: HassEntity | undefined): boolean {
  return ((st?.attributes?.supported_color_modes ?? []) as string[]).includes('color_temp');
}

export const rgbToHex = (c: number[]): string => '#' + c.slice(0, 3).map((n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
export const hexToRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Turn an entity on/off in the stored config; light/fan/media_player lose attributes when off. */
export function setEntryState(entityId: string, entry: Entry, state: string): Entry {
  const k = controlKind(entityId);
  if (state === 'off' && (k === 'light' || k === 'fan' || k === 'media_player')) return { state };
  // A stored position wins over the state when the scene runs, so keep them consistent.
  if (k === 'cover' && (state === 'closed' || state === 'open')) {
    const pos = entry.current_position;
    if (state === 'closed') return { ...entry, state, current_position: 0 };
    return { ...entry, state, current_position: typeof pos === 'number' && pos > 0 ? pos : 100 };
  }
  return { ...entry, state };
}

export type ParseResult = { ok: true; value: Record<string, any> } | { ok: false };

function scalar(v: string): any {
  const s = v.trim();
  if (s === '') return null;
  try { return JSON.parse(s); } catch { /* fallthrough */ }
  return s.replace(/^(['"])(.*)\1$/, '$2');
}

/** Raw attributes editor: accepts JSON or flat YAML ("key: value" per line). */
export function parseAttrs(text: string): ParseResult {
  const src = text.trim();
  if (!src) return { ok: true, value: {} };
  if (src.startsWith('{')) {
    try {
      const v = JSON.parse(src);
      return v && typeof v === 'object' && !Array.isArray(v) ? { ok: true, value: v } : { ok: false };
    } catch { return { ok: false }; }
  }
  const out: Record<string, any> = {};
  for (const line of src.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const m = line.match(/^([A-Za-z0-9_.-]+)\s*:(.*)$/);
    if (!m) return { ok: false };
    out[m[1]] = scalar(m[2]);
  }
  return { ok: true, value: out };
}

export function stringifyAttrs(v: Record<string, any>): string {
  return Object.entries(v).map(([k, x]) => `${k}: ${typeof x === 'string' && !/^[\w .:/-]*$/.test(x) ? JSON.stringify(x) : typeof x === 'string' ? x : JSON.stringify(x)}`).join('\n');
}

function stable(v: any): any {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => [k, stable(v[k])]));
  return v;
}
export const canon = (c: SceneConfig): string => JSON.stringify(stable({ ...c, icon: c.icon || undefined }));
export const isDirty = (saved: SceneConfig, current: SceneConfig): boolean => canon(saved) !== canon(current);

export function validateScene(c: SceneConfig): string[] {
  const errs = new Set<string>();
  if (!c.name.trim()) errs.add('name_required');
  for (const e of Object.values(c.entities)) {
    if (typeof e.state !== 'string' || !e.state) errs.add('state_required');
    if (e.brightness !== undefined && !(e.brightness >= 0 && e.brightness <= 255)) errs.add('brightness_range');
    if (e.percentage !== undefined && !(e.percentage >= 0 && e.percentage <= 100)) errs.add('percentage_range');
  }
  return [...errs];
}

/** Same id scheme as the core scene editor. */
export const newSceneId = (now: number = Date.now()): string => String(now);

export interface EntityFilter { query?: string; domain?: string; area?: string }

export function areaOf(hass: Hass, entityId: string): string | undefined {
  const reg = hass.entities?.[entityId];
  if (reg?.area_id) return reg.area_id;
  if (reg?.device_id) return hass.devices?.[reg.device_id]?.area_id ?? undefined;
  return undefined;
}

export function filterEntities(hass: Hass, f: EntityFilter): HassEntity[] {
  const q = (f.query ?? '').trim().toLowerCase();
  return Object.values(hass.states)
    .filter((s) => SCENE_DOMAINS.has(domainOf(s.entity_id)))
    .filter((s) => !f.domain || domainOf(s.entity_id) === f.domain)
    .filter((s) => !f.area || areaOf(hass, s.entity_id) === f.area)
    .filter((s) => !q || s.entity_id.toLowerCase().includes(q) || String(s.attributes.friendly_name ?? '').toLowerCase().includes(q))
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

export const nameOf = (s: HassEntity | undefined, fallback = ''): string => String(s?.attributes?.friendly_name ?? fallback ?? s?.entity_id);
