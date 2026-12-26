import { LitElement, html, css, nothing, type TemplateResult } from 'lit';
import type { Entries, Entry, Hass, SceneConfig, SceneListItem } from './types';
import { t, pickLang, type Key, type Lang } from './core/i18n';
import {
  controlKind, domainOf, entryFromState, entriesFromStates, filterEntities, areaOf, isDirty, validateScene, newSceneId,
  pctToBrightness, brightnessToPct, kelvinBounds, supportsColor, supportsKelvin, rgbToHex, hexToRgb, parseAttrs, stringifyAttrs,
  setEntryState, nameOf,
  SCENE_DOMAINS, isOffline,
} from './core/entry';
import { listScenes, loadScene, saveScene, deleteScene, testScene, restoreScene } from './core/api';

const ICON = {
  back: 'M20,11V13H8L13.5,18.5L12.08,19.92L4.16,12L12.08,4.08L13.5,5.5L8,11H20Z',
  plus: 'M19,13H13V19H11V13H5V11H11V5H13V11H19V13Z',
  close: 'M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z',
  copy: 'M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z',
  play: 'M8,5.14V19.14L19,12.14L8,5.14Z',
  save: 'M15,9H5V5H15M12,19A3,3 0 0,1 9,16A3,3 0 0,1 12,13A3,3 0 0,1 15,16A3,3 0 0,1 12,19M17,3H5C3.89,3 3,3.9 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V7L17,3Z',
  trash: 'M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z',
  palette: 'M17.5,12A1.5,1.5 0 0,1 16,10.5A1.5,1.5 0 0,1 17.5,9A1.5,1.5 0 0,1 19,10.5A1.5,1.5 0 0,1 17.5,12M14.5,8A1.5,1.5 0 0,1 13,6.5A1.5,1.5 0 0,1 14.5,5A1.5,1.5 0 0,1 16,6.5A1.5,1.5 0 0,1 14.5,8M9.5,8A1.5,1.5 0 0,1 8,6.5A1.5,1.5 0 0,1 9.5,5A1.5,1.5 0 0,1 11,6.5A1.5,1.5 0 0,1 9.5,8M6.5,12A1.5,1.5 0 0,1 5,10.5A1.5,1.5 0 0,1 6.5,9A1.5,1.5 0 0,1 8,10.5A1.5,1.5 0 0,1 6.5,12M12,3A9,9 0 0,0 3,12A9,9 0 0,0 12,21A1.5,1.5 0 0,0 13.5,19.5C13.5,19.11 13.35,18.76 13.11,18.5C12.88,18.23 12.73,17.88 12.73,17.5A1.5,1.5 0 0,1 14.23,16H16A5,5 0 0,0 21,11C21,6.58 16.97,3 12,3Z',
};
const icon = (d: string) => html`<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${d}" fill="currentColor"></path></svg>`;

type Toast = { text: string; error: boolean };
const MAX_PICKER = 200;

class SceneSandboxPanel extends LitElement {
  static properties = {
    hass: { attribute: false },
    narrow: { type: Boolean },
    panel: { attribute: false },
    _saved: { state: true },
    _draft: { state: true },
    _isNew: { state: true },
    _toast: { state: true },
    _testing: { state: true },
    _busy: { state: true },
    _confirm: { state: true },
    _picker: { state: true },
    _attrErrors: { state: true },
  };

  hass!: Hass;
  narrow = false;
  panel: unknown;
  private _saved: SceneConfig | null = null;
  private _draft: SceneConfig | null = null;
  private _isNew = false;
  private _toast: Toast | null = null;
  private _testing = false;
  private _busy = false;
  private _confirm: 'delete' | 'leave' | null = null;
  private _picker: { open: boolean; query: string; domain: string; area: string; selected: string[] } | null = null;
  private _attrErrors: Record<string, boolean> = {};
  private _toastTimer?: ReturnType<typeof setTimeout>;

  private get uiLang(): Lang { return pickLang(this.hass?.locale?.language ?? this.hass?.language); }
  private tr = (k: Key, v?: Record<string, string | number>) => t(this.uiLang, k, v);

  private get dirty(): boolean {
    if (!this._draft) return false;
    return this._isNew || isDirty(this._saved!, this._draft);
  }

