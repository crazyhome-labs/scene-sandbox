export interface HassEntity {
  entity_id: string;
  state: string;
  attributes: Record<string, any>;
}

export interface Hass {
  states: Record<string, HassEntity>;
  locale?: { language?: string };
  language?: string;
  user?: { is_admin?: boolean };
  callService(domain: string, service: string, data?: Record<string, unknown>): Promise<unknown>;
  callApi<T = any>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<T>;
  entities?: Record<string, { area_id?: string | null; device_id?: string | null }>;
  devices?: Record<string, { area_id?: string | null }>;
  areas?: Record<string, { name: string }>;
}

/** One entity's stored scene config: a state plus attributes. */
export type Entry = Record<string, any>;
export type Entries = Record<string, Entry>;

export interface SceneConfig {
  id: string;
  name: string;
  icon?: string;
  entities: Entries;
}

export interface SceneListItem {
  entity_id: string;
  name: string;
  icon?: string;
  /** scene config id, or null when the scene cannot be edited from the UI */
  id: string | null;
}
