# Koyo Planet characters (MakeHuman / MPFB, Blender 5.3)

Realistic, rigged characters made in Blender with the MPFB add-on (MakeHuman), exported as glTF for three.js.

| File | What |
|---|---|
| `her.glb`, `him.glb` | Rigged characters (53-bone "game_engine" skeleton: pelvis, spine_01..03, thigh/calf/foot, upperarm/lowerarm/hand + fingers, neck_01, head). 1024 px JPEG textures; about 10 MB and 8 MB. |
| `her.json`, `him.json` | The recipe: body shape (gender, age, height, proportions, ancestry mix), skin, eyes, brows, lashes, hair, clothes, rig, plus `offsets` (push layered garments apart) and `trim` (cut hidden inner sleeves). |
| `chargen.py` | Builds a character from a recipe. `~/Applications/Blender.app/Contents/MacOS/Blender --background --python chargen.py -- her.json out/` writes `.blend`, `.glb` and preview renders. |
| `mh.js` | three.js loader: opaque depth-correct materials (Blender exports some as blended), cut-outs for hair, lashes and eye surfaces, colour tints per garment (`HER_TINTS`, `HIM_TINTS`), `pose()` bone offsets, `SIT` pose, `seatAt()`. |

Bone axes found by test: seated = `thigh_* x -1.45`, `calf_* x +1.5`; relaxed arms = `upperarm_l z -0.5`, `upperarm_r z +0.5`.

Setup on the Mac mini: MPFB 2.0.18 from extensions.blender.org (`Blender --online-mode -c extension install --sync --enable mpfb`); asset packs from static.makehumancommunity.org (mirror files2.makehumancommunity.org) loaded with `bpy.ops.mpfb.load_pack`.

See `CREDITS.md` for asset licenses.