  private toast(text: string, error = false) {
    this._toast = { text, error };
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => (this._toast = null), 4500);
  }
  private errText(k: Key, e: unknown) {
    const m = e instanceof Error ? e.message : (e as any)?.body?.message ?? '';
    return m ? `${this.tr(k)}: ${m}` : this.tr(k);
  }

  // ---- list / navigation -------------------------------------------------
  private async open(item: SceneListItem) {
    if (!item.id) return;
    try {
      const c = await loadScene(this.hass, item.id);
      const cfg: SceneConfig = { id: item.id, name: c.name ?? item.name, icon: c.icon, entities: c.entities ?? {} };
      this._saved = structuredClone(cfg);
      this._draft = structuredClone(cfg);
      this._isNew = false;
      this._attrErrors = {};
    } catch (e) {
      this.toast(this.errText('toast_load_error', e), true);
    }
  }

  private create() {
    const cfg: SceneConfig = { id: newSceneId(), name: this.tr('new_scene_name'), entities: {} };
    this._saved = structuredClone(cfg);
    this._draft = cfg;
    this._isNew = true;
    this._attrErrors = {};
  }

  private close() { this._saved = this._draft = null; this._isNew = false; this._confirm = null; this._picker = null; }
  private back() { if (this.dirty && this._confirm !== 'leave') this._confirm = 'leave'; else this.close(); }

  // ---- draft mutations (config only, never a service call) ---------------
  private patch(fn: (d: SceneConfig) => void) {
    const d = structuredClone(this._draft!);
    fn(d);
    this._draft = d;
  }
  private setEntry(id: string, e: Entry) { this.patch((d) => { d.entities[id] = e; }); }
  private upd(id: string, changes: Entry, drop: string[] = []) {
    const cur = { ...this._draft!.entities[id], ...changes };
    for (const k of drop) delete cur[k];
    this.setEntry(id, cur);
  }
  private copyState(id: string) {
    const st = this.hass.states[id];
    if (!st) return this.toast(this.tr('unknown_entity'), true);
    this.setEntry(id, entryFromState(st));
    this.toast(this.tr('toast_copied'));
  }
  private copyAll() {
    const ids = Object.keys(this._draft!.entities);
    this.patch((d) => { Object.assign(d.entities, entriesFromStates(this.hass.states, ids)); });
    this.toast(this.tr('toast_copied'));
  }
  private removeEntry(id: string) { this.patch((d) => { delete d.entities[id]; }); }

  // ---- persistence --------------------------------------------------------
  private async save() {
    const errs = validateScene(this._draft!);
    if (errs.length) return this.toast(this.tr(errs[0] as Key), true);
    if (Object.values(this._attrErrors).some(Boolean)) return this.toast(this.tr('invalid_attrs'), true);
    this._busy = true;
    try {
      await saveScene(this.hass, this._draft!);
      this._saved = structuredClone(this._draft!);
      this._isNew = false;
      this.toast(this.tr('toast_saved'));
    } catch (e) {
      this.toast(this.errText('toast_save_error', e), true);
    } finally { this._busy = false; }
  }

  private async del() {
    this._busy = true;
    try {
      await deleteScene(this.hass, this._draft!.id);
      this.close();
      this.toast(this.tr('toast_deleted'));
    } catch (e) {
      this._confirm = null;
      this.toast(this.errText('toast_delete_error', e), true);
    } finally { this._busy = false; }
  }

  private async test() {
    const errs = validateScene({ ...this._draft!, name: 'x' });
    if (errs.length) return this.toast(this.tr(errs[0] as Key), true);
    this._busy = true;
    try {
      await testScene(this.hass, this._draft!.entities);
      this._testing = true;
    } catch (e) {
      this.toast(this.errText('toast_test_error', e), true);
    } finally { this._busy = false; }
  }

  private async restore() {
    this._busy = true;
    try {
      await restoreScene(this.hass);
      this._testing = false;
      this.toast(this.tr('toast_restored'));
    } catch (e) {
      this.toast(this.errText('toast_restore_error', e), true);
    } finally { this._busy = false; }
  }

  // ---- rendering ----------------------------------------------------------
  protected render() {
    if (!this.hass) return nothing;
    return html`
      <div class="top">
        ${this.narrow && customElements.get('ha-menu-button') ? html`<ha-menu-button .hass=${this.hass} .narrow=${this.narrow}></ha-menu-button>` : nothing}
        ${this._draft ? html`<button class="icon-btn" data-act="back" aria-label=${this.tr('back')} title=${this.tr('back')} @click=${() => this.back()}>${icon(ICON.back)}</button>` : html`<span class="logo">${icon(ICON.palette)}</span>`}
        <h1>${this._draft ? this._draft.name || this.tr('new_scene_name') : this.tr('title')}</h1>
        ${this._draft && this.dirty ? html`<span class="dirty" data-role="dirty">${this.tr('unsaved')}</span>` : nothing}
      </div>
      ${this._testing ? html`
        <div class="banner" data-role="testing" role="alert">
          <span>${this.tr('testing_banner')}</span>
          <span class="actions">
            <button class="btn primary" data-act="restore" ?disabled=${this._busy} @click=${() => this.restore()}>${this.tr('restore')}</button>
            <button class="btn" data-act="keep" @click=${() => (this._testing = false)}>${this.tr('keep')}</button>
          </span>
        </div>` : nothing}
      <main>${this._draft ? this.renderEditor() : this.renderList()}</main>
      ${this._toast ? html`<div class="toast ${this._toast.error ? 'error' : ''}" role="status">${this._toast.text}</div>` : nothing}
    `;
  }

  private renderList() {
    const scenes = listScenes(this.hass);
    const byArea = new Map<string, SceneListItem[]>();
    const unassigned: SceneListItem[] = [];
    for (const scene of scenes) {
      const id = areaOf(this.hass, scene.entity_id);
      if (!id || !this.hass.areas?.[id]) {
        unassigned.push(scene);
        continue;
      }
      if (!byArea.has(id)) byArea.set(id, []);
      byArea.get(id)!.push(scene);
    }
    const groups = Array.from(byArea, ([id, items]) => ({ name: this.hass.areas![id].name, items }))
      .sort((a, b) => a.name.localeCompare(b.name, this.uiLang));
    return html`
      <p class="muted">${this.tr('subtitle')}</p>
      <div class="bar">
        <h2>${this.tr('scenes')}</h2>
        <button class="btn primary" data-act="new" @click=${() => this.create()}>${icon(ICON.plus)}<span>${this.tr('new_scene')}</span></button>
      </div>
      ${scenes.length === 0 ? html`<p class="muted">${this.tr('no_scenes')}</p>` : nothing}
      ${groups.map(({ name, items }) => html`
        <h3>${name}</h3>
        ${this.renderSceneRows(items)}`)}
      ${unassigned.length ? html`
        ${groups.length ? html`<h3>${this.tr('no_area')}</h3>` : nothing}
        ${this.renderSceneRows(unassigned)}` : nothing}
      <p class="support muted">${this.tr('support_text')} <a data-act="support" href="https://buymeacoffee.com/crazyhomelabs" target="_blank" rel="noopener">☕ ${this.tr('support_link')}</a></p>`;
  }

  private renderSceneRows(scenes: SceneListItem[]) {
    return html`
      <ul class="scenes">
        ${scenes.map((s) => html`
          <li class="scene-row ${s.id ? '' : 'readonly'}" data-entity=${s.entity_id}
              tabindex=${s.id ? 0 : -1} role="button" aria-disabled=${s.id ? 'false' : 'true'}
              @click=${() => this.open(s)} @keydown=${(e: KeyboardEvent) => e.key === 'Enter' && this.open(s)}>
            <span class="scene-ico">${this.sceneIcon(s.icon)}</span>
            <span class="grow"><b>${s.name}</b>${s.id ? nothing : html`<small>${this.tr('readonly')}</small>`}</span>
          </li>`)}
      </ul>`;
  }

  private sceneIcon(name?: string) {
    return name && customElements.get('ha-icon') ? html`<ha-icon .icon=${name}></ha-icon>` : icon(ICON.palette);
  }

  private renderEditor() {
    const d = this._draft!;
    const ids = Object.keys(d.entities);
    return html`
      <div data-role="editor">
        <div class="card fields">
          <label>${this.tr('name')}
            <input data-field="name" .value=${d.name} @input=${(e: Event) => this.patch((x) => { x.name = (e.target as HTMLInputElement).value; })}>
          </label>
          <label>${this.tr('icon')}
            <input data-field="icon" placeholder="mdi:palette" .value=${d.icon ?? ''} @input=${(e: Event) => this.patch((x) => { x.icon = (e.target as HTMLInputElement).value || undefined; })}>
          </label>
        </div>
        <div class="toolbar">
          <button class="btn primary" data-act="save" ?disabled=${this._busy || !this.dirty} @click=${() => this.save()}>${icon(ICON.save)}<span>${this.tr('save')}</span></button>
          <button class="btn" data-act="test" title=${this.tr('test_hint')} ?disabled=${this._busy || ids.length === 0} @click=${() => this.test()}>${icon(ICON.play)}<span>${this.tr('test')}</span></button>
          <button class="btn" data-act="add" @click=${() => (this._picker = { open: true, query: '', domain: '', area: '', selected: [] })}>${icon(ICON.plus)}<span>${this.tr('add_entities')}</span></button>
          <button class="btn" data-act="copy-all" ?disabled=${ids.length === 0} @click=${() => this.copyAll()}>${icon(ICON.copy)}<span>${this.tr('copy_all')}</span></button>
          ${this._isNew ? nothing : html`<button class="btn danger" data-act="delete" @click=${() => (this._confirm = 'delete')}>${icon(ICON.trash)}<span>${this.tr('delete')}</span></button>`}
        </div>
        ${this._confirm === 'delete' ? html`<div class="confirm" role="alertdialog">
          <span>${this.tr('delete_confirm', { name: d.name })}</span>
          <span class="actions"><button class="btn danger" data-act="delete-confirm" @click=${() => this.del()}>${this.tr('confirm')}</button>
          <button class="btn" data-act="cancel" @click=${() => (this._confirm = null)}>${this.tr('cancel')}</button></span></div>` : nothing}
        ${this._confirm === 'leave' ? html`<div class="confirm" role="alertdialog">
          <span>${this.tr('leave_confirm')}</span>
          <span class="actions"><button class="btn danger" data-act="leave-confirm" @click=${() => this.close()}>${this.tr('confirm')}</button>
          <button class="btn" data-act="cancel" @click=${() => (this._confirm = null)}>${this.tr('cancel')}</button></span></div>` : nothing}
        ${this._picker?.open ? this.renderPicker() : nothing}
        <p class="muted count">${this.tr('n_entities', { n: ids.length })}</p>
        ${ids.length === 0 ? html`<p class="muted">${this.tr('no_entities')}</p>` : nothing}
        ${ids.map((id) => this.renderRow(id, d.entities[id]))}
      </div>`;
  }

  private renderPicker() {
    const p = this._picker!;
    const inScene = new Set(Object.keys(this._draft!.entities));
    const all = filterEntities(this.hass, { query: p.query, domain: p.domain, area: p.area }).filter((s) => !inScene.has(s.entity_id));
    const domains = [...new Set(Object.keys(this.hass.states).map(domainOf))].filter((x) => SCENE_DOMAINS.has(x)).sort();
    const areas = Object.entries(this.hass.areas ?? {}).sort((a, b) => a[1].name.localeCompare(b[1].name));
    const set = (c: Partial<typeof p>) => (this._picker = { ...p, ...c });
    return html`
      <div class="card picker">
        <div class="filters">
          <input data-field="search" type="search" autofocus placeholder=${this.tr('search')} .value=${p.query} @input=${(e: Event) => set({ query: (e.target as HTMLInputElement).value })}>
          <select data-field="domain" @change=${(e: Event) => set({ domain: (e.target as HTMLSelectElement).value })}>
            <option value="" ?selected=${!p.domain}>${this.tr('all_domains')}</option>
            ${domains.map((x) => html`<option value=${x} ?selected=${p.domain === x}>${x}</option>`)}
          </select>
          ${areas.length ? html`<select data-field="area" @change=${(e: Event) => set({ area: (e.target as HTMLSelectElement).value })}>
            <option value="" ?selected=${!p.area}>${this.tr('all_areas')}</option>
            ${areas.map(([id, a]) => html`<option value=${id} ?selected=${p.area === id}>${a.name}</option>`)}
          </select>` : nothing}
        </div>
        <ul class="pick-list">
          ${all.slice(0, MAX_PICKER).map((s) => html`
            <li><label>
              <input type="checkbox" data-pick=${s.entity_id} .checked=${p.selected.includes(s.entity_id)}
                @change=${(e: Event) => set({ selected: (e.target as HTMLInputElement).checked ? [...p.selected, s.entity_id] : p.selected.filter((x) => x !== s.entity_id) })}>
              <span class="grow"><b>${nameOf(s)}</b><small>${s.entity_id}</small></span>
            </label></li>`)}
        </ul>
        <div class="actions">
          <button class="btn primary" data-act="add-selected" ?disabled=${p.selected.length === 0} @click=${() => this.addSelected()}>${this.tr('add_selected', { n: p.selected.length })}</button>
          <button class="btn" data-act="picker-close" @click=${() => (this._picker = null)}>${this.tr('cancel')}</button>
        </div>
      </div>`;
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('_picker') && this._picker?.open && !(changed.get('_picker') as { open?: boolean } | null)?.open) {
      (this.renderRoot.querySelector('input[data-field="search"]') as HTMLInputElement | null)?.focus();
    }
  }

  private addSelected() {
    const sel = this._picker!.selected;
    this.patch((d) => { for (const id of sel) if (!d.entities[id]) d.entities[id] = entryFromState(this.hass.states[id]); });
    this._picker = null;
  }

  // ---- entity rows ---------------------------------------------------------
  private seg(id: string, options: [string, Key][], current: string, onPick: (v: string) => void) {
    return html`<span class="seg" role="group">${options.map(([v, k]) => html`
      <button type="button" data-ctl="state" data-value=${v} class=${current === v ? 'active' : ''} aria-pressed=${current === v} @click=${() => onPick(v)}>${this.tr(k)}</button>`)}</span>`;
  }

  private slider(label: Key, ctl: string, value: number, min: number, max: number, unit: string, onInput: (v: number) => void, step = 1) {
    return html`<label class="ctl">${this.tr(label)}
      <span class="range"><input type="range" data-ctl=${ctl} min=${min} max=${max} step=${step} .value=${String(value)} @input=${(e: Event) => onInput(Number((e.target as HTMLInputElement).value))}><output>${value}${unit}</output></span></label>`;
  }

  private renderRow(id: string, e: Entry): TemplateResult {
    const st = this.hass.states[id];
    return html`
      <div class="card entity-row" data-entity=${id}>
        <div class="row-head">
          <span class="grow"><b>${nameOf(st, id)}</b><small>${id}${st ? (isOffline(st) ? ` · ${this.tr('offline')}` : '') : ` · ${this.tr('unknown_entity')}`}</small></span>
          <button class="icon-btn" data-act="copy" aria-label=${this.tr('copy_state')} title=${this.tr('copy_state')} ?disabled=${!st} @click=${() => this.copyState(id)}>${icon(ICON.copy)}</button>
          <button class="icon-btn" data-act="remove" aria-label=${this.tr('remove')} title=${this.tr('remove')} @click=${() => this.removeEntry(id)}>${icon(ICON.close)}</button>
        </div>
        <div class="controls">${this.renderControls(id, e, st)}</div>
      </div>`;
  }

  private renderControls(id: string, e: Entry, st: Hass['states'][string] | undefined): TemplateResult {
    const setState = (v: string) => this.setEntry(id, setEntryState(id, e, v));
    switch (controlKind(id)) {
      case 'light': {
        const [kmin, kmax] = kelvinBounds(st);
        return html`${this.seg(id, [['on', 'on'], ['off', 'off']], e.state, setState)}
          ${e.state === 'on' ? html`
            ${this.slider('brightness', 'brightness', brightnessToPct(e.brightness), 1, 100, '%', (v) => this.upd(id, { brightness: pctToBrightness(v) }))}
            ${supportsKelvin(st) ? this.slider('color_temp', 'kelvin', Math.min(kmax, Math.max(kmin, e.color_temp_kelvin ?? 3000)), kmin, kmax, ' K', (v) => this.upd(id, { color_temp_kelvin: v }, ['rgb_color']), 50) : nothing}
            ${supportsColor(st) ? html`<label class="ctl">${this.tr('color')}
              <input type="color" data-ctl="color" .value=${rgbToHex(e.rgb_color ?? [255, 255, 255])} @input=${(ev: Event) => this.upd(id, { rgb_color: hexToRgb((ev.target as HTMLInputElement).value) }, ['color_temp_kelvin'])}></label>` : nothing}` : nothing}`;
      }
      case 'toggle': return this.seg(id, [['on', 'on'], ['off', 'off']], e.state, setState);
      case 'lock': return this.seg(id, [['locked', 'locked'], ['unlocked', 'unlocked']], e.state, setState);
      case 'fan': return html`${this.seg(id, [['on', 'on'], ['off', 'off']], e.state, setState)}
        ${e.state === 'on' ? this.slider('percentage', 'percentage', e.percentage ?? 100, 1, 100, '%', (v) => this.upd(id, { percentage: v })) : nothing}`;
      case 'media_player': return html`${this.seg(id, [['on', 'on'], ['off', 'off']], e.state, setState)}
        ${e.state !== 'off' ? this.slider('volume', 'volume', Math.round((e.volume_level ?? 0.5) * 100), 0, 100, '%', (v) => this.upd(id, { volume_level: v / 100 })) : nothing}`;
      case 'cover': return html`${this.seg(id, [['open', 'open'], ['closed', 'closed']], e.state, setState)}
        ${this.slider('position', 'position', e.current_position ?? (e.state === 'closed' ? 0 : 100), 0, 100, '%', (v) => this.upd(id, { current_position: v, state: v > 0 ? 'open' : 'closed' }))}`;
      case 'climate': {
        const modes: string[] = st?.attributes?.hvac_modes ?? [e.state];
        const min = st?.attributes?.min_temp ?? 7, max = st?.attributes?.max_temp ?? 35;
        return html`<label class="ctl">${this.tr('hvac_mode')}
            <select data-ctl="hvac_mode" @change=${(ev: Event) => this.upd(id, { state: (ev.target as HTMLSelectElement).value })}>
              ${modes.map((m) => html`<option value=${m} ?selected=${m === e.state}>${m}</option>`)}</select></label>
          <label class="ctl">${this.tr('temperature')}
            <input type="number" data-ctl="temperature" min=${min} max=${max} step=${st?.attributes?.target_temp_step ?? 0.5} .value=${String(e.temperature ?? '')} @change=${(ev: Event) => {
              const v = parseFloat((ev.target as HTMLInputElement).value);
              if (!Number.isNaN(v)) this.upd(id, { temperature: Math.min(max, Math.max(min, v)) });
            }}></label>`;
      }
      default: {
        const { state, ...attrs } = e;
        return html`<label class="ctl">${this.tr('state')}
            <input data-ctl="raw-state" .value=${state ?? ''} @input=${(ev: Event) => this.upd(id, { state: (ev.target as HTMLInputElement).value })}></label>
          <label class="ctl">${this.tr('attributes')}
            <textarea data-ctl="attrs" rows="3" class=${this._attrErrors[id] ? 'invalid' : ''} .value=${stringifyAttrs(attrs)} @input=${(ev: Event) => {
              const r = parseAttrs((ev.target as HTMLTextAreaElement).value);
              this._attrErrors = { ...this._attrErrors, [id]: !r.ok };
              if (r.ok) this.setEntry(id, { state: this._draft!.entities[id].state, ...r.value });
            }}></textarea>
            ${this._attrErrors[id] ? html`<small class="err">${this.tr('invalid_attrs')}</small>` : nothing}</label>`;
      }
    }
  }

  static styles = css`
    :host { display: block; min-height: 100%; background: var(--primary-background-color); color: var(--primary-text-color); font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif); box-sizing: border-box; }
    * { box-sizing: border-box; }
    .top { display: flex; align-items: center; gap: 8px; height: 56px; padding: 0 12px; background: var(--app-header-background-color, var(--primary-color)); color: var(--app-header-text-color, #fff); position: sticky; top: 0; z-index: 2; }
    .top h1 { font-size: 20px; font-weight: 500; margin: 0; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .logo { display: inline-flex; padding: 0 4px; }
    .dirty { font-size: 12px; background: var(--warning-color, #f5a623); color: #000; border-radius: 12px; padding: 3px 10px; white-space: nowrap; }
    main { max-width: 860px; margin: 0 auto; padding: 16px; }
    h2 { font-size: 18px; margin: 0; font-weight: 500; }
    .support { margin-top: 24px; font-size: 13px; text-align: center; }
    .support a { color: var(--primary-color); text-decoration: none; font-weight: 500; }
    .muted { color: var(--secondary-text-color); }
    .bar { display: flex; justify-content: space-between; align-items: center; margin: 16px 0 8px; gap: 8px; }
    .banner { position: sticky; top: 56px; z-index: 2; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; padding: 10px 16px; background: var(--warning-color, #f5a623); color: #000; }
    .actions { display: inline-flex; gap: 8px; flex-wrap: wrap; }
    ul { list-style: none; margin: 0; padding: 0; }
    .scene-row { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 8px; background: var(--card-background-color, #fff); border-radius: var(--ha-card-border-radius, 12px); border: 1px solid var(--divider-color); cursor: pointer; }
    .scene-row:hover, .scene-row:focus-visible { border-color: var(--primary-color); outline: none; }
    .scene-row.readonly { opacity: .5; cursor: not-allowed; }
    .scene-row.readonly:hover { border-color: var(--divider-color); }
    .scene-ico { color: var(--primary-color); display: inline-flex; }
    .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    small { color: var(--secondary-text-color); font-size: 12px; overflow-wrap: anywhere; }
    .card { background: var(--card-background-color, #fff); border-radius: var(--ha-card-border-radius, 12px); border: 1px solid var(--divider-color); padding: 12px 14px; margin-bottom: 10px; }
    .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--secondary-text-color); }
    input:not([type=range]):not([type=checkbox]):not([type=color]), select, textarea { font: inherit; font-size: 14px; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--divider-color); background: var(--primary-background-color); color: var(--primary-text-color); width: 100%; }
    textarea { font-family: monospace; resize: vertical; }
    textarea.invalid { border-color: var(--error-color, #d33); }
    .err { color: var(--error-color, #d33); }
    input[type=color] { width: 56px; height: 36px; padding: 0; border: 1px solid var(--divider-color); border-radius: 8px; background: none; }
    .toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 8px; }
    .btn { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-size: 14px; padding: 8px 14px; border-radius: 18px; border: 1px solid var(--divider-color); background: var(--card-background-color, #fff); color: var(--primary-text-color); cursor: pointer; }
    .btn.primary { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
    .btn.danger { color: var(--error-color, #d33); border-color: var(--error-color, #d33); }
    .btn[disabled], .icon-btn[disabled] { opacity: .45; cursor: default; }
    .banner .btn { color: #000; background: #fff; border-color: #fff; }
    .banner .btn.primary { background: #000; color: #fff; border-color: #000; }
    .top .icon-btn { color: inherit; }
    .icon-btn { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: none; background: none; color: var(--secondary-text-color); border-radius: 50%; cursor: pointer; padding: 0; }
    .icon-btn:hover { background: color-mix(in srgb, var(--primary-text-color) 10%, transparent); }
    .confirm { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; padding: 10px 14px; margin-bottom: 10px; border-radius: 12px; border: 1px solid var(--error-color, #d33); }
    .count { margin: 8px 0; font-size: 13px; }
    .row-head { display: flex; align-items: center; gap: 4px; }
    .controls { display: flex; flex-wrap: wrap; gap: 12px 20px; align-items: flex-end; margin-top: 8px; }
    .ctl { min-width: 160px; flex: 1 1 200px; }
    .range { display: flex; align-items: center; gap: 10px; }
    .range input { flex: 1; accent-color: var(--primary-color); min-width: 0; }
    output { min-width: 56px; text-align: right; color: var(--primary-text-color); font-size: 13px; }
    .seg { display: inline-flex; border: 1px solid var(--divider-color); border-radius: 18px; overflow: hidden; }
    .seg button { font: inherit; font-size: 13px; padding: 7px 14px; border: none; background: transparent; color: var(--primary-text-color); cursor: pointer; }
    .seg button.active { background: var(--primary-color); color: var(--text-primary-color, #fff); }
    .picker .filters { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 8px; }
    .picker .filters > * { flex: 1 1 140px; }
    .pick-list { max-height: 280px; overflow: auto; margin-bottom: 8px; }
    .pick-list label { flex-direction: row; align-items: center; gap: 10px; padding: 6px 2px; color: var(--primary-text-color); border-bottom: 1px solid var(--divider-color); }
    .toast { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); max-width: calc(100% - 32px); padding: 10px 18px; border-radius: 8px; background: var(--primary-text-color); color: var(--primary-background-color); font-size: 14px; box-shadow: 0 2px 8px rgba(0,0,0,.3); z-index: 5; }
    .toast.error { background: var(--error-color, #d33); color: #fff; }
    @media (max-width: 600px) { main { padding: 10px; } .fields { grid-template-columns: 1fr; } .btn span { display: inline; } .toolbar .btn { flex: 1 1 auto; justify-content: center; } }
  `;
}

if (!customElements.get('scene-sandbox-panel')) customElements.define('scene-sandbox-panel', SceneSandboxPanel);
export { SceneSandboxPanel };
