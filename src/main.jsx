import React, { useMemo, useRef, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, RoundedBox } from '@react-three/drei';
import waldenUrl from './walden.jpg';
import terrazzoUrl from './terrazzo.jpg';
import sacra1Url from './sacra1.jpg';
import sacra2Url from './sacra2.jpg';
import grafito1Url from './grafito1.jpg';
import grafito2Url from './grafito2.jpg';
import grafito3Url from './grafito3.jpg';
import grafito4Url from './grafito4.jpg';
import noirUrl from './noir.jpg';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// ---------- room (inches). x: width (left wall x=0, right wall x=W). z: length (door wall z=0, tub wall z=L). y: up.
// Fixtures (vanity/sink, toilet, shower valve) are always drawn on the x=W wall. The basement bath is the mirror
// image of that arrangement, so its whole room is drawn mirrored (MIRROR) to match the floor plan.
const H = 96, TUBD = 32, TUBH = 18;
const VAN = { z0: 5, depth: 21.75, top: 34, h: 27.625 };
// Unit 1 and basement: measured off the floor plans (confirm on site). door = [x0, x1] on the z=0 wall.
const BATHS = {
// All three get the same IKEA vanity. vanZ0 = vanity's distance from the door wall.
// Vanities 6" off the perpendicular wall (SV to MC, 9/29/2026). Unit 1 toilet stays where drawn (~49", rear outlet),
// so unit 1 takes the 25" vanity (agreed with Pete 10/6).
  owner: { label: 'Unit 2 (owner)', short: 'Unit 2 owner bath', dims: `5'-6" × 8'-6"`, W: 66, L: 102, door: [0, 30], toilet: 53, mirror: false, sink: null, vanZ0: 5, vanW: 31, mir: [30, 36] },
  u1: { label: 'Unit 1', short: 'Unit 1 bath', dims: `about 5'-6" × 7'-9"`, W: 66, L: 93, door: [0, 30], toilet: 49, mirror: false, sink: null, vanZ0: 6, vanW: 25, mir: [30, 36] },
  bsmt: { label: 'Basement', short: 'Basement bath', dims: `about 5'-6" × 8'-6"`, W: 66, L: 102, door: [6, 36], toilet: 55, mirror: true, sink: null, vanZ0: 6, vanW: 31, outside: 'sierra', mir: [30, 36] },
};
let W = 66, L = 102, TOILET_Z = 53, DOOR = [0, 30], MIRROR = false, SINK = null, OUTSIDE = null;
let MIR_W = 30, MIR_H = 36; // mirror, inches
function applyBath(k) {
  const b = BATHS[k]; VAN.z0 = b.vanZ0; OUTSIDE = b.outside || null; W = b.W; L = b.L; TOILET_Z = b.toilet; DOOR = b.door; MIRROR = b.mirror; SINK = b.sink; [MIR_W, MIR_H] = b.mir;
}
const BS_H = 20; // full-height backsplash option (in)

