# AGENTS.md

## Project
- LightBox is a Vue 3.5 + Vite 8 + TypeScript SPA with a WebGPU wave-simulation engine and an SVG scene editor. The center viewport runs the engine; the editor supports selecting/dragging shapes and sources, adding sources/barriers/lenses/slits, and editing the shared material library. Sensors still show mock data.
- The only runtime dependency is `vue`. Icons are inline SVG in `src/components/AppIcon.vue`; do not add icon, i18n, or theme libraries without asking. WebGPU types come from the TypeScript DOM lib; runtime flag constants are local to `src/engine/gpu.ts`.
- Entry: `src/main.ts` → `src/App.vue`. Components live flat in `src/components/`; engine code lives in `src/engine/`; shared reactive editor state is `src/simulation.ts`.

## Commands
- `npm run dev` — Vite dev server (default `localhost:5173`).
- `npm run build` — `vue-tsc -b && vite build`. This is the only verification gate; there are no test or lint scripts.
- `npm run preview` — serve `dist/`.
- Only one Vite dev server can run per project. If startup fails with `vite:command-lock`, a server is already running; inspect with `lsof -nP -iTCP:5173 -sTCP:LISTEN` instead of starting another.
- `.npmrc` uses the custom registry `https://npm-mirror.gitverse.ru`.

## Layout and architecture
- `App.vue` owns the CSS Grid shell: toolbar 56px; Tools 240px / viewport / Properties 300px; Sensors 320px full width; page padding 16, gap 12; `min-width: 960px`.
- `Panel.vue` is the shared glass surface; `variant="viewport"` hosts `ViewportStage.vue`, which absolutely fills the panel body and centers a 16:9 field with a 10px inset. It owns the transparent WebGPU canvas, the interactive `SceneOverlay.vue` editor (selection, handles, sources, measurements), the in-canvas settings/zoom HUD, and the dev stats overlay. The viewport has no dot grid.
- Sensors: `SensorsPanel.vue` lays out sensor chart cards in a 3-column grid; `SensorChart.vue` is the card and `SensorRow.vue` the toggle row. Toggling a sensor shows/hides its chart; all off displays the empty state. `@media (max-width: 1024px)` switches charts to one column; because the app minimum is 960px, the list state is only reachable from 960–1024px.
- Sensors are live: point sensors and line/strip sensors are stored in `src/simulation.ts`, rendered/edited in `SceneOverlay.vue`, and listed in `SensorsPanel.vue`. The engine probe API (`setProbes` / `onProbes`) returns up to 8 point samples + 4×128 line samples at 10 Hz; charts plot point-sensor intensity history and line-sensor intensity profiles, and update whenever `sensors` changes.
- Toolbar Play/Pause and Reset control the engine; undo/redo, file, grid, settings, fullscreen remain visual-only. Language/theme toggles are functional.
- `ToolsPanel.vue` is wired to `activeTool` in `src/simulation.ts`: Select edits, Pan drags the view, Point/Plane/Slit/Barrier/Lens/Circle/Triangle/Polygon/Tube place new elements on click, Point/Line sensor place probes (line sensor: two clicks), Measure draws a distance readout, Erase removes clicked elements. `ToolId` lives in `src/simulation.ts`.
- `plans/` is gitignored. If `plans/plan.md` exists, treat it as a local design note, not a tracked source of truth.

## Simulation engine
- WebGPU only (`src/engine/`); no WebGL2 fallback. `device.ts` handles adapter/device/canvas and one device-lost recreation; `engine.ts` owns the rAF loop, pass ordering and adaptive stepping.
- Scene types (`Material`, `Shape`, `Source`, params) live in `engine/types.ts` and must stay free of WebGPU imports so Vue code can use them. `engine/index.ts` is the public barrel.
- Field is `r32float` with three rotating `u` buffers plus two `I` buffers. Materials are an `r8uint` ID map baked by a render pass (`bake.ts` / `geometry.ts`) plus a 256-entry LUT SSBO. Sources are a storage-buffer array (≤16). Noise is a 256² tiled `r8unorm` texture for scattering.
- Presets are 720p/1080p/1440p/4K heights (19.2:10.8 is the 20 µm × 11.25 µm domain). `dt` is fixed from 4K, so one reference period is ~207 steps on every preset.
- Presentation is a manual-bilinear fullscreen pass with premultiplied alpha; keep the output `color * alpha` premultiplied and sRGB-encode after premultiplication. Amplitude uses a blue→red diverging ramp (negative blue, positive red); intensity uses the same blue→red sequence. Debug views `materials` and `walls` are engine-only for bake checks.
- `ViewParams` includes `zoom` and `center` (µm). The engine maps the visible rect through `viewOrigin`/`viewSize`; the SVG editor uses `resolveViewRect()` from `engine/config.ts` so canvas and overlay stay pixel-aligned. Gestures: wheel zooms around the cursor, middle-mouse or Space+drag pans, Reset returns to 1×.
- The SVG editor is implemented in `SceneOverlay.vue`: clicking selects shape/source/sensor (click empty clears), body and vertex/Bezier-handle drags update the reactive scene, Delete removes the selection. Tubes show midpoint `+` controls and accept double-click to insert a node; dragging a Bezier handle mirrors the opposite handle symmetrically. Sensor markers show teal rings/crosshairs (point) or dashed strips with endpoint drag handles (line). The tube inspector has a rounded-caps switch (on = round, off = flat/butt); geometry baking and SVG outlines both honor `TubeShape.cap`. `ShapeInspector.vue`, `SourceInspector.vue` and `SensorInspector.vue` edit contextual properties; material changes are shared through `materials` and update all shapes with that `materialId`.

