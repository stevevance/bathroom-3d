# Bathroom tile visualizer in 3D

An interactive 3D model of a 5'-6" × 8'-6" bathroom for comparing tile options. Drag to orbit, right-drag or two fingers to pan, scroll or pinch to zoom.

- Four tile sets: all-in cobalt glass, cobalt tub with a white room, mid-century terrazzo, and a softer teal
- Toggles for running vs. stacked bond, horizontal vs. vertical tile, backsplash tile and height (2 or 3 tiles), and a 25" or 31" vanity
- Camera presets and a live readout of toilet clearances

Built with [react-three-fiber](https://github.com/pmndrs/react-three-fiber), [drei](https://github.com/pmndrs/drei) and [three.js](https://threejs.org). Tile patterns are drawn in code at true size; the floor uses a photo of the tile face.

## Build

```sh
npm install
npm run build   # writes index.html, a single self-contained page
```

`index.html` is what GitHub Pages serves.
