// Dev-only turntable for the two characters (not part of the build: Vite only
// builds index.html). Open http://localhost:1339/lanikai/face-lab.html
// ?cam=front|close-her|close-him|side  sets the view.
import React, { useMemo } from 'react';
import ReactDOM from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import Character from '../src/components/Character';
import BoyCharacter from '../src/components/BoyCharacter';

const VIEWS = {
  front: { pos: [0, 1.5, 4.2], target: [0, 1.2, 0] },
  'close-her': { pos: [-0.6, 1.65, 1.2], target: [-0.6, 1.62, 0] },
  'close-him': { pos: [0.6, 1.67, 1.2], target: [0.6, 1.64, 0] },
  side: { pos: [3, 1.6, 2.2], target: [0, 1.4, 0] },
};

function Lab() {
  const view = VIEWS[new URLSearchParams(location.search).get('cam')] ?? VIEWS.front;
  const motion = useMemo(() => ({ speed: 0, swim: 0 }), []);
  return (
    <Canvas camera={{ position: view.pos, fov: 40 }} gl={{ preserveDrawingBuffer: true }}>
      <color attach="background" args={['#9fd3f5']} />
      <hemisphereLight args={['#ffffff', '#88aa77', 0.9]} />
      <directionalLight position={[2, 5, 4]} intensity={1.6} />
      <group position={[-0.6, 0, 0]}>
        <Character />
      </group>
      <group position={[0.6, 0, 0]}>
        <BoyCharacter motion={motion} />
      </group>
      <OrbitControls target={view.target} />
    </Canvas>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<Lab />);