// ---------- procedural tile textures (one repeat module per canvas)
const PX = 16; // px per inch on the texture
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function shade(hex, f) {
  // vary lightness in sRGB (perceptual) space, not linear, so dark tiles don't go black
  const c = new THREE.Color(hex); const hsl = {}; c.getHSL(hsl, THREE.SRGBColorSpace);
  c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + f)), THREE.SRGBColorSpace); return '#' + c.getHexString();
}
function makeTex(draw, wIn, hIn) {
  const cv = document.createElement('canvas');
  cv.width = Math.round(wIn * PX); cv.height = Math.round(hIn * PX);
  draw(cv.getContext('2d'), cv.width, cv.height);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.userData.module = [wIn, hIn];
  return t;
}
// tiles laid in rows; each row offset by `shift` inches. vertical=true swaps axes.
function rowTiles({ color, grout, tw, th, rows, shift, vary = 0.04, gloss = false, seed = 7, vertical = false, mottle = false, grain = false, reps = 1 }) {
  const len = tw * reps; // module length along the tile's long axis
  const modW = vertical ? th * rows : len, modH = vertical ? len : th * rows;
  return makeTex((g, w, h) => {
    const r = rng(seed);
    g.fillStyle = grout; g.fillRect(0, 0, w, h);
    const gl = Math.max(2, Math.round(PX * 0.1));
    for (let i = 0; i < rows; i++) {
      const off = (i * shift) % tw;
      // tiles that wrap past the module edge are drawn at both ends so the repeat is seamless
      for (let x = -tw; x < len + tw; x += tw) {
        const a = x + off, c = shade(color, (r() - 0.5) * vary * 2);
        let rx, ry, rw, rh;
        if (!vertical) { rx = a * PX; ry = i * th * PX; rw = tw * PX; rh = th * PX; }
        else { rx = i * th * PX; ry = a * PX; rw = th * PX; rh = tw * PX; }
        const draw = (ox) => {
          g.fillStyle = c; g.fillRect(rx + gl / 2 + ox, ry + gl / 2, rw - gl, rh - gl);
          if (gloss) {
            const m = Math.min(rw, rh);
            const gr = g.createLinearGradient(rx, ry, rx + m * 0.9, ry + m * 0.9);
            gr.addColorStop(0, 'rgba(255,255,255,0.20)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
            g.fillStyle = gr; g.fillRect(rx + gl / 2, ry + gl / 2, rw - gl, rh - gl);
          }
          if (grain) {
            // streaks along the plank's length
            for (let k = 0; k < 46; k++) {
              const t = r(), a = 0.03 + r() * 0.09, wd = Math.max(1, r() * r() * 5);
              g.fillStyle = r() < 0.6 ? `rgba(60,45,35,${a})` : `rgba(255,250,240,${a * 0.8})`;
              if (!vertical) g.fillRect(rx + gl / 2, ry + gl / 2 + t * (rh - gl), rw - gl, wd);
              else g.fillRect(rx + gl / 2 + t * (rw - gl), ry + gl / 2, wd, rh - gl);
            }
            for (let k = 0; k < 3; k++) { // a few knots
              const along = r(), across = r(), rad = 3 + r() * 6;
              const cx = !vertical ? rx + along * rw : rx + across * rw, cy = !vertical ? ry + across * rh : ry + along * rh;
              g.fillStyle = 'rgba(70,52,40,0.10)'; g.beginPath(); g.ellipse(cx, cy, !vertical ? rad * 2.2 : rad, !vertical ? rad : rad * 2.2, 0, 0, Math.PI * 2); g.fill();
            }
          }
          if (mottle) {
            for (let k = 0; k < 6; k++) {
              const cx = rx + r() * rw, cy = ry + r() * rh, rad = (0.15 + r() * 0.35) * Math.min(rw, rh);
              const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
              gr.addColorStop(0, 'rgba(150,140,125,0.10)'); gr.addColorStop(1, 'rgba(150,140,125,0)');
              g.fillStyle = gr; g.fillRect(rx + gl / 2, ry + gl / 2, rw - gl, rh - gl);
            }
          }
        };
        draw(0);
      }
    }
  }, modW, modH);
}
function terrazzoTex() {
  return makeTex((g, w, h) => {
    const r = rng(11);
    g.fillStyle = '#d0cdc6'; g.fillRect(0, 0, w, h);
    const gl = Math.max(2, Math.round(PX * 0.1));
    g.fillStyle = '#eeece7'; g.fillRect(gl / 2, gl / 2, w - gl, h - gl);
    const cols = ['#8d8c88', '#c8b8a0', '#2e2e2e', '#9db0c8', '#b9b7b1', '#d9cdb8'];
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = cols[Math.floor(r() * cols.length)];
      const x = gl + r() * (w - 2 * gl), y = gl + r() * (h - 2 * gl), s = 1 + r() * r() * 9;
      g.beginPath(); g.ellipse(x, y, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2); g.fill();
    }
  }, 24, 24);
}
function oakTex(base = '#6d5140', dark = '40,25,15', light = '255,235,210', amt = 0.08) {
  return makeTex((g, w, h) => {
    const r = rng(3);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(${r() > 0.5 ? dark : light},${0.03 + r() * amt})`;
      g.fillRect(0, y, w, 1 + r() * 2);
    }
  }, 24, 12);
}

// tile families (inches)
const FAM = {
  cobalt: { color: '#1d4eb3', grout: '#e9eef7', tw: 12, th: 3, vary: 0.05, rough: 0.06, label: 'Pure Cobalt glass 3×12', seed: 31 },
  // Color Mind Marine BR (Tile Shop): deep petrol teal, sampled from the jkath bath photos (#0b2e33 median, #2d4d53 lit)
  marine: { color: '#173f45', grout: '#dfe2e1', tw: 10, th: 3, vary: 0.06, rough: 0.2, label: 'Color Mind Marine 3×10, glossy ceramic', seed: 19 },
  white: { color: '#f6f6f3', grout: '#d6d4ce', tw: 12, th: 3, vary: 0.01, rough: 0.15, label: 'white 3×12 subway', seed: 23 },
  // Pure Thyme (Floor & Decor): muted sage green glass, sampled from the product and room photos (#5b7b56)
  thyme: { color: '#5b7b56', grout: '#e7ebe4', tw: 12, th: 3, vary: 0.05, rough: 0.06, label: 'Pure Thyme glass 3×12', seed: 37 },
  white4: { color: '#f7f7f5', grout: '#d6d4ce', tw: 12, th: 4, vary: 0.01, rough: 0.15, label: 'white 4×12 subway', seed: 29 },
  // plainer picks for the unit 1 and basement baths (colors approximate, from product photos)
  sterling: { color: '#c3c6c6', grout: '#e3e4e2', tw: 12, th: 3, vary: 0.035, rough: 0.12, label: 'light gray 3×12 subway', seed: 43 },
  sage: { color: '#a3b39b', grout: '#e8ebe4', tw: 12, th: 3, vary: 0.04, rough: 0.12, label: 'sage 3×12 subway', seed: 47 },
};
// Walden Stone White 12x24, built from a photo of the actual tile face.
// Each tile is the photo flipped/rotated at random so neighbors don't repeat; 1/3 offset; 1/8" grout.
const WALDEN_IMG = new Image();
const TERRAZZO_IMG = new Image();
const SACRA_IMGS = [new Image(), new Image()];
// The Tile Life Terrazzo Grafito (Lowe's): four tile faces cropped from Lowe's product photo
const GRAFITO_IMGS = [new Image(), new Image(), new Image(), new Image()];
// Lowe's Noir Veined 12x24 (item 1328422): tile face cropped from Steven's photo of the store display, 1/3 offset,
// with an occasional thin white vein like the display tiles.
const NOIR_IMG = new Image();
function noirTex() {
  const tw = 24, th = 12, cols = 3, rows = 6, shift = 8;
  return makeTex((g, w, h) => {
    const r = rng(131);
    g.fillStyle = '#8e8f8c'; g.fillRect(0, 0, w, h); // Mapei 19 Pearl Gray grout, per the Lowe's tag
    const gl = Math.max(2, Math.round(PX * 0.125));
    for (let i = 0; i < rows; i++) {
      const off = (i * shift) % tw;
      for (let x = -tw; x < tw * cols + tw; x += tw) {
        const rx = (x + off) * PX, ry = i * th * PX, rw = tw * PX, rh = th * PX;
        g.save();
        g.beginPath(); g.rect(rx + gl / 2, ry + gl / 2, rw - gl, rh - gl); g.clip();
        g.translate(rx + rw / 2, ry + rh / 2);
        g.scale(r() < 0.5 ? -1 : 1, r() < 0.5 ? -1 : 1);
        g.drawImage(NOIR_IMG, -rw / 2, -rh / 2, rw, rh);
        g.restore();
        g.save();
        g.beginPath(); g.rect(rx + gl / 2, ry + gl / 2, rw - gl, rh - gl); g.clip();
        g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.04})` : `rgba(0,0,0,${r() * 0.06})`;
        g.fillRect(rx, ry, rw, rh);
        if (r() < 0.4) { // a thin white vein across the tile
          g.strokeStyle = `rgba(235,235,232,${0.35 + r() * 0.35})`; g.lineWidth = Math.max(1, PX * (0.05 + r() * 0.08));
          let vx = rx + r() * rw, vy = ry;
          const dx = (r() - 0.5) * rw * 0.6;
          g.beginPath(); g.moveTo(vx, vy);
          for (let k = 1; k <= 6; k++) g.lineTo(vx + dx * k / 6 + (r() - 0.5) * PX * 1.2, ry + rh * k / 6);
          g.stroke();
        }
        g.restore();
      }
    }
  }, tw * cols, th * rows);
}
// Terrazzo-look 24x24 from a photo of the actual tile face (Giorbello, Home Depot).
// Square tiles laid straight; each tile is the photo rotated/flipped at random so neighbors don't repeat.
function terrazzoPhotoTex(imgs = [TERRAZZO_IMG], grout = '#c9c1b2', seed = 71) {
  const tw = 24, cols = 3, rows = 3;
  return makeTex((g, w, h) => {
    const r = rng(seed);
    g.fillStyle = grout; g.fillRect(0, 0, w, h);
    const gl = Math.max(2, Math.round(PX * 0.125));
    const s = tw * PX;
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
      const x = j * s, y = i * s;
      g.save();
      g.beginPath(); g.rect(x + gl / 2, y + gl / 2, s - gl, s - gl); g.clip();
      g.translate(x + s / 2, y + s / 2);
      g.rotate(Math.floor(r() * 4) * Math.PI / 2);
      g.scale(r() < 0.5 ? -1 : 1, 1);
      g.drawImage(imgs[Math.floor(r() * imgs.length)], -s / 2, -s / 2, s, s);
      g.restore();
      g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.04})` : `rgba(90,80,65,${r() * 0.04})`;
      g.fillRect(x + gl / 2, y + gl / 2, s - gl, s - gl);
    }
  }, tw * cols, tw * rows);
}
function waldenTex() {
  const tw = 24, th = 12, cols = 3, rows = 6, shift = 8;
  return makeTex((g, w, h) => {
    const r = rng(41);
    g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, w, h); // grout a shade darker than the tile
    const gl = Math.max(2, Math.round(PX * 0.125));
    for (let i = 0; i < rows; i++) {
      const off = (i * shift) % tw;
      for (let x = -tw; x < tw * cols + tw; x += tw) {
        const rx = (x + off) * PX, ry = i * th * PX, rw = tw * PX, rh = th * PX;
        g.save();
        g.beginPath(); g.rect(rx + gl / 2, ry + gl / 2, rw - gl, rh - gl); g.clip();
        g.translate(rx + rw / 2, ry + rh / 2);
        g.scale(r() < 0.5 ? -1 : 1, r() < 0.5 ? -1 : 1);
        g.drawImage(WALDEN_IMG, -rw / 2, -rh / 2, rw, rh);
        g.restore();
        // slight tile-to-tile shade variation
        g.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.06})` : `rgba(90,85,75,${r() * 0.05})`;
        g.fillRect(rx + gl / 2, ry + gl / 2, rw - gl, rh - gl);
      }
    }
  }, tw * cols, th * rows);
}
const FLOORS = {
  walden: () => waldenTex(),
  terrazzo: () => (TERRAZZO_IMG.naturalWidth ? terrazzoPhotoTex() : terrazzoTex()),
  // TileBar Terrazzo Italy Sacra Calacatta: two tile faces cropped from TileBar's close-up photo
  sacra: () => (SACRA_IMGS[0].naturalWidth ? terrazzoPhotoTex(SACRA_IMGS, '#d9d4cb', 97) : terrazzoTex()),
  noir: () => noirTex(),
  grafito: () => (GRAFITO_IMGS[0].naturalWidth ? terrazzoPhotoTex(GRAFITO_IMGS, '#2a2a2a', 101) : terrazzoTex()),
  ceramic: () => rowTiles({ color: '#f2f1ed', grout: '#cdc9c0', tw: 12, th: 4, rows: 8, reps: 4, shift: 6, vary: 0.015, seed: 53 }),
  ceramic12: () => rowTiles({ color: '#efeee9', grout: '#cdc9c0', tw: 24, th: 12, rows: 6, reps: 3, shift: 8, vary: 0.02, mottle: true, seed: 61 }),
  beton: () => rowTiles({ color: '#a9a7a2', grout: '#8f8c86', tw: 24, th: 12, rows: 6, reps: 3, shift: 8, vary: 0.05, mottle: true, seed: 67 }),
  // planks run the length of the room
  sierra: () => rowTiles({ color: '#c6aa8c', grout: '#a8957e', tw: 24, th: 6, rows: 6, reps: 3, shift: 8, vary: 0.035, grain: true, vertical: true, seed: 79 }),
  ash: () => rowTiles({ color: '#9b8e7f', grout: '#7b7167', tw: 36, th: 6, rows: 6, reps: 2, shift: 12, vary: 0.03, grain: true, vertical: true, seed: 73 }),
};
const BASE_H = 4.3; // Bright White Ice cove base: 6" long x ~4.3" tall
let baseTexCache = null;
function baseTex() {
  if (!baseTexCache) baseTexCache = rowTiles({ color: '#f8f8f6', grout: '#d6d3cc', tw: 6, th: BASE_H, rows: 1, reps: 4, shift: 0, gloss: true, vary: 0.01, seed: 83 });
  return baseTexCache;
}
const texCache = {};
// bond: 'running' (1/2 offset), 'third' (1/3 offset), 'stack'
function tileTex(fam, vertical, bond) {
  const k = fam + (vertical ? 'V' : 'H') + bond;
  if (!texCache[k]) {
    const f = FAM[fam];
    texCache[k] = rowTiles({ color: f.color, grout: f.grout, tw: f.tw, th: f.th, rows: bond === 'third' ? 9 : 8, reps: 4, shift: bond === 'running' ? f.tw / 2 : bond === 'third' ? f.tw / 3 : 0, gloss: true, vary: f.vary, vertical, seed: f.seed });
  }
  return texCache[k];
}

