import { describe, it, expect, beforeAll, vi } from 'vitest';
import '../src/panel';
import { makeHass } from './fixtures';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function mount(hass = makeHass()) {
  const el: any = document.createElement('scene-sandbox-panel');
  el.hass = hass;
  document.body.appendChild(el);
  await el.updateComplete;
  return { el, hass, $: (s: string) => el.shadowRoot.querySelector(s) as HTMLElement | null, $$: (s: string) => [...el.shadowRoot.querySelectorAll(s)] as HTMLElement[] };
}
const flush = async (el: any) => { await tick(); await el.updateComplete; await tick(); await el.updateComplete; };
const setInput = async (el: any, node: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string, ev = 'input') => {
  node.value = value; node.dispatchEvent(new Event(ev, { bubbles: true })); await flush(el);
};
async function openScene(m: Awaited<ReturnType<typeof mount>>, entity = 'scene.good_night') {
  m.$(`.scene-row[data-entity="${entity}"]`)!.click();
  await flush(m.el);
}

beforeAll(() => { document.body.innerHTML = ''; });

describe('scene list', () => {
  it('shows every scene; YAML-only ones are greyed and not clickable', async () => {
    const m = await mount();
    expect(m.$$('.scene-row').length).toBe(3);
    const ro = m.$('.scene-row[data-entity="scene.yaml_only"]')!;
    expect(ro.classList.contains('readonly')).toBe(true);
    expect(ro.textContent).toContain('read-only (not created in the UI)');
    ro.click(); await flush(m.el);
    expect(m.hass.callApi).not.toHaveBeenCalled();
    expect(m.$('[data-role="editor"]')).toBeNull();
  });
  it('groups same-named scenes by area and keeps unassigned scenes last', async () => {
    const hass = makeHass({
      areas: { west: { name: 'Office' }, east: { name: 'Bedroom' } },
      entities: {
        'scene.movie': { area_id: 'west' },
        'scene.good_night': { area_id: 'east' },
        'scene.yaml_only': { area_id: 'missing' },
      },
    });
    hass.states['scene.movie'].attributes.friendly_name = 'Bright';
    hass.states['scene.good_night'].attributes.friendly_name = 'Bright';
    const m = await mount(hass);
    expect(m.$$('h3, .scene-row').map((el) => el.dataset.entity ?? el.textContent)).toEqual([
      'Bedroom', 'scene.good_night', 'Office', 'scene.movie', 'No area', 'scene.yaml_only',
    ]);
    await openScene(m, 'scene.movie');
    expect(hass.callApi).toHaveBeenCalledWith('GET', 'config/scene/config/1700000000002');
  });
  it('keeps the flat list when no scenes have areas', async () => {
    const m = await mount();
    expect(m.$$('h3')).toHaveLength(0);
    expect(m.$$('.scene-row')).toHaveLength(3);
  });
  it('french UI from hass.locale', async () => {
    const m = await mount(makeHass({ locale: { language: 'fr' } }));
    expect(m.el.shadowRoot.textContent).toContain('lecture seule');
    expect(m.el.shadowRoot.textContent).toContain('Nouvelle scène');
  });
});

