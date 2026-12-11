# Style 2: hyperreal, real-time 3D (Koyo Planet #6)

Six live three.js renders (r169) used as the look reference for Style 2. `frames/` has the 2560×1440 stills; `src/` renders them.

```sh
cd src && bun install three@0.169.0 vite@5 && bunx vite --port 1350
# open http://localhost:1350/?scene=tokyo|torii|kyoto|volcano|ginkgo|macro
```

- `main.js`: renderer (ACES tone mapping, PCF soft shadows) and post: RenderPass → optional BokehPass → UnrealBloomPass → OutputPass → grade (saturation, contrast, split tone, vignette, grain, slight chromatic aberration).
- `lib.js`: noise, canvas textures (leaf alpha, water normals), instanced leaves with a backlit-translucency shader tweak, simple trees, blob trees, adult-proportion figures, the grade shader.
- `scenes/*.js`: one file per shot.

Techniques worth porting to the game: physical `Sky`, `FogExp2`, bloom, the leaf translucency, `Reflector` under a semi-transparent rippled layer for wet streets and calm water, instanced leaf canopies and litter. Phones need smaller shadow maps, fewer leaves, half-res reflections and lighter post.
