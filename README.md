# LightBox

Wave simulation system.

Vue 3 + Vite + TypeScript editor shell with a WebGPU time-domain wave engine
(`src/engine/`). WebGPU support is required; there is no WebGL2 fallback.

The viewport includes an SVG editor: select shapes/sources, drag bodies and
Bezier/vertex handles, add point/plane sources, barriers, slits, lenses,
circles, triangles, polygons and tubes, pan/zoom, measure, and erase. Tube
curves accept new points from midpoint `+` controls or double-click, and
Bezier handles bend symmetrically. Tube caps can be switched between rounded
and flat in Properties. Shared materials are editable per selection.
Wheel zooms; middle-mouse or Space+drag pans. Simulation/view settings and
resolution live in the in-canvas settings popover.

```bash
npm install
npm run dev
npm run build
```
