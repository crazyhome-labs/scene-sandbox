import { describe, it, expect } from 'vitest';
import { entryFromState, entriesFromStates, isDirty, validateScene, newSceneId, pctToBrightness, brightnessToPct, kelvinBounds, rgbToHex, hexToRgb, parseAttrs, stringifyAttrs, controlKind, filterEntities, setEntryState } from '../src/core/entry';
import { t, pickLang } from '../src/core/i18n';
import { states } from './fixtures';

describe('entryFromState', () => {
  it('light in color_temp mode keeps brightness + kelvin only', () => {
    expect(entryFromState(states['light.living_room'])).toEqual({ state: 'on', brightness: 128, color_temp_kelvin: 3000 });
  });
  it('light in rgb mode keeps rgb_color', () => {
    expect(entryFromState(states['light.hall'])).toEqual({ state: 'on', brightness: 255, rgb_color: [255, 0, 128] });
  });
  it('light off is just the state', () => expect(entryFromState(states['light.desk'])).toEqual({ state: 'off' }));
  it('fan, media_player, cover, climate, lock', () => {
    expect(entryFromState(states['fan.bedroom'])).toEqual({ state: 'on', percentage: 66 });
    expect(entryFromState(states['media_player.tv'])).toEqual({ state: 'playing', volume_level: 0.35 });
    expect(entryFromState(states['cover.kitchen'])).toEqual({ state: 'open', current_position: 80 });
    expect(entryFromState(states['climate.hall'])).toEqual({ state: 'heat', temperature: 19.5 });
    expect(entryFromState(states['lock.front_door'])).toEqual({ state: 'locked' });
  });
  it('other domain: state + attributes without noise', () => {
    expect(entryFromState(states['sensor.outdoor_temp'])).toEqual({ state: '12.3' });
  });
  it('entriesFromStates skips missing entities', () => {
    expect(Object.keys(entriesFromStates(states, ['switch.coffee', 'light.nope']))).toEqual(['switch.coffee']);
  });
});

describe('conversions', () => {
  it('brightness <-> percent', () => {
    expect(pctToBrightness(100)).toBe(255);
    expect(pctToBrightness(0)).toBe(0);
    expect(brightnessToPct(128)).toBe(50);
    expect(brightnessToPct(undefined)).toBe(100);
  });
  it('kelvin bounds from state, with defaults', () => {
    expect(kelvinBounds(states['light.living_room'])).toEqual([2000, 6500]);
    expect(kelvinBounds(undefined)).toEqual([2000, 6500]);
  });
  it('rgb <-> hex', () => {
    expect(rgbToHex([255, 0, 128])).toBe('#ff0080');
    expect(hexToRgb('#ff0080')).toEqual([255, 0, 128]);
  });
});

describe('controlKind', () => {
  it('maps domains', () => {
    expect(controlKind('light.x')).toBe('light');
    expect(controlKind('switch.x')).toBe('toggle');
    expect(controlKind('input_boolean.x')).toBe('toggle');
    expect(controlKind('sensor.x')).toBe('generic');
    expect(controlKind('climate.x')).toBe('climate');
  });
});

describe('parseAttrs', () => {
  it('parses JSON', () => expect(parseAttrs('{"a": 1}')).toEqual({ ok: true, value: { a: 1 } }));
  it('parses flat YAML', () => expect(parseAttrs('a: 1\nb: hello\nc: [1, 2]\nd: true')).toEqual({ ok: true, value: { a: 1, b: 'hello', c: [1, 2], d: true } }));
  it('empty is empty object', () => expect(parseAttrs('  ')).toEqual({ ok: true, value: {} }));
  it('rejects garbage', () => expect(parseAttrs('{oops').ok).toBe(false));
  it('round-trips', () => {
    const v = { a: 1, b: 'x', c: [1, 2] };
    expect(parseAttrs(stringifyAttrs(v))).toEqual({ ok: true, value: v });
  });
});