const FLOOR_OPTS = {
  walden: { label: 'Walden Stone White 12×24, 1/3 offset', cost: 'check price with The Tile Shop',
    product: { name: 'Walden Stone White porcelain 12×24', store: 'The Tile Shop', url: 'https://www.tileshop.com/products/walden-stone-white-porcelain-wall-and-floor-tile-12-x-24-in-681057' } },
  terrazzo: { label: 'Terrazzo-look porcelain 24×24, beige', cost: '≈ $6.35/sq ft',
    product: { name: 'Giorbello terrazzo-look porcelain 24×24', store: 'Home Depot', url: 'https://www.homedepot.com/p/Giorbello-Italian-Argos-24-in-x-24-in-x-8mm-Matte-Terrazzo-Look-Porcelain-Floor-and-Wall-Tile-White-5PCS-19-38-sq-ft-Case-G8404/336096184' } },
  sacra: { label: 'Sacra Calacatta terrazzo 24×24, honed (marble chips in resin)', cost: '$18.95/sq ft (≈ $735, 10 boxes)',
    product: { name: 'Terrazzo Italy Sacra Calacatta White 24×24 honed', store: 'TileBar', url: 'https://www.tilebar.com/product/terrazzo-italy-sacra-calacatta-24x24-honed-marble-tile.html' } },
  ceramic: { label: 'White matte ceramic 4×12, running bond', cost: '$1.99/piece',
    product: { name: 'Adessi White Picket matte ceramic 4×12', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/ceramic-tile/white-picket-matte-ceramic-tile-100465152.html' } },
  ceramic12: { label: 'White matte 12×24, 1/3 offset', cost: '$2.99/sq ft',
    product: { name: 'Luxe Frost matte porcelain 12×24', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/porcelain-tile/luxe-frost-matte-porcelain-tile-101486413.html' } },
  beton: { label: 'Gray concrete-look porcelain 12×24, 1/3 offset', cost: '$3.63/sq ft',
    product: { name: 'MSI Beton Gris matte porcelain 12×24', store: 'Home Depot', url: 'https://www.homedepot.com/p/311157299' } },
  noir: { label: 'Noir Veined 12×24 porcelain (dark marble look), 1/3 offset', cost: '$1.99/sq ft',
    product: { name: 'Noir Veined 12×24 porcelain, Lowe\'s item 1328422 (15.5 sq ft per carton, $3.90 per piece)', store: 'Lowe\'s', url: 'https://www.lowes.com/search?searchTerm=1328422' } },
  grafito: { label: 'Terrazzo Grafito Black 24×24, matte porcelain', cost: 'price not listed online',
    product: { name: 'The Tile Life Terrazzo Grafito Black 24×24 matte porcelain (15.5 sq ft per carton)', store: "Lowe's", url: 'https://www.lowes.com/pd/The-Tile-Life-Terrazzo-Grafito-Black-24-in-x-24-in-Matte-Porcelain-Floor-and-Wall-Tile-15-5-sq-ft-Carton/5016083143' } },
  sierra: { label: 'Sierra Beige wood-look porcelain 6×24', cost: '$1.59/sq ft',
    product: { name: 'Sierra Beige wood plank matte porcelain 6×24, SKU 100490168 ($27.72/box)', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/porcelain-tile/sierra-beige-wood-plank-matte-porcelain-tile-100490168.html' } },
  ash: { label: 'Gray wood-look porcelain plank 6×36', cost: '$2.39/sq ft',
    product: { name: 'Mill Pointe Carolina Ash wood plank matte porcelain 6×36', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/porcelain-tile/carolina-ash-wood-plank-matte-porcelain-tile-100434455.html' } },
};
const WALL_OPTS = {
  cobalt: { label: 'Pure Cobalt glass 3×12', cost: '≈ $925',
    product: { name: 'Pure Cobalt glass 3×12', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/glass-tile/pure-cobalt-glass-tile-101328086.html' } },
  thyme: { label: 'Pure Thyme glass 3×12', cost: '≈ $925',
    product: { name: 'Pure Thyme glass 3×12', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/glass-tile/pure-thyme-glass-tile-101328128.html' } },
  marine: { label: 'Color Mind Marine 3×10', cost: 'check availability with The Tile Shop',
    product: { name: 'Color Mind Marine BR ceramic 3×10', store: 'The Tile Shop (listing removed; ask in store)', url: null } },
  white: { label: 'White subway 3×12', cost: '≈ $230',
    product: { name: 'Daltile Restore Bright White 3×12', store: 'Home Depot', url: 'https://www.homedepot.com/s/daltile%20restore%20bright%20white%203x12' } },
  white4: { label: 'White subway 4×12', cost: '≈ $3.28/sq ft',
    product: { name: 'MSI White Glossy ceramic subway 4×12', store: 'Home Depot', url: 'https://www.homedepot.com/p/MSI-White-4-in-x-12-in-Glossy-Ceramic-Subway-Wall-Tile-4-84-sq-ft-Case-NWHIGLO4X12-N/316319159' } },
  sterling: { label: 'Light gray glossy ceramic 3×12', cost: '≈ $735 (15 cases at $48.90)',
    product: { name: 'MSI Lakeview Sterling glossy ceramic 3×12', store: 'Home Depot', url: 'https://homedepot.com/p/MSI-Lakeview-Sterling-3-in-x-12-in-Glossy-Ceramic-Wall-Tile-5-5-sq-ft-Case-NLAKSTE3X12/315446308' } },
  sage: { label: 'La Belle Sage glossy ceramic 3×12', cost: '≈ $430 (310 pieces at $1.39)',
    product: { name: 'Canvas La Belle Sage ceramic 3×12', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/ceramic-tile/la-belle-sage-ceramic-polished-tile-101068773.html' } },
};
// material prices per sq ft for the cost estimate (null = no current price). Walden Stone White is sample-only;
// estimated at the Walden Grey price. 3×12 pieces are 0.25 sq ft; the 4×12 picket is 0.33 sq ft.
const PSF_FLOOR = { grafito: null, noir: 1.99, sierra: 1.59, walden: 5.59, terrazzo: 6.35, sacra: 18.95, ceramic: 5.97, ceramic12: 2.99, beton: 3.63, ash: 2.39 };
const PSF_WALL = { cobalt: 11.96, thyme: 11.96, marine: null, white: 2.97, white4: 3.28, sterling: 8.89, sage: 5.56 };
const BASE_PIECE = 2.19; // cove base, 6" piece
const VANITY_PRICE = { 25: 489, 31: 479 }; // IKEA ÄNGSJÖN / ORRSJÖN with sink
const BASE_PRODUCT = { name: 'Bright White Ice ceramic cove base 4×6', store: 'Floor & Decor', url: 'https://www.flooranddecor.com/ceramic-tile/bright-white-ice-ceramic-cove-base-100193747.html' };
const VANITY_FINISHES = { brown: 'brown oak effect', oak: 'oak effect' };
const VANITY_PRODUCT = { name: 'IKEA ÄNGSJÖN / ORRSJÖN vanity', store: 'IKEA', url: 'https://www.ikea.com/us/en/search/?q=angsjon%20orrsjon' };

function useTextures() {
  return useMemo(() => { const t = {}; for (const k in FLOORS) t[k] = FLOORS[k](); t.oak = oakTex(); t.oakLight = oakTex('#a9874f', '110,80,40', '255,240,215', 0.1); return t; }, []);
}
function sized(tex, wIn, hIn) {
  const t = tex.clone(); t.needsUpdate = true;
  const [mw, mh] = tex.userData.module; t.repeat.set(wIn / mw, hIn / mh); return t;
}

function roundRectGeo(w, d, rad) {
  const sh = new THREE.Shape(), x = -w / 2, y = -d / 2, r = Math.min(rad, w / 2, d / 2);
  sh.moveTo(x + r, y); sh.lineTo(x + w - r, y); sh.quadraticCurveTo(x + w, y, x + w, y + r); sh.lineTo(x + w, y + d - r);
  sh.quadraticCurveTo(x + w, y + d, x + w - r, y + d); sh.lineTo(x + r, y + d); sh.quadraticCurveTo(x, y + d, x, y + d - r);
  sh.lineTo(x, y + r); sh.quadraticCurveTo(x, y, x + r, y); return new THREE.ShapeGeometry(sh, 16);
}
// ---------- scene pieces
const PAINT = '#f3f2ee';
// wall paint (hex values from the makers' own color pages)
const PAINT_OPTS = {
  whitedove: { tier: '$$', label: 'Benjamin Moore White Dove OC-17', short: 'White Dove', color: '#efeee5',
    product: { name: 'White Dove OC-17', store: 'Benjamin Moore', url: 'https://www.benjaminmoore.com/en-us/paint-colors/color/oc-17/white-dove' } },
  alabaster: { tier: '$$', label: 'Sherwin-Williams Alabaster SW 7008', short: 'Alabaster', color: '#edeae0',
    product: { name: 'Alabaster SW 7008', store: 'Sherwin-Williams', url: 'https://www.sherwin-williams.com/en-us/color/color-family/white-paint-colors/sw7008-alabaster' } },
  plaster: { tier: '$$$', label: 'Farrow & Ball Setting Plaster No. 231', short: 'Setting Plaster', color: '#d9c0ae',
    product: { name: 'Setting Plaster No. 231', store: 'Farrow & Ball', url: 'https://www.farrow-ball.com/us/paint/setting-plaster' } },
};
// a plane facing +normal; dollhouse effect comes from FrontSide culling.
function Panel({ w, h, pos, rot, color = PAINT, map, rough = 0.85, metal = 0, receive = true }) {
  return (
    <mesh position={pos} rotation={rot} receiveShadow={receive}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color={map ? '#ffffff' : color} map={map || null} roughness={rough} metalness={metal} side={THREE.FrontSide} />
    </mesh>
  );
}
const ROT = { floor: [-Math.PI / 2, 0, 0], ceil: [Math.PI / 2, 0, 0], left: [0, Math.PI / 2, 0], right: [0, -Math.PI / 2, 0], back: [0, Math.PI, 0], front: [0, 0, 0] };

function Room({ tex, opt }) {
  const s = { floor: opt.floor, wall: opt.wall };
  const vlen = SINK ? SINK.len : opt.vanW;
  const z0 = SINK ? SINK.z0 : VAN.z0;
  const wallTex = tileTex(s.wall, opt.orient === 'vertical', opt.bond);
  const wallKey = s.wall + opt.orient + opt.bond;
  // backsplash: always horizontal, 2 or 3 tiles tall, same bond as the tub walls
  // 'set' = match the tub-wall tile; 'floor' = one course (12") of the floor tile, laid horizontally
  const bsFloor = opt.bs === 'floor';
  const bsCeramic = opt.bs === 'ceramic'; // one solid piece matching the sink
  const bsFam = opt.bs === 'subway' ? 'white' : s.wall;
  const bsTex = bsFloor ? tex[s.floor] : tileTex(bsFam, false, opt.bond);
  const bsKey = bsFloor ? 'floor-' + s.floor : bsFam + opt.bond;
  const bsH = bsCeramic ? opt.ceramicH : bsFloor ? 12 : opt.rows * FAM[bsFam].th;
  const wallRough = FAM[s.wall].rough;
  const paint = PAINT_OPTS[opt.paint].color;
  const e = 0.25; // tile proud of the wall
  const tileH = H - TUBH;
  const floorMap = useMemo(() => sized(tex[s.floor], W, L), [s.floor]);
  // basement: the apartment floor (TF 4) continues past the bath door
  const OUT_D = 72, OUT_X = 30;
  const outMap = useMemo(() => (OUTSIDE ? sized(tex[OUTSIDE], W + 2 * OUT_X, OUT_D) : null), []);
  const backMap = useMemo(() => sized(wallTex, W, tileH), [wallKey]);
  const endMap = useMemo(() => sized(wallTex, TUBD, tileH), [wallKey]);
  const bsMap = useMemo(() => sized(bsTex, vlen, bsH), [bsKey, vlen, bsH]);
  const bsRough = bsFloor ? 0.8 : FAM[bsFam].rough;
  return (
    <group>
      {/* floor + ceiling */}
      <Panel w={W} h={L} pos={[W / 2, 0, L / 2]} rot={ROT.floor} map={floorMap} rough={0.85} />
      <Panel w={W} h={L} pos={[W / 2, H, L / 2]} rot={ROT.ceil} color="#fafaf8" receive={false} />
      {OUTSIDE && <Panel w={W + 2 * OUT_X} h={OUT_D} pos={[W / 2, -0.05, -OUT_D / 2]} rot={ROT.floor} map={outMap} rough={0.8} />}
      {OUTSIDE && <DoorWallGhost />}
      {/* painted walls (normals point into the room) */}
      <Panel w={L} h={H} pos={[0, H / 2, L / 2]} rot={ROT.left} color={paint} />
      <Panel w={L} h={H} pos={[W, H / 2, L / 2]} rot={ROT.right} color={paint} />
      <Panel w={W} h={H} pos={[W / 2, H / 2, L]} rot={ROT.back} color={paint} />
      {/* door wall z=0 with a 30x80 opening at x DOOR[0]..DOOR[1] */}
      {DOOR[0] > 0 && <Panel w={DOOR[0]} h={H} pos={[DOOR[0] / 2, H / 2, 0]} rot={ROT.front} color={paint} />}
      <Panel w={W - DOOR[1]} h={H} pos={[DOOR[1] + (W - DOOR[1]) / 2, H / 2, 0]} rot={ROT.front} color={paint} />
      <Panel w={DOOR[1] - DOOR[0]} h={H - 80} pos={[(DOOR[0] + DOOR[1]) / 2, 80 + (H - 80) / 2, 0]} rot={ROT.front} color={paint} />
      {/* tile: tub back wall + both ends */}
      <Panel key={'b' + wallKey} w={W} h={tileH} pos={[W / 2, TUBH + tileH / 2, L - e]} rot={ROT.back} map={backMap} rough={wallRough} />
      <Panel key={'l' + wallKey} w={TUBD} h={tileH} pos={[e, TUBH + tileH / 2, L - TUBD / 2]} rot={ROT.left} map={endMap} rough={wallRough} />
      <Panel key={'r' + wallKey} w={TUBD} h={tileH} pos={[W - e, TUBH + tileH / 2, L - TUBD / 2]} rot={ROT.right} map={endMap} rough={wallRough} />
      {/* chrome edge trim on the open ends */}
      {[0.6, W - 0.6].map((x) => (
        <mesh key={x} position={[x, TUBH + tileH / 2, L - TUBD]}>
          <boxGeometry args={[0.7, tileH, 0.5]} /><meshStandardMaterial color="#d9dde1" metalness={0.9} roughness={0.2} />
        </mesh>
      ))}
      {/* backsplash on right wall above vanity */}
      {bsCeramic ? (
        <RoundedBox key={'cer' + vlen + bsH} args={[0.5, bsH, vlen]} radius={0.2} smoothness={4} position={[W - 0.25, VAN.top + bsH / 2, z0 + vlen / 2]} castShadow receiveShadow>{white}</RoundedBox>
      ) : <Panel key={bsKey + vlen + bsH} w={vlen} h={bsH} pos={[W - e, VAN.top + bsH / 2, z0 + vlen / 2]} rot={ROT.right} map={bsMap} rough={bsRough} />}
      {opt.base === 'cove' && <CoveBase />}
      <Tub />
      <Toilet />
      {SINK ? <WallSink /> : <Vanity tex={tex} len={vlen} finish={opt.vanFinish} />}
      <Mirror z0={z0} len={vlen} bottom={Math.max(VAN.top + bsH + 1, Math.min(VAN.top + bsH + 4, H - 4 - MIR_H))} />
      <ShowerTrim />
    </group>
  );
}

const white = <meshStandardMaterial color="#fbfbfa" roughness={0.18} />;
const chrome = <meshStandardMaterial color="#dfe3e6" metalness={0.95} roughness={0.15} />;

// basement: see-through door wall with an open doorway, to show where the bath ends and the apartment floor begins
const ghost = <meshStandardMaterial color="#8f9aa3" transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} roughness={0.6} />;
const casing = <meshStandardMaterial color="#f4f2ee" roughness={0.5} />;
function DoorWallGhost() {
  const T = 4.5, z = -T / 2, [d0, d1] = DOOR, DH = 80;
  const segs = [[0, d0, 0, H], [d1, W, 0, H], [d0, d1, DH, H]].filter(([a, b]) => b - a > 0.5);
  return (
    <group>
      {segs.map(([a, b, y0, y1], i) => (
        <mesh key={i} position={[(a + b) / 2, (y0 + y1) / 2, z]}><boxGeometry args={[b - a, y1 - y0, T]} />{ghost}</mesh>
      ))}
      {/* casing around the opening */}
      {[d0 - 1, d1 + 1].map((x) => <mesh key={x} position={[x, DH / 2, z]}><boxGeometry args={[2, DH, T + 1]} />{casing}</mesh>)}
      <mesh position={[(d0 + d1) / 2, DH + 1, z]}><boxGeometry args={[d1 - d0 + 4, 2, T + 1]} />{casing}</mesh>
    </group>
  );
}
function Door() {
  return (
    <group>
      <mesh position={[DOOR[0] + 1.2, 40, 15]} castShadow>
        <boxGeometry args={[1.4, 80, 30]} /><meshStandardMaterial color="#f7f6f2" roughness={0.5} />
      </mesh>
      <mesh position={[DOOR[0] + 2.3, 36, 28]}><sphereGeometry args={[1.1, 16, 16]} />{chrome}</mesh>
    </group>
  );
}
// Ceramic cove base along every exposed wall at the floor: both side walls up to the tub, and the door wall beside the opening.
// Each run is a solid piece 1/2" proud of the wall, hidden whenever its wall is cut away for the dollhouse view.
const BASE_D = 0.5;
function CoveBase() {
  const refs = useRef([]);
  const runs = useMemo(() => {
    const h = BASE_H, d = BASE_D, tubFront = L - TUBD, f = d + 0.02;
    const mk = (len) => sized(baseTex(), len, h);
    return [
      { body: [d / 2, h / 2, tubFront / 2], size: [d, h, tubFront], face: [f, h / 2, tubFront / 2], rot: ROT.left, len: tubFront, map: mk(tubFront), show: (c) => c.x > 0.5 },
      { body: [W - d / 2, h / 2, tubFront / 2], size: [d, h, tubFront], face: [W - f, h / 2, tubFront / 2], rot: ROT.right, len: tubFront, map: mk(tubFront), show: (c) => c.x < W - 0.5 },
      ...[[0, DOOR[0]], [DOOR[1], W]].filter(([a, b]) => b - a > 1).map(([a, b]) => (
        { body: [(a + b) / 2, h / 2, d / 2], size: [b - a, h, d], face: [(a + b) / 2, h / 2, f], rot: ROT.front, len: b - a, map: mk(b - a), show: (c) => c.z > 0.5 })),
    ];
  }, []);
  useFrame(({ camera }) => {
    const p = camera.position, c = { x: MIRROR ? W - p.x : p.x, z: p.z };
    runs.forEach((rn, i) => { const g = refs.current[i]; if (g) g.visible = rn.show(c); });
  });
  return (
    <group>
      {runs.map((rn, i) => (
        <group key={i} ref={(el) => { refs.current[i] = el; }}>
          <RoundedBox args={rn.size} radius={0.2} smoothness={3} position={rn.body} castShadow receiveShadow>{white}</RoundedBox>
          <Panel w={rn.len} h={BASE_H - 0.3} pos={[rn.face[0], rn.face[1] - 0.1, rn.face[2]]} rot={rn.rot} map={rn.map} rough={0.15} />
        </group>
      ))}
    </group>
  );
}
function Tub() {
  const basin = useMemo(() => {
    const s = new THREE.Shape(); const w = W - 12, d = TUBD - 9, r = 9, x = -w / 2, y = -d / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r);
    s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return new THREE.ShapeGeometry(s, 24);
  }, []);
  return (
    <group>
      <mesh position={[W / 2, TUBH / 2, L - TUBD / 2]} castShadow receiveShadow>
        <boxGeometry args={[W - 0.6, TUBH, TUBD - 0.6]} />{white}
      </mesh>
      <mesh geometry={basin} position={[W / 2 - 2, TUBH + 0.05, L - TUBD / 2 + 0.5]} rotation={ROT.floor} receiveShadow>
        <meshStandardMaterial color="#e3e8ec" roughness={0.25} />
      </mesh>
      <mesh position={[W - 7, TUBH + 0.08, L - TUBD / 2 + 0.5]} rotation={ROT.floor}><circleGeometry args={[0.9, 20]} />{chrome}</mesh>
    </group>
  );
}
function Toilet() {
  const x0 = W;
  return (
    <group>
      <RoundedBox args={[8, 15, 20]} radius={1} position={[x0 - 4.5, 22.5, TOILET_Z]} castShadow receiveShadow>{white}</RoundedBox>
      <mesh position={[x0 - 17, 7.5, TOILET_Z]} scale={[1.35, 1, 1]} castShadow receiveShadow>
        <cylinderGeometry args={[7.2, 5, 15, 32]} />{white}
      </mesh>
      <mesh position={[x0 - 17, 15.5, TOILET_Z]} scale={[1.38, 1, 1.02]} castShadow>
        <cylinderGeometry args={[7.4, 7.4, 1, 32]} /><meshStandardMaterial color="#ffffff" roughness={0.35} />
      </mesh>
      <mesh position={[x0 - 6, 28, TOILET_Z - 6]}><boxGeometry args={[1, 1, 3]} />{chrome}</mesh>
    </group>
  );
}
function Vanity({ tex, len, finish }) {
  const oak = useMemo(() => { const t = (finish === 'oak' ? tex.oakLight : tex.oak).clone(); t.needsUpdate = true; t.repeat.set(1, 1); return t; }, [finish]);
  const { z0, depth, top, h } = VAN; const x = W - depth / 2, zc = z0 + len / 2;
  const SINK_T = 3.5;                 // ceramic sink thickness at the front edge
  const bodyH = h - SINK_T;
  const front = W - depth;            // front face of the vanity (x)
  const bD = 12.5, bL = len - 5.5;    // basin: front-to-back and side-to-side, inches
  const bx = front + 2.6 + bD / 2;
  const basin = useMemo(() => roundRectGeo(bD, bL, 2.2), [len]);
  const floorG = useMemo(() => roundRectGeo(bD - 4, bL - 4, 1.6), [len]);
  return (
    <group>
      <mesh position={[x + 0.3, top - SINK_T - bodyH / 2, zc]} castShadow receiveShadow>
        <boxGeometry args={[depth - 1, bodyH, len - 0.4]} /><meshStandardMaterial map={oak} roughness={0.7} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} position={[front + 0.55, top - SINK_T - bodyH / 4 - (i * bodyH) / 2, zc]} castShadow>
          <boxGeometry args={[0.6, bodyH / 2 - 0.5, len - 0.8]} /><meshStandardMaterial map={oak} roughness={0.65} />
        </mesh>
      ))}
      {/* ceramic sink top, slightly proud of the cabinet */}
      <RoundedBox args={[depth, SINK_T, len]} radius={0.6} smoothness={4} position={[x, top - SINK_T / 2, zc]} castShadow receiveShadow>{white}</RoundedBox>
      {/* rectangular basin: soft-shaded bowl with a flatter floor */}
      <mesh geometry={basin} position={[bx, top + 0.02, zc]} rotation={ROT.floor} receiveShadow>
        <meshStandardMaterial color="#e6eaee" roughness={0.22} />
      </mesh>
      <mesh geometry={floorG} position={[bx + 0.3, top + 0.03, zc]} rotation={ROT.floor}>
        <meshStandardMaterial color="#dce2e7" roughness={0.25} />
      </mesh>
      <mesh position={[bx + 1, top + 0.05, zc]} rotation={ROT.floor}><circleGeometry args={[0.8, 20]} />{chrome}</mesh>
      {/* overflow on the back wall of the basin */}
      <mesh position={[bx + bD / 2 + 0.05, top - 0.4, zc]} rotation={[0, -Math.PI / 2, 0]}><ringGeometry args={[0.45, 0.85, 24]} />{chrome}</mesh>
      {/* faucet, centered on the back deck */}
      <mesh position={[W - 2.6, top + 3.5, zc]} castShadow><cylinderGeometry args={[0.6, 0.75, 7, 16]} />{chrome}</mesh>
      <mesh position={[W - 4.6, top + 6.6, zc]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.42, 0.42, 4.6, 16]} />{chrome}</mesh>
      <mesh position={[W - 2.6, top + 7.4, zc]} rotation={[0, 0, -0.5]} castShadow><boxGeometry args={[0.5, 2.8, 0.6]} />{chrome}</mesh>
    </group>
  );
}
// small wall-hung sink (unit 1 and basement), rectangular basin, exposed chrome trap
function WallSink() {
  const { z0, len, depth } = SINK; const top = VAN.top, zc = z0 + len / 2, T = 5;
  const bD = depth - 4.5, bL = len - 4;
  const bx = W - depth + 2 + bD / 2;
  const basin = useMemo(() => roundRectGeo(bD, bL, 1.8), []);
  return (
    <group>
      <RoundedBox args={[depth, T, len]} radius={0.7} smoothness={4} position={[W - depth / 2, top - T / 2, zc]} castShadow receiveShadow>{white}</RoundedBox>
      <mesh geometry={basin} position={[bx, top + 0.02, zc]} rotation={ROT.floor} receiveShadow><meshStandardMaterial color="#e6eaee" roughness={0.22} /></mesh>
      <mesh position={[bx, top + 0.05, zc]} rotation={ROT.floor}><circleGeometry args={[0.7, 20]} />{chrome}</mesh>
      {/* faucet */}
      <mesh position={[W - 1.8, top + 3, zc]} castShadow><cylinderGeometry args={[0.55, 0.7, 6, 16]} />{chrome}</mesh>
      <mesh position={[W - 3.4, top + 5.6, zc]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.38, 0.38, 3.6, 16]} />{chrome}</mesh>
      {/* tailpiece, P-trap and supply lines */}
      <mesh position={[bx, top - T - 3, zc]}><cylinderGeometry args={[0.7, 0.7, 6, 16]} />{chrome}</mesh>
      <mesh position={[bx, top - T - 6.5, zc]} rotation={[0, 0, Math.PI / 2]}><torusGeometry args={[1.6, 0.7, 12, 24, Math.PI]} />{chrome}</mesh>
      <mesh position={[(bx + 1.6 + W) / 2, top - T - 6.5, zc]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.7, 0.7, W - bx - 1.6, 16]} />{chrome}</mesh>
      {[-1, 1].map((sgn) => (
        <mesh key={sgn} position={[W - 1.2, top - T - 10, zc + sgn * 4]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.6, 0.6, 2.4, 12]} />{chrome}</mesh>
      ))}
    </group>
  );
}
function Mirror({ z0, len, bottom }) {
  const zc = z0 + len / 2;
  return (
    <group position={[W - 0.6, bottom + MIR_H / 2, zc]} rotation={ROT.right}>
      <RoundedBox args={[MIR_W, MIR_H, 0.8]} radius={0.4} castShadow><meshStandardMaterial color="#b5b9be" metalness={0.8} roughness={0.25} /></RoundedBox>
      <mesh position={[0, 0, 0.45]}><planeGeometry args={[MIR_W - 1.4, MIR_H - 1.4]} /><meshStandardMaterial color="#cfd8de" metalness={0.35} roughness={0.08} /></mesh>
    </group>
  );
}
function ShowerTrim() {
  // controls on the tub's left end as seen from the door: the toilet-side end wall (x = W)
  const zc = L - TUBD / 2;
  const AX = [0, 0, Math.PI / 2]; // cylinder axis along x (out of the end wall)
  return (
    <group>
      <mesh position={[W / 2, 76, L - TUBD + 1]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.5, 0.5, W, 16]} />{chrome}</mesh>
      <mesh position={[W - 3.5, 78, zc]} rotation={AX}><cylinderGeometry args={[0.4, 0.4, 7, 12]} />{chrome}</mesh>
      <mesh position={[W - 7.2, 77, zc]} rotation={[0, 0, -(Math.PI / 2 + 0.6)]}><cylinderGeometry args={[2.2, 1.6, 1, 24]} />{chrome}</mesh>
      <mesh position={[W - 0.6, 46, zc]} rotation={AX}><cylinderGeometry args={[3, 3, 0.6, 32]} />{chrome}</mesh>
      <mesh position={[W - 2, 46, zc]}><boxGeometry args={[0.8, 0.8, 4]} />{chrome}</mesh>
      <mesh position={[W - 3, 26, zc]} rotation={AX}><cylinderGeometry args={[0.6, 0.6, 6, 12]} />{chrome}</mesh>
    </group>
  );
}

// ---------- camera presets
// room coordinates; mirrored rooms flip x so each view still frames the same thing
function views() {
  const zc = SINK ? SINK.z0 + SINK.len / 2 : 18, dc = (DOOR[0] + DOOR[1]) / 2;
  const v = {
    overview: { label: 'Overview', pos: [-90, 190, -70], target: [W / 2, 30, L / 2 + 6] },
    doorway: { label: 'From the doorway', pos: [dc + 1, 62, -8], target: [40, 40, L - 22] },
    tub: { label: 'Tub wall', pos: [W / 2, 54, 14], target: [W / 2, 52, L] },
    floor: { label: 'Floor', pos: [W / 2 - 6, 64, 8], target: [W / 2, 0, (L - TUBD) * 0.66] },
    vanity: { label: SINK ? 'Sink' : 'Vanity', pos: [6, 56, zc + 24], target: [W, 42, zc] },
  };
  if (MIRROR) for (const k in v) { v[k].pos = [W - v[k].pos[0], v[k].pos[1], v[k].pos[2]]; v[k].target = [W - v[k].target[0], v[k].target[1], v[k].target[2]]; }
  return v;
}
function CameraRig({ view, nonce, controls }) {
  const { camera } = useThree();
  const goal = useRef(null);
  useEffect(() => { const v = views()[view]; goal.current = { p: new THREE.Vector3(...v.pos), t: new THREE.Vector3(...v.target) }; }, [view, nonce]);
  useFrame(() => {
    const c = controls.current; if (!goal.current || !c) return;
    camera.position.lerp(goal.current.p, 0.08); c.target.lerp(goal.current.t, 0.08); c.update();
    if (camera.position.distanceTo(goal.current.p) < 0.5) goal.current = null;
  });
  return null;
}

function Env() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl);
    const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env; scene.environmentIntensity = 0.55;
    return () => { env.dispose(); pm.dispose(); scene.environment = null; };
  }, [gl, scene]);
  return null;
}
function Capture({ capRef }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => { capRef.current = () => { gl.render(scene, camera); return gl.domElement; }; }, [gl, scene, camera]);
  return null;
}
function Scene({ view, nonce, opt, capRef }) {
  const tex = useTextures();
  const controls = useRef();
  return (
    <>
      <color attach="background" args={['#ecebe7']} />
      <Env />
      <hemisphereLight args={['#ffffff', '#d8d2c8', 0.6]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[-60, 220, -80]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-120} shadow-camera-right={120} shadow-camera-top={120} shadow-camera-bottom={-120} shadow-camera-far={600} shadow-bias={-0.0004} />
      <pointLight position={[W / 2, H - 6, L / 2 - 10]} intensity={2500} distance={260} decay={2} />
      <group scale={[MIRROR ? -1 : 1, 1, 1]} position={[MIRROR ? W : 0, 0, 0]}><Room tex={tex} opt={opt} /></group>
      <OrbitControls ref={controls} target={[W / 2, 40, L / 2]} enableDamping dampingFactor={0.08} minDistance={20} maxDistance={420} />
      <CameraRig view={view} nonce={nonce} controls={controls} />
      <Capture capRef={capRef} />
    </>
  );
}

