# Bathroom tile visualizer in 3D

An interactive 3D model of a 5'-6" × 8'-6" bathroom for comparing tile options. Drag to orbit, right-drag or two fingers to pan, scroll or pinch to zoom.

- Floor: Walden stone-look 12×24, terrazzo-look 24×24 (beige), Sacra Calacatta terrazzo 24×24, white ceramic 4×12, or white matte 12×24
- Tub walls: cobalt or thyme green glass, deep teal ceramic, or white subway in 3×12 or 4×12, laid vertically or horizontally in running or stacked bond
- Backsplash: the tub tile, white subway, the floor tile, or a single solid ceramic piece matching the sink
- A 25" or 31" vanity in brown oak or oak effect
- An optional white glossy ceramic cove base along the walls
- Links to the products for the current selection, under Notes and products
- A permalink for every combination, e.g. `#walden-cobalt-vrun-ceramic4-v31`

## Permalink format

`#[bath-]floor-tubtile-layout-backsplash-vanity[-nobase][-paint]`

| Part | Values |
|---|---|
| floor | `walden`, `terrazzo`, `sacra`, `ceramic`, `ceramic12` |
| tubtile | `cobalt`, `thyme`, `marine`, `white`, `white4` |
| layout | `vrun`, `vthird`, `vstack`, `hrun`, `hthird`, `hstack` (`run` = 1/2 offset, `third` = 1/3 offset) |
| backsplash | `tub2`, `tub3`, `subway2`, `subway3`, `floor`, `ceramic4`, `ceramic6` |
| vanity | `v25`, `v31` (brown oak), `v25oak`, `v31oak` (oak effect) |
| nobase | optional; add to hide the cove base (shown by default) |
| bath | optional prefix: `u1-` (Unit 1) or `bsmt-` (basement); no prefix is the Unit 2 owner bath |
| paint | optional; `alabaster` or `plaster` (Setting Plaster). White Dove is the default |
- Camera presets and a live readout of toilet clearances

Built with [react-three-fiber](https://github.com/pmndrs/react-three-fiber), [drei](https://github.com/pmndrs/drei) and [three.js](https://threejs.org). Tile patterns are drawn in code at true size; the stone and terrazzo floors use photos of the tile faces.

## Build

```sh
npm install
npm run build   # writes index.html, a single self-contained page
```

`index.html` is what GitHub Pages serves.
