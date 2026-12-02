# Bathroom tile visualizer in 3D

An interactive 3D model of a 5'-6" × 8'-6" bathroom for comparing tile options. Drag to orbit, right-drag or two fingers to pan, scroll or pinch to zoom.

- Floor: Walden stone-look 12×24, terrazzo-look 24×24, or white ceramic 4×12
- Tub walls: cobalt glass, deep teal ceramic or white subway, laid vertically or horizontally in running or stacked bond
- Backsplash: the tub tile, white subway, the floor tile, or a single solid ceramic piece matching the sink
- A 25" or 31" vanity
- A permalink for every combination, e.g. `#walden-cobalt-vrun-ceramic4-v31`

## Permalink format

`#floor-tubtile-layout-backsplash-vanity`

| Part | Values |
|---|---|
| floor | `walden`, `terrazzo`, `ceramic` |
| tubtile | `cobalt`, `marine`, `white` |
| layout | `vrun`, `vstack`, `hrun`, `hstack` |
| backsplash | `tub2`, `tub3`, `subway2`, `subway3`, `floor`, `ceramic4`, `ceramic6` |
| vanity | `v25`, `v31` |
- Camera presets and a live readout of toilet clearances

Built with [react-three-fiber](https://github.com/pmndrs/react-three-fiber), [drei](https://github.com/pmndrs/drei) and [three.js](https://threejs.org). Tile patterns are drawn in code at true size; the floor uses a photo of the tile face.

## Build

```sh
npm install
npm run build   # writes index.html, a single self-contained page
```

`index.html` is what GitHub Pages serves.
