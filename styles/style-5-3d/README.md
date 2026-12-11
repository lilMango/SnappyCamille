# Style 5: characters + Tokyo buildings (Koyo Planet #6)

Built on Style 4 (`../style-4-3d`). New shots: `chars` (turnaround), `portrait` (close-up in the alley), `alley` (back street), plus the rebuilt `tokyo` crossing and a `face` close-up check.

```sh
cd src && bun install three@0.169.0 vite@5 && bunx vite --port 1353
# open http://localhost:1353/?scene=chars|portrait|alley|tokyo|face
```

- `people.js` `person5()`: sculpted head (`faceDeform`: jaw, nose, brow, eye sockets, cheekbones, lips, chin), eyes (sclera, iris texture, cornea, lids, lash line), skin texture painted in sphere UV space (blush, lips, brows, socket shading, stubble), hair shell with a hairline alpha mask plus bun/fringe/strands, strand hair material with sheen and anisotropy, ears; trench or bomber garment from a lathe profile with collar, lapels, placket, buttons, belt, pockets, hem band; jointed arms and legs, hands with fingers, sneakers with laces, scarf, crossbody bag, umbrella with ribs. Skin textures are cached per look.
- `city.js` `buildCity(specs)`: facade tiles (4 bays x 6 floors) for tile / concrete / glass / apartment types with varied interiors (off, home with curtains, office, blinds, TV), recess normals and glass roughness; ledges, glass fins, balconies with rails and AC units, podium shopfronts (`shopStyle: 'store' | 'izakaya'`), awnings, stacked tenant-sign columns (instanced HDR sign faces), drainpipes, rooftop penthouse, tank, antenna, AC grid, parapet. Small parts are merged per material.