// ---------- permalinks: #floor-wall-layout-backsplash-vanity, e.g. #walden-cobalt-vrun-ceramic4-v31
const DEFAULTS = { bath: 'owner', floor: 'grafito', wall: 'sterling', orient: 'horizontal', bond: 'stack', bs: 'ceramic', rows: 2, ceramicH: 4, vanW: 31, vanFinish: 'brown', base: 'cove', paint: 'whitedove' };
// unit 1 and basement start from plainer, not-all-white finishes
const TENANT_DEFAULTS = { floor: 'beton', wall: 'sterling', orient: 'horizontal', bond: 'stack', bs: 'ceramic', rows: 2, ceramicH: 4, vanW: 31, vanFinish: 'brown', base: 'cove', paint: 'whitedove' };
const defaultsFor = (bath) => ({ ...(bath === 'owner' ? DEFAULTS : TENANT_DEFAULTS), vanW: BATHS[bath].vanW, bath });
// owner links have no prefix; unit 1 and basement links start with u1- or bsmt-
function encodeCombo(c) {
  return (c.bath !== 'owner' ? c.bath + '-' : '') + encodeFinishes(c);
}
function encodeFinishes(c) {
  const layout = (c.orient === 'vertical' ? 'v' : 'h') + (c.bond === 'stack' ? 'stack' : c.bond === 'third' ? 'third' : 'run');
  const bsCode = c.bs === 'set' ? 'tub' + c.rows : c.bs === 'subway' ? 'subway' + c.rows : c.bs === 'ceramic' ? 'ceramic' + c.ceramicH : 'floor';
  return [c.floor, c.wall, layout, bsCode, 'v' + c.vanW + (c.vanFinish === 'oak' ? 'oak' : '')].concat(c.base === 'none' ? ['nobase'] : [], c.paint !== 'whitedove' ? [c.paint] : []).join('-');
}
function decodeCombo(hash) {
  let parts = String(hash || '').replace(/^#/, '').toLowerCase().split('-');
  let bath = 'owner';
  if (BATHS[parts[0]] && parts[0] !== 'owner') { bath = parts[0]; parts = parts.slice(1); }
  const c = defaultsFor(bath);
  if (parts.length < 5 || parts.length > 7) return c;
  const [f, w, lay, b, v, ...extras] = parts;
  for (const x of extras) { if (x === 'nobase') c.base = 'none'; else if (PAINT_OPTS[x]) c.paint = x; }
  if (FLOOR_OPTS[f]) c.floor = f;
  if (WALL_OPTS[w]) c.wall = w;
  const lm = /^([vh])(run|third|stack)$/.exec(lay);
  if (lm) { c.orient = lm[1] === 'v' ? 'vertical' : 'horizontal'; c.bond = lm[2] === 'stack' ? 'stack' : lm[2] === 'third' ? 'third' : 'running'; }
  let m;
  if ((m = /^(tub|subway)([23])$/.exec(b))) { c.bs = m[1] === 'tub' ? 'set' : 'subway'; c.rows = +m[2]; }
  else if ((m = /^ceramic([46])$/.exec(b))) { c.bs = 'ceramic'; c.ceramicH = +m[1]; }
  else if (b === 'floor') c.bs = 'floor';
  if ((m = /^v(25|31)(oak)?$/.exec(v))) { c.vanW = +m[1]; c.vanFinish = m[2] ? 'oak' : 'brown'; }
  return c;
}

const usd = (n) => '$' + Math.round(n).toLocaleString('en-US');
function App() {
  const init = useMemo(() => { try { return decodeCombo(location.hash); } catch (e) { return { ...DEFAULTS }; } }, []);
  const [bath, setBath] = useState(init.bath);
  applyBath(bath); // room size and fixture layout for everything rendered below
  const [floor, setFloor] = useState(init.floor);
  const [wall, setWall] = useState(init.wall);
  const [view, setView] = useState('overview');
  const [nonce, setNonce] = useState(0);
  const [bs, setBs] = useState(init.bs);
  const [rows, setRows] = useState(init.rows);
  const [vanW, setVanW] = useState(init.vanW);
  const [vanFinish, setVanFinish] = useState(init.vanFinish);
  const [base, setBase] = useState(init.base);
  const [paint, setPaint] = useState(init.paint);
  const [bond, setBond] = useState(init.bond);
  const [orient, setOrient] = useState(init.orient);
  const [ceramicH, setCeramicH] = useState(init.ceramicH);
  const cur = { bath, floor, wall, orient, bond, bs, rows, ceramicH, vanW, vanFinish, base, paint };
  const combo = encodeCombo(cur);
  const loadCombo = (c) => {
    setBath(c.bath); setFloor(c.floor); setWall(c.wall); setOrient(c.orient); setBond(c.bond); setBs(c.bs); setRows(c.rows); setCeramicH(c.ceramicH); setVanW(c.vanW); setVanFinish(c.vanFinish); setBase(c.base); setPaint(c.paint);
  };
  // each bath remembers its own choices while you switch between them
  const saved = useRef({});
  const isDefault = combo === encodeCombo(defaultsFor(bath));
  const resetBath = () => { delete saved.current[bath]; loadCombo(defaultsFor(bath)); };
  const switchBath = (nb) => {
    if (nb === bath) return;
    saved.current[bath] = cur;
    loadCombo(saved.current[nb] || defaultsFor(nb));
    setView('overview'); setNonce((n) => n + 1);
  };
  // keep the address in step with the choices, and follow links / back-forward
  useEffect(() => {
    try { if (location.hash.replace(/^#/, '') !== combo) history.replaceState(null, '', '#' + combo); } catch (e) {}
  }, [combo]);
  useEffect(() => {
    const onHash = () => {
      loadCombo(decodeCombo(location.hash));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const inClaude = typeof window !== 'undefined' && !!window.claude;
  const [copied, setCopied] = useState('');
  const copyLink = async () => {
    const url = location.href.split('#')[0] + '#' + combo;
    try { await navigator.clipboard.writeText(url); setCopied('Link copied'); }
    catch (e) { setCopied('Copy the address bar'); }
    setTimeout(() => setCopied(''), 3000);
  };
  const opt = { bs, rows, vanW, bond, orient, ceramicH, floor, wall, vanFinish, base, paint };
  const bondTxt = bond === 'stack' ? 'stacked' : bond === 'third' ? 'running bond, 1/3 offset' : 'running bond, 1/2 offset';
  const bsTxt = bs === 'ceramic' ? `solid white ceramic, ${ceramicH}"`
    : bs === 'floor' ? `floor tile, one 12" course`
    : `${bs === 'subway' ? WALL_OPTS.white.label : WALL_OPTS[wall].label}, ${rows} tiles tall (about ${rows * FAM[bs === 'subway' ? 'white' : wall].th}")`;
  const clear = TOILET_Z - (SINK ? SINK.z0 + SINK.len : VAN.z0 + vanW);
  const B = BATHS[bath];
  const est = (() => {
    const tileH = H - TUBH, OV = 1.1;
    const wallSf = (W * tileH + 2 * TUBD * tileH) / 144 * OV;
    const floorSf = W * (L - TUBD) / 144 * OV;
    const vlen = SINK ? SINK.len : vanW;
    const bsFam = bs === 'subway' ? 'white' : wall;
    const bsH = bs === 'floor' ? 12 : rows * FAM[bsFam].th;
    const bsSf = vlen * bsH / 144 * OV;
    const baseLen = 2 * (L - TUBD) + DOOR[0] + (W - DOOR[1]);
    const pcs = Math.ceil(baseLen / 6 * OV);
    const pw = PSF_WALL[wall], pf = PSF_FLOOR[floor];
    const bsP = bs === 'ceramic' ? null : bs === 'floor' ? pf : PSF_WALL[bsFam];
    const items = [
      ['tub walls', pw == null ? null : pw * wallSf, `${wallSf.toFixed(0)} sq ft`],
      ['floor', pf == null ? null : pf * floorSf, `${floorSf.toFixed(0)} sq ft`],
      ['backsplash', bsP == null ? null : bsP * bsSf, bs === 'ceramic' ? 'custom piece' : `${bsSf.toFixed(1)} sq ft`],
      ...(base === 'cove' ? [['base', pcs * BASE_PIECE, `${pcs} pieces`]] : []),
      ...(SINK ? [] : [['vanity', VANITY_PRICE[vanW], `${vanW}"`]]),
    ];
    return { items, total: items.reduce((t, [, v]) => t + (v || 0), 0), missing: items.filter(([, v]) => v == null).map(([k]) => k) };
  })();
  const fixtureTxt = SINK ? `${SINK.len}" wall-hung sink` : `${vanW}" vanity`;
  const capRef = useRef(null);
  const [dl, setDl] = useState(null);
  const [saveMsg, setSaveMsg] = useState('');
  useEffect(() => {
    let live = true;
    try {
      if (window.claude && window.claude.use) window.claude.use('downloads').then((d) => { if (live) setDl(d); }).catch(() => {});
      else setDl({ // ordinary website (e.g. GitHub Pages): plain browser download
        save: async ({ filename, data }) => {
          const url = URL.createObjectURL(data); const a = document.createElement('a');
          a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000); return { status: 'saved' };
        },
      });
    } catch (e) {}
    return () => { live = false; };
  }, []);
  const savePng = async () => {
    if (!dl || !capRef.current) return;
    setSaveMsg('');
    const src = capRef.current();
    const capH = Math.round(src.width * 0.045);
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height + capH;
    const g = out.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, out.width, out.height);
    g.drawImage(src, 0, 0);
    g.fillStyle = '#1d1d1b'; g.font = `600 ${Math.round(capH * 0.38)}px Inter, system-ui, sans-serif`; g.textBaseline = 'middle';
    g.fillText(`${B.short} · ${WALL_OPTS[wall].label} tub walls, ${orient} ${bondTxt}`, capH * 0.4, src.height + capH * 0.36);
    g.fillStyle = '#5f5d58'; g.font = `400 ${Math.round(capH * 0.3)}px Inter, system-ui, sans-serif`;
    g.fillText(`Floor: ${FLOOR_OPTS[floor].label} · backsplash: ${bsTxt} · ${fixtureTxt} · ${PAINT_OPTS[paint].short} walls`, capH * 0.4, src.height + capH * 0.72);
    const blob = await new Promise((res) => out.toBlob(res, 'image/png'));
    try {
      await dl.save({ filename: `bath-${combo}-${view}.png`, data: blob });
      setSaveMsg('Saved');
    } catch (e) {
      const c = e && e.code;
      if (c === 'declined') setSaveMsg('');
      else if (c === 'rate_limited') setSaveMsg('Busy, try again in a moment');
      else if (c === 'host_unavailable') { setSaveMsg('Open in a browser to save'); }
      else { setSaveMsg('Saving isn’t available here'); setDl(null); }
    }
    setTimeout(() => setSaveMsg(''), 4000);
  };
  return (
    <div className="app">
      <header className="bar">
        <div className="ttl"><h1>Bathrooms in 3D</h1><span>{B.label} · {B.dims} · drag to orbit, right-drag or two fingers to pan, scroll or pinch to zoom</span></div>
        <div className="baths mini" role="group" aria-label="Bathroom">
          {Object.entries(BATHS).map(([k, b]) => <button key={k} className={k === bath ? 'on' : ''} aria-pressed={k === bath} onClick={() => switchBath(k)}>{b.label}</button>)}
        </div>
      </header>
      <div className="stage">
        <div className="view3d">
        <Canvas key={bath} shadows="percentage" gl={{ toneMappingExposure: 0.85 }} dpr={[1, 2]} camera={{ fov: 50, near: 1, far: 2000, position: views().overview.pos }}>
            <Scene view={view} nonce={nonce} opt={opt} capRef={capRef} />
          </Canvas>
        </div>
        <div className="views" role="group" aria-label="Camera">
          {Object.entries(views()).map(([k, v]) => (
            <button key={k} className={k === view ? 'on' : ''} onClick={() => { setView(k); setNonce((n) => n + 1); }}>{v.label}</button>
          ))}
          {dl && <button className="save" onClick={savePng} aria-label="Save this view as a PNG image">{saveMsg || 'Save PNG'}</button>}
        </div>
        <aside className="card">
          <h2>Finishes</h2>
          <ul>
            <li>Floor: {FLOOR_OPTS[floor].label}</li>
            <li>Tub walls: {WALL_OPTS[wall].label}, {orient} {bondTxt}</li>
            <li>Backsplash: {bsTxt}</li>
            {OUTSIDE && <li>Apartment floor outside the bath: {FLOOR_OPTS[OUTSIDE].label}</li>}
            <li>Wall paint: {PAINT_OPTS[paint].label}</li>
            {base === 'cove' && <li>Wall base: white glossy ceramic cove base, 4×6</li>}
            <li>Cost: {est.items.map(([k, v, note]) => `${k} ${v == null ? 'not priced' : '≈ ' + usd(v)}${note ? ' (' + note + ')' : ''}`).join('; ')}</li>
          </ul>
          <p className="total"><b>Total ≈ {usd(est.total)}</b> <span>materials only, with 10% overage{est.missing.length ? `; leaves out ${est.missing.join(', ')}` : ''}. Excludes setting materials, labor and tax.</span></p>
          <div className="opts">
            <label className="opt">
              <span>Floor</span>
              <select value={floor} onChange={(ev) => setFloor(ev.target.value)}>
                <option value="walden">Walden stone 12×24 · $$</option>
                <option value="terrazzo">Terrazzo-look 24×24, beige · $$</option>
                <option value="sacra">Sacra terrazzo 24×24 · $$$</option>
                <option value="ceramic">White ceramic 4×12 · $$</option>
                <option value="ceramic12">White matte 12×24 · $</option>
                <option value="beton">Gray concrete-look 12×24 · $</option>
                <option value="grafito">Terrazzo Grafito black 24×24 · ?</option>
                <option value="noir">Noir Veined dark marble 12×24 · $</option>
                <option value="sierra">Sierra Beige wood-look 6×24 · $</option>
                <option value="ash">Gray wood-look plank 6×36 · $</option>
              </select>
            </label>
            <label className="opt">
              <span>Tub tile</span>
              <select value={wall} onChange={(ev) => setWall(ev.target.value)}>
                <option value="cobalt">Cobalt glass 3×12 · $$$</option>
                <option value="thyme">Thyme green glass 3×12 · $$$</option>
                <option value="marine">Teal (Color Mind Marine) · ?</option>
                <option value="white">White subway 3×12 · $</option>
                <option value="white4">White subway 4×12 · $</option>
                <option value="sterling">Light gray subway 3×12 · $$</option>
                <option value="sage">Sage subway 3×12 · $$</option>
              </select>
            </label>
            <label className="opt">
              <span>Tub layout</span>
              <select value={orient + '-' + bond} onChange={(ev) => { const [o, b] = ev.target.value.split('-'); setOrient(o); setBond(b); }}>
                <option value="vertical-running">Vertical, 1/2 offset</option>
                <option value="vertical-third">Vertical, 1/3 offset</option>
                <option value="vertical-stack">Vertical, stacked</option>
                <option value="horizontal-running">Horizontal, 1/2 offset</option>
                <option value="horizontal-third">Horizontal, 1/3 offset</option>
                <option value="horizontal-stack">Horizontal, stacked</option>
              </select>
            </label>
            <label className="opt">
              <span>Backsplash</span>
              <select value={bs} onChange={(ev) => setBs(ev.target.value)}>
                <option value="set">Same as tub tile</option>
                <option value="subway">White subway</option>
                <option value="floor">Floor tile, 12"</option>
                <option value="ceramic">Solid ceramic</option>
              </select>
            </label>
            {(bs === 'set' || bs === 'subway') && (
              <div className="opt sub"><span>Height</span><div className="mini" role="group" aria-label="Backsplash height">
                {[2, 3].map((n) => <button key={n} className={rows === n ? 'on' : ''} aria-pressed={rows === n} onClick={() => setRows(n)}>{n} tiles</button>)}</div></div>
            )}
            {bs === 'ceramic' && (
              <div className="opt sub"><span>Height</span><div className="mini" role="group" aria-label="Ceramic backsplash height">
                {[4, 6].map((n) => <button key={n} className={ceramicH === n ? 'on' : ''} aria-pressed={ceramicH === n} onClick={() => setCeramicH(n)}>{n}"</button>)}</div></div>
            )}
            <label className="opt">
              <span>Wall paint</span>
              <select value={paint} onChange={(ev) => setPaint(ev.target.value)}>
                {Object.entries(PAINT_OPTS).map(([k, o]) => <option key={k} value={k}>{o.short} · {o.tier}</option>)}
              </select>
            </label>
            {SINK ? <div className="opt"><span>Sink</span><span className="fixed">{SINK.len}" × {SINK.depth}" wall-hung</span></div> : <>
            <div className="opt"><span>Vanity</span><div className="mini" role="group" aria-label="Vanity width">
              {[25, 31].map((n) => <button key={n} className={vanW === n ? 'on' : ''} aria-pressed={vanW === n} onClick={() => setVanW(n)}>{n}"</button>)}</div></div>
            <div className="opt sub"><span>Finish</span><div className="mini" role="group" aria-label="Vanity finish">
              {[['brown', 'Brown oak'], ['oak', 'Oak']].map(([k, l]) => <button key={k} className={vanFinish === k ? 'on' : ''} aria-pressed={vanFinish === k} onClick={() => setVanFinish(k)}>{l}</button>)}</div></div>
            </>}
            <div className="opt"><span>Wall base</span><div className="mini" role="group" aria-label="Wall base">
              {[['cove', 'Cove base'], ['none', 'None']].map(([k, l]) => <button key={k} className={base === k ? 'on' : ''} aria-pressed={base === k} onClick={() => setBase(k)}>{l}</button>)}</div></div>
            <p className={'clear' + (clear < 15 || L - TUBD - TOILET_Z < 15 ? ' warn' : '')}>Toilet clearance: {clear}" to {SINK ? 'sink' : 'vanity'} · {L - TUBD - TOILET_Z}" to tub (15" min)</p>
          </div>
          <div className="permalink">
            <code>#{combo}</code>
            {inClaude ? <span>This combination's link is in the address bar and Share.</span>
              : <button onClick={copyLink} aria-label="Copy a link to this combination">{copied || 'Copy link'}</button>}
            <button onClick={resetBath} disabled={isDefault} aria-label={`Reset ${B.label} to its default finishes`}>{isDefault ? 'Default finishes' : 'Reset to default'}</button>
          </div>
          <details className="fine"><summary>Notes and products</summary>
            <ul className="products">
              {[
                ['Floor', FLOOR_OPTS[floor].product],
                ['Tub walls', WALL_OPTS[wall].product],
                ['Backsplash', bs === 'ceramic' ? { name: 'solid white ceramic piece cut to fit; match the sink (ask the installer or a fabricator)', store: '', url: null }
                  : bs === 'floor' ? FLOOR_OPTS[floor].product
                  : bs === 'subway' ? WALL_OPTS.white.product : WALL_OPTS[wall].product],
                ...(base === 'cove' ? [['Wall base', BASE_PRODUCT]] : []),
                ['Wall paint', PAINT_OPTS[paint].product],
                SINK ? ['Sink', { name: `small wall-hung sink, about ${SINK.len}" × ${SINK.depth}" (not chosen yet)`, store: '', url: null }]
                  : ['Vanity', { ...VANITY_PRODUCT, name: `${VANITY_PRODUCT.name}, ${VANITY_FINISHES[vanFinish]}, ${vanW}"` }],
              ].map(([k, p]) => (
                <li key={k}><b>{k}:</b> {p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a> : p.name}{p.store ? ` (${p.store})` : ''}</li>
              ))}
            </ul>
            <p>{SINK ? `Sink is ${SINK.len}" wide, ${SINK.depth}" deep, ${SINK.z0}" from the door wall; mirror ${MIR_W}×${MIR_H}. Room size and fixture positions were measured off the floor plan; confirm on site. Basement ceiling height not checked.` : `Vanity is ${vanW}" wide, 21¾" deep, ${VAN.z0}" from the door wall. Mirror 30×36.`}{bath === 'u1' ? ' Unit 1: the toilet stays where drawn (about 49" from the door wall), so only the 25" vanity clears it by 15".' : ''}{bath !== 'owner' ? ' Room size and fixture positions measured off the floor plan; confirm on site.' : ''} Tile from the 18" tub rim to an assumed 8' ceiling. Fixture positions approximate, from the plan. Prices as listed by each store; check before ordering. Price marks in the menus: tile $ under $5/sq ft, $$ $5–10, $$$ over $10 (? = no current price); paint $$ ≈ $80–100/gallon, $$$ ≈ $130+.</p>
          </details>
        </aside>

      </div>
    </div>
  );
}

WALDEN_IMG.src = waldenUrl;
TERRAZZO_IMG.src = terrazzoUrl;
SACRA_IMGS[0].src = sacra1Url; SACRA_IMGS[1].src = sacra2Url;
[grafito1Url, grafito2Url, grafito3Url, grafito4Url].forEach((u, i) => { GRAFITO_IMGS[i].src = u; });
NOIR_IMG.src = noirUrl;
Promise.all([WALDEN_IMG, TERRAZZO_IMG, ...SACRA_IMGS, ...GRAFITO_IMGS, NOIR_IMG].map((im) => im.decode().catch(() => {})))
  .finally(() => createRoot(document.getElementById('root')).render(<App />));
