# Style 3: realistic, real-time 3D (Koyo Planet #6)

Built on Style 2 (`../style-2-3d`). Same six shots, rendered live in three.js r169.

```sh
cd src && bun install three@0.169.0 vite@5 && bunx vite --port 1351
# open http://localhost:1351/?scene=tokyo|torii|kyoto|volcano|ginkgo|macro
```

New over Style 2:
- `main.js`: AgX tone mapping option, GTAO ambient occlusion (patched to skip alpha-cut leaves, grass and transparent layers, which would otherwise darken as squares).
- `lib.js`: tileable periodic noise and Voronoi, `pbrMaps()` (color + normal + roughness from one field function) with recipes for asphalt, cobble, gravel, setts, wood, bark, plaster, lacquer, stone, knit, forest floor; `envFrom()` (PMREM image-based light from any scene); `person()` (lathe-shaped coats, jointed limbs, hair, fabric sheen, umbrellas with ribs, bags); instanced `grass()`; crossed-card `forestCards()`; `rockGeo()`.
- Scenes: power lines, vending machines, cars (Tokyo); fox guardians, stone lanterns, gravel, grass, rocks (torii); instanced roof tiles, lattice slats, stone-block walls, willow (Kyoto); susuki, shore rocks, tree cards, cap cloud (volcano); window facades, benches, bicycles, hedges (ginkgo); vein normals and droplets (macro).

Gotcha: with `scene.environment` set, three ignores a material's `envMapIntensity` unless the material has its own `envMap` (see the Tokyo asphalt).