## Controls
- Reuse existing control components instead of native/inline markup:
  - `SliderControl.vue`: 8px rectangular track, orange fill via `--slider-progress`; thumb is hidden until hover, focus, or drag.
  - `SelectControl.vue`: custom listbox, teleported to `body` with fixed positioning to escape panel clipping; keyboard navigation and outside-click are handled. Do not replace it with a native `<select>` without preserving the styled menu.
  - `SwitchControl.vue`, `ControlRow.vue`, `SectionToggle.vue`, `ToolTile.vue`, `ToolbarButton.vue`.
- `ToolbarButton` tooltips must stay `display: none` when hidden; otherwise their layout width adds page scrollbars, especially with Russian text. Right-side toolbar buttons use `tooltip-align="end"`.
- `PropertiesPanel.vue` is contextual only: `ShapeInspector.vue` shows geometry + the shared material (n, absorption, scattering, wall, color, usage count), `SourceInspector.vue` shows type/position/σ/amplitude/phase/λ/direction, `SensorInspector.vue` shows position or strip endpoints, length and enabled state; no selection shows an empty state. Global simulation/view settings live in the in-canvas `SimulationMenu.vue`, opened from the sliders button in the viewport HUD.
- Use `ShapeInspector`/`SourceInspector` helpers (`shapeCenter`, `translateShape`, `materialUsageCount`) from `src/simulation.ts` when adding editor fields.
- Add icons by extending `IconName` and the path map in `AppIcon.vue`.

## Styling and themes
- Global tokens/base styles live in `src/assets/styles/main.css`; component styles are scoped. Use tokens instead of hardcoded colors.
- Dark is `:root`; light is `:root[data-theme='light']`. `src/theme.ts` persists `lightbox.theme`; the inline script in `index.html` applies it before mount to avoid a flash.
- Theme-sensitive surfaces use `--surface`, `--surface-2`, `--track`, `--grid-line`, `--divider`, `--contour`, `--tooltip-bg`, `--option-bg`, `--shadow-menu`; destructive actions use `--danger`, `--danger-strong`, `--danger-bg`, `--danger-border`. Accents are `--accent-primary`, `--accent-secondary`, and their `-rgb` variants. Background blobs/grain are tokenized too.
- Keep the background static and sparse; it is composed with `body::before`/`body::after`.

## i18n
- `src/i18n.ts` holds RU/EN. Use `useI18n().t(key, params?)`; all visible text and aria labels should be localized.
- Add every key to both `en` and `ru`: `ru` is typed as `Record<MessageKey, string>`.
- Locale comes from `lightbox.locale` or the browser language. `html lang` is set in `i18n.ts` and in the inline script in `index.html`; keep the storage keys in sync.
- Units (`nm`, `×`, `°`) are shared and not localized.

## Build constraints
- `tsconfig.app.json` enables `noUnusedLocals`, `noUnusedParameters`, and `erasableSyntaxOnly`: remove unused imports and avoid enums, namespaces, and parameter properties.
- TypeScript's DOM lib declares WebGPU interfaces but not the runtime flag objects; use `GPUBufferUsage` / `GPUTextureUsage` / `GPUShaderStage` / `GPUMapMode` from `src/engine/gpu.ts`. WGSL shaders are imported with `?raw`.
- `dist/` is generated; do not edit it. `HelloWorld.vue` and `src/assets/{hero.png,vite.svg,vue.svg}` are unused Vite-template leftovers.
