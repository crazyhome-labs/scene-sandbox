# Scene Sandbox

A **blind scene editor** for Home Assistant: edit scenes without your devices reacting.

[![Buy me a coffee](https://img.shields.io/badge/Buy%20me%20a%20coffee-%E2%98%95-FFDD00?style=flat&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/crazyhomelabs)

![Demo](docs/demo.gif)


## The problem

The built-in scene editor applies states to your real devices as soon as you add one or change a value ("Live Edit"). Editing a "Good night" scene can switch off the whole house. This has been a [feature request since 2019](https://community.home-assistant.io/t/151053). Since 2024.12 you can open, rename and edit YAML without applying, but adding entities or changing their states still applies them.

## What Scene Sandbox does

Adds an admin-only **Scene Sandbox** panel to the sidebar. While you edit, **nothing is sent to any device**: you only change the stored scene configuration.

- Lists every `scene.*`; scenes created in the UI are editable, others (YAML without an `id`, integration scenes) are greyed out as read-only.
- Create, rename, set icon, delete (with confirmation).
- Domain-aware controls: light (on/off, brightness, Kelvin, colour), switch, input_boolean, fan, lock, media_player, cover, climate; any other domain gets a state field and a raw attributes editor (YAML or JSON).
- Add entities from a searchable multi-select (filter by domain and area).
- **Copy current state** per entity, or for all entities. This reads `hass.states`; it never touches a device.
- Unsaved-changes indicator, toasts on save errors.
- **Test** applies the scene (including unsaved edits) on demand after taking a snapshot. A banner offers **Restore** (puts everything back) or **Keep**.
- English and French, follows your Home Assistant theme (light/dark), works at phone width.

The only service calls the panel ever makes are in Test and Restore (`scene.create`, `scene.apply`, `scene.turn_on`).

## Install (HACS custom repository)

1. HACS > three-dot menu > **Custom repositories**.
2. Add `https://github.com/crazyhome-labs/scene-sandbox`, category **Integration**.
3. Download **Scene Sandbox**, restart Home Assistant.
4. Settings > Devices & services > **Add integration** > Scene Sandbox.

## Usage

Open **Scene Sandbox** in the sidebar, pick a scene (or **New scene**), add entities, adjust values, **Save**. Use **Test** when you want to see it on real devices, then **Restore** or **Keep**.

## FAQ

**Does it replace the built-in editor?** No, it sits next to it. Scenes are saved in the same place (`scenes.yaml`, via the standard config API), so both editors see them.

**Why is my scene greyed out?** It was not created in the UI (no `id`), so Home Assistant cannot edit it through the config API.

**What does Restore restore?** The state of the scene's entities at the moment you pressed Test (stored in a temporary scene `scene.scene_sandbox_restore`).

**Does it work offline / use a CDN?** No external requests; the panel is a single bundled file.

## Support

Scene Sandbox is free and MIT licensed. If it saved your evening (or your lights), you can [buy me a coffee](https://buymeacoffee.com/crazyhomelabs) ☕

## En français (court)

Scene Sandbox est un éditeur de scènes « à l'aveugle » : pendant l'édition, rien n'est envoyé à vos appareils. Le bouton **Tester** applique la scène à la demande (après un instantané), **Restaurer** remet tout comme avant. Installation : HACS > Dépôts personnalisés > catégorie Intégration, puis ajouter l'intégration Scene Sandbox.

## Development

```
cd frontend && npm install
npm test         # Vitest + jsdom
npm run build    # bundles into custom_components/scene_sandbox/www/
pip install pytest-homeassistant-custom-component home-assistant-frontend
pytest           # from the repo root
```

`dev/harness.html` mounts the built panel with a fake `hass` (serve the repo root with any static server); `dev/screenshot.mjs` takes screenshots with Playwright.

## License

MIT
