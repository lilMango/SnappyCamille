# Style 4: detailed, real-time 3D (Koyo Planet #6)

Built on Style 3 (`../style-3-3d`). Same six shots, three.js r169.

```sh
cd src && bun install three@0.169.0 vite@5 && bunx vite --port 1352
# open http://localhost:1352/?scene=tokyo|torii|kyoto|volcano|ginkgo|macro
```

New over Style 3:
- `lib.js` `branchTree()`: trees grown recursively (bent, tapered limb segments; styles maple, ginkgo, willow, conifer; `leafFrom` puts leaves on inner branches too, `trunkFrac` sets where branching starts). `treeMesh()` merges every limb into one draw call.
- `lib.js` `RaysPass`: screen-space crepuscular rays. Renders an occlusion image (geometry black, alpha-cut leaves kept, a sky dome brightening toward the sun, the sun disc), radially blurs it from the sun's screen position, adds it over the frame. Options: `intensity`, `glow`, `base`, `wide`, `power`, `density`, `decay`, `weight`, `sunSize`. Objects with `userData.noRays` are skipped; `userData.raySource` objects glow.
- Shared props: `carModel()`, `bicycle()`, `ferns()`.
- Scenes: shop fronts, guardrails, lane markings, taxi, splash rings (Tokyo); grown maples, cedars, shimenawa + shide, ferns, rays (torii); lantern string, branch-tip willow, grown maples, pots, bikes (Kyoto); lake torii, rowboat, birds, corner maple (volcano); grown ginkgos, side road, parked cars, rays (ginkgo); rays (macro).