describe('editing is blind', () => {
  it('opens a scene and renders domain-aware controls', async () => {
    const m = await mount();
    await openScene(m);
    expect(m.hass.callApi).toHaveBeenCalledWith('GET', 'config/scene/config/1700000000001');
    expect(m.$$('.entity-row').map((r) => r.dataset.entity)).toEqual(['light.living_room', 'cover.kitchen']);
    expect(m.$('.entity-row[data-entity="cover.kitchen"] [data-ctl="position"]')).not.toBeNull();
  });

  it('every kind of edit triggers zero callService', async () => {
    const m = await mount();
    await openScene(m, 'scene.movie');
    // turn on + brightness + kelvin
    const row = () => m.$('.entity-row[data-entity="light.living_room"]')!;
    await setInput(m.el, row().querySelector('[data-ctl="brightness"]') as HTMLInputElement, '75');
    await setInput(m.el, row().querySelector('[data-ctl="kelvin"]') as HTMLInputElement, '4000');
    row().querySelector<HTMLElement>('[data-ctl="state"][data-value="off"]')!.click(); await flush(m.el);
    row().querySelector<HTMLElement>('[data-ctl="state"][data-value="on"]')!.click(); await flush(m.el);
    // rename
    await setInput(m.el, m.$('[data-field="name"]') as HTMLInputElement, 'Renamed');
    // add entities via picker
    m.$('[data-act="add"]')!.click(); await flush(m.el);
    await setInput(m.el, m.$('[data-field="search"]') as HTMLInputElement, 'coffee');
    (m.$('[data-pick="switch.coffee"]') as HTMLInputElement).click(); await flush(m.el);
    m.$('[data-act="add-selected"]')!.click(); await flush(m.el);
    expect(m.$('.entity-row[data-entity="switch.coffee"]')).not.toBeNull();
    // copy current state, copy all, remove
    m.$('.entity-row[data-entity="light.living_room"] [data-act="copy"]')!.click(); await flush(m.el);
    m.$('[data-act="copy-all"]')!.click(); await flush(m.el);
    m.$('.entity-row[data-entity="switch.coffee"] [data-act="remove"]')!.click(); await flush(m.el);
    expect(m.$('.entity-row[data-entity="switch.coffee"]')).toBeNull();
    expect(m.hass.callService).not.toHaveBeenCalled();
    expect(m.$('[data-role="dirty"]')).not.toBeNull();
  });

  it('copy current state reads hass.states into the config', async () => {
    const m = await openedWith('scene.movie');
    (await m).$('.entity-row[data-entity="light.living_room"] [data-act="copy"]')!.click();
    const mm = await m; await flush(mm.el);
    const slider = mm.$('.entity-row[data-entity="light.living_room"] [data-ctl="brightness"]') as HTMLInputElement;
    expect(slider.value).toBe('50'); // 128/255
    expect((mm.$('.entity-row[data-entity="light.living_room"] [data-ctl="kelvin"]') as HTMLInputElement).value).toBe('3000');
    expect(mm.hass.callService).not.toHaveBeenCalled();
  });

  it('unsaved indicator appears on edit and clears on save', async () => {
    const m = await mount();
    await openScene(m);
    expect(m.$('[data-role="dirty"]')).toBeNull();
    await setInput(m.el, m.$('[data-field="name"]') as HTMLInputElement, 'Good night 2');
    expect(m.$('[data-role="dirty"]')).not.toBeNull();
    m.$('[data-act="save"]')!.click(); await flush(m.el);
    expect(m.hass.callApi).toHaveBeenCalledWith('POST', 'config/scene/config/1700000000001', expect.objectContaining({ id: '1700000000001', name: 'Good night 2' }));
    expect(m.$('[data-role="dirty"]')).toBeNull();
    expect(m.$('.toast')!.textContent).toContain('Scene saved');
    expect(m.hass.callService).not.toHaveBeenCalled();
  });

  it('save error shows an error toast and keeps the draft dirty', async () => {
    const m = await mount();
    await openScene(m);
    m.hass.callApi.mockRejectedValueOnce(new Error('nope'));
    await setInput(m.el, m.$('[data-field="name"]') as HTMLInputElement, 'X');
    m.$('[data-act="save"]')!.click(); await flush(m.el);
    expect(m.$('.toast.error')!.textContent).toContain('Could not save');
    expect(m.$('[data-role="dirty"]')).not.toBeNull();
  });

  it('generic domain: state text + attributes textarea', async () => {
    const m = await mount();
    await openScene(m, 'scene.movie');
    m.$('[data-act="add"]')!.click(); await flush(m.el);
    (m.$('[data-pick="input_text.door_message"]') as HTMLInputElement).click(); await flush(m.el);
    m.$('[data-act="add-selected"]')!.click(); await flush(m.el);
    const row = m.$('.entity-row[data-entity="input_text.door_message"]')!;
    await setInput(m.el, row.querySelector('[data-ctl="attrs"]') as HTMLTextAreaElement, 'foo: 1');
    await setInput(m.el, row.querySelector('[data-ctl="raw-state"]') as HTMLInputElement, '99');
    m.$('[data-act="save"]')!.click(); await flush(m.el);
    const body = m.hass.callApi.mock.calls.find((c: any[]) => c[0] === 'POST')![2];
    expect(body.entities['input_text.door_message']).toEqual({ state: '99', foo: 1 });
  });
});

