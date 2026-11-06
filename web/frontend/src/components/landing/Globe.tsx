import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Mesh } from "three";

const GLOBE_RADIUS = 1.6;
const ORBIT_RADIUS = 2.3;
const ORBIT_TILT = 0.35;

function Scene() {
  const globe = useRef<Mesh>(null);
  const satellite = useRef<Mesh>(null);

  useFrame((state, delta) => {
    if (globe.current) globe.current.rotation.y += delta * 0.06;
    if (satellite.current) {
      const t = state.clock.elapsedTime * 0.35;
      satellite.current.position.set(
        Math.cos(t) * ORBIT_RADIUS,
        Math.sin(t) * ORBIT_RADIUS * ORBIT_TILT,
        Math.sin(t) * ORBIT_RADIUS,
      );
    }
  });

  return (
    <>
      <ambientLight intensity={0.6} />
      <mesh ref={globe}>
        <sphereGeometry args={[GLOBE_RADIUS, 24, 24]} />
        <meshBasicMaterial color="#00C2A8" wireframe transparent opacity={0.35} />
      </mesh>
      <mesh ref={satellite}>
        <sphereGeometry args={[0.07, 12, 12]} />
        <meshBasicMaterial color="#F5F5F5" />
      </mesh>
    </>
  );
}

/** The hero's ambient 3D scene. Lazy-loaded only — see Hero.tsx. */
export default function Globe() {
  return (
    <Canvas
      className="hero-globe"
      camera={{ position: [0, 0, 6], fov: 45 }}
      dpr={[1, 1.5]}
      aria-hidden="true"
    >
      <Scene />
    </Canvas>
  );
}