describe('dirty + validation', () => {
  const base = { id: '1', name: 'A', entities: { 'switch.coffee': { state: 'on' } } };
  it('identical is clean regardless of key order', () => {
    expect(isDirty(base, { id: '1', entities: { 'switch.coffee': { state: 'on' } }, name: 'A' })).toBe(false);
  });
  it('detects changes', () => {
    expect(isDirty(base, { ...base, name: 'B' })).toBe(true);
    expect(isDirty(base, { ...base, entities: { 'switch.coffee': { state: 'off' } } })).toBe(true);
    expect(isDirty(base, { ...base, icon: 'mdi:x' })).toBe(true);
  });
  it('validation', () => {
    expect(validateScene(base)).toEqual([]);
    expect(validateScene({ ...base, name: '  ' })).toContain('name_required');
    expect(validateScene({ ...base, entities: { 'switch.coffee': { state: '' } } })).toContain('state_required');
    expect(validateScene({ ...base, entities: { 'light.x': { state: 'on', brightness: 300 } } })).toContain('brightness_range');
  });
  it('newSceneId is a numeric timestamp string', () => expect(newSceneId(1700000000123)).toBe('1700000000123'));
  it('setEntryState drops attributes when turned off', () => {
    expect(setEntryState('light.x', { state: 'on', brightness: 10 }, 'off')).toEqual({ state: 'off' });
    expect(setEntryState('cover.x', { state: 'open', current_position: 5 }, 'closed')).toEqual({ state: 'closed', current_position: 0 });
  });
});

describe('filterEntities', () => {
  const hass: any = { states, entities: { 'light.hall': { area_id: 'hallway' } }, areas: { hallway: { name: 'Hallway' } } };
  it('by name or id', () => {
    expect(filterEntities(hass, { query: 'coffee' }).map((x) => x.entity_id)).toEqual(['switch.coffee']);
    expect(filterEntities(hass, { query: 'KITCHEN' }).map((x) => x.entity_id)).toEqual(['cover.kitchen']);
  });
  it('by domain and area, never lists scenes', () => {
    expect(filterEntities(hass, { domain: 'light' }).length).toBe(3);
    expect(filterEntities(hass, { area: 'hallway' }).map((x) => x.entity_id)).toEqual(['light.hall']);
    expect(filterEntities(hass, {}).some((x) => x.entity_id.startsWith('scene.'))).toBe(false);
  });
});

describe('i18n', () => {
  it('picks fr / falls back to en', () => {
    expect(pickLang('fr-CA')).toBe('fr');
    expect(pickLang('de')).toBe('en');
    expect(pickLang(undefined)).toBe('en');
  });
  it('translates with vars', () => {
    expect(t('en', 'toast_saved')).toBeTruthy();
    expect(t('fr', 'test')).not.toBe(t('en', 'test'));
    expect(t('en', 'n_entities', { n: 3 })).toContain('3');
  });
  it('fr covers every en key', async () => {
    const { en, fr } = await import('../src/core/i18n');
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });
});

import { entryFromState as _efs, filterEntities as _fe } from '../src/core/entry';
describe('offline devices and picker domains', () => {
  it('an offline light gets a usable default state, never "unavailable"', () => {
    expect(_efs({ entity_id: 'light.desk', state: 'unavailable', attributes: {} } as any)).toEqual({ state: 'on' });
    expect(_efs({ entity_id: 'cover.attic', state: 'unknown', attributes: {} } as any)).toEqual({ state: 'closed' });
  });
  it('the picker only lists domains a scene can set', () => {
    const hass: any = { states: {
      'light.a': { entity_id: 'light.a', state: 'on', attributes: {} },
      'automation.b': { entity_id: 'automation.b', state: 'on', attributes: {} },
      'sensor.c': { entity_id: 'sensor.c', state: '3', attributes: {} },
    } };
    expect(_fe(hass, {}).map((s: any) => s.entity_id)).toEqual(['light.a']);
  });
});

import { setEntryState as _ses } from '../src/core/entry';
describe('cover state and position stay consistent', () => {
  it('closing sets position 0, opening restores a positive position', () => {
    expect(_ses('cover.k', { state: 'open', current_position: 80 }, 'closed')).toEqual({ state: 'closed', current_position: 0 });
    expect(_ses('cover.k', { state: 'closed', current_position: 0 }, 'open')).toEqual({ state: 'open', current_position: 100 });
  });
});
