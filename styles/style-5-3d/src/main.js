import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { GradeShader, updateTranslucency, RaysPass } from './lib.js';

const name = new URLSearchParams(location.search).get('scene') || 'torii';
const W = innerWidth, H = innerHeight, DPR = devicePixelRatio;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(DPR);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 30000);
const mod = await import(`./scenes/${name}.js`);
const cfg = (await mod.build({ THREE, renderer, scene, camera, W, H, DPR })) || {};
renderer.toneMappingExposure = cfg.exposure ?? 1;
if (cfg.toneMapping === 'agx') renderer.toneMapping = THREE.AgXToneMapping;
if (cfg.toneMapping === 'neutral') renderer.toneMapping = THREE.NeutralToneMapping;
camera.updateMatrixWorld();

const composer = new EffectComposer(renderer);
composer.setPixelRatio(DPR);
composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
if (cfg.ao) {
  const gtao = new GTAOPass(scene, camera, W * DPR, H * DPR);
  gtao.output = GTAOPass.OUTPUT.Default;
  gtao.blendIntensity = cfg.ao.intensity ?? 1;
  gtao.updateGtaoMaterial({ radius: cfg.ao.radius ?? 0.5, distanceExponent: 1, thickness: cfg.ao.thickness ?? 1, scale: 1, samples: 16, distanceFallOff: 1 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 16 });
  const ov = gtao.overrideVisibility.bind(gtao);
  gtao.overrideVisibility = function () {
    ov();
    this.scene.traverse((o) => { if (o.userData.noAO || (o.material && o.material.transparent)) o.visible = false; });
  };
  composer.addPass(gtao);
}
if (cfg.rays) composer.addPass(new RaysPass(scene, camera, cfg.rays.sunDir ?? cfg.sunDir, cfg.rays));
if (cfg.bokeh) composer.addPass(new BokehPass(scene, camera, cfg.bokeh));
const b = cfg.bloom ?? {};
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), b.strength ?? 0.5, b.radius ?? 0.55, b.threshold ?? 0.9));
composer.addPass(new OutputPass());
const grade = new ShaderPass(GradeShader);
grade.uniforms.uAspect.value = W / H;
for (const [k, v] of Object.entries(cfg.grade ?? {})) {
  if (v && v.isVector3) grade.uniforms[k].value.copy(v);
  else grade.uniforms[k].value = v;
}
composer.addPass(grade);

const clock = new THREE.Clock();
let frame = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  cfg.update?.(t, dt);
  if (cfg.sunDir) updateTranslucency(camera, cfg.sunDir);
  grade.uniforms.uTime.value = t * 0.0; // static grain for stills
  composer.render(dt);
  if (++frame === (cfg.readyFrames ?? 20)) window.__ready = true;
  requestAnimationFrame(loop);
}
loop();
window.__info = () => renderer.info.render;
