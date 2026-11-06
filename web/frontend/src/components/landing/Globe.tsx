import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { AdditiveBlending, type Group, type Mesh } from "three";

const GLOBE_RADIUS = 2.1;
const ORBIT_RADIUS = 3.1;
const ORBIT_TILT = 0.3;

function Scene() {
  const group = useRef<Group>(null);
  const globe = useRef<Mesh>(null);
  const satellite = useRef<Mesh>(null);

  useFrame((state, delta) => {
    if (globe.current) globe.current.rotation.y += delta * 0.07;
    if (satellite.current) {
      const t = state.clock.elapsedTime * 0.3;
      satellite.current.position.set(
        Math.cos(t) * ORBIT_RADIUS,
        Math.sin(t) * ORBIT_RADIUS * ORBIT_TILT,
        Math.sin(t) * ORBIT_RADIUS,
      );
    }
  });

  return (
    // Anchored low so the planet reads as rising from the bottom edge of the hero,
    // not floating centered in empty space.
    <group ref={group} position={[0, -1.3, 0]}>
      <mesh>
        <sphereGeometry args={[GLOBE_RADIUS * 1.12, 32, 32]} />
        <meshBasicMaterial color="#00C2A8" transparent opacity={0.08} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh ref={globe}>
        <sphereGeometry args={[GLOBE_RADIUS, 36, 36]} />
        <meshBasicMaterial color="#00C2A8" wireframe transparent opacity={0.45} />
      </mesh>
      <mesh ref={satellite}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color="#F5F5F5" />
      </mesh>
    </group>
  );
}

/** The hero's ambient 3D scene. Lazy-loaded only — see Hero.tsx. Fills whatever
 * element it's mounted in; the caller controls sizing/positioning via CSS on
 * that wrapper, not on the Canvas itself (R3F sets its own inline position on
 * the Canvas's root div, which would otherwise fight an outer absolute layout). */
export default function Globe() {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 50 }} dpr={[1, 1.5]} aria-hidden="true">
      <Scene />
    </Canvas>
  );
}