async function openedWith(entity: string) { const m = await mount(); await openScene(m, entity); return m; }

describe('create / delete', () => {
  it('new scene gets a Date.now id and saves with it', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1800000000000);
    const m = await mount();
    m.$('[data-act="new"]')!.click(); await flush(m.el);
    expect(m.$('[data-role="dirty"]')).not.toBeNull();
    m.$('[data-act="save"]')!.click(); await flush(m.el);
    expect(m.hass.callApi).toHaveBeenCalledWith('POST', 'config/scene/config/1800000000000', expect.objectContaining({ id: '1800000000000', entities: {} }));
    vi.restoreAllMocks();
  });
  it('delete asks for confirmation first', async () => {
    const m = await mount();
    await openScene(m);
    m.$('[data-act="delete"]')!.click(); await flush(m.el);
    expect(m.hass.callApi).not.toHaveBeenCalledWith('DELETE', expect.anything());
    m.$('[data-act="delete-confirm"]')!.click(); await flush(m.el);
    expect(m.hass.callApi).toHaveBeenCalledWith('DELETE', 'config/scene/config/1700000000001');
    expect(m.$('[data-role="editor"]')).toBeNull();
  });
});

describe('test / restore', () => {
  it('test applies the unsaved draft, shows banner; restore turns the snapshot on', async () => {
    const m = await mount();
    await openScene(m);
    await setInput(m.el, m.$('.entity-row[data-entity="cover.kitchen"] [data-ctl="position"]') as HTMLInputElement, '30');
    m.$('[data-act="test"]')!.click(); await flush(m.el);
    const calls = m.hass.callService.mock.calls;
    expect(calls[0]).toEqual(['scene', 'create', { scene_id: 'scene_sandbox_restore', snapshot_entities: ['light.living_room', 'cover.kitchen'] }]);
    expect(calls[1][1]).toBe('apply');
    expect(calls[1][2].entities['cover.kitchen'].current_position).toBe(30);
    expect(m.$('[data-role="testing"]')).not.toBeNull();
    m.$('[data-act="restore"]')!.click(); await flush(m.el);
    expect(m.hass.callService.mock.calls[2]).toEqual(['scene', 'turn_on', { entity_id: 'scene.scene_sandbox_restore' }]);
    expect(m.$('[data-role="testing"]')).toBeNull();
  });
  it('keep dismisses the banner without a service call', async () => {
    const m = await mount();
    await openScene(m);
    m.$('[data-act="test"]')!.click(); await flush(m.el);
    m.hass.callService.mockClear();
    m.$('[data-act="keep"]')!.click(); await flush(m.el);
    expect(m.hass.callService).not.toHaveBeenCalled();
    expect(m.$('[data-role="testing"]')).toBeNull();
  });
  it('test failure: no banner, error toast', async () => {
    const m = await mount();
    await openScene(m);
    m.hass.callService.mockRejectedValueOnce(new Error('x'));
    m.$('[data-act="test"]')!.click(); await flush(m.el);
    expect(m.$('[data-role="testing"]')).toBeNull();
    expect(m.$('.toast.error')).not.toBeNull();
  });
  it('shows a discreet support link on the scene list', async () => {
    const m = await mount();
    const a = m.$('[data-act="support"]') as HTMLAnchorElement;
    expect(a.href).toContain('buymeacoffee.com/crazyhomelabs');
    expect(a.target).toBe('_blank');
  });
});
