import type { MotionValue } from "framer-motion";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { useRef } from "react";
import { BackSide, TextureLoader, type Group, type Mesh } from "three";
import earthUrl from "../../assets/landing/earth-day.jpg";

const GLOBE_RADIUS = 2.1;
const ORBIT_RADIUS = 3.1;
const ORBIT_TILT = 0.3;
// How much extra rotation scrolling through the hero adds, on top of the
// globe's own continuous ambient spin -- the "moves as you scroll" part.
const SCROLL_ROTATION_RANGE = Math.PI * 0.9;

function Scene({ scrollProgress }: { scrollProgress?: MotionValue<number> }) {
  const earthMap = useLoader(TextureLoader, earthUrl);
  const group = useRef<Group>(null);
  const earth = useRef<Mesh>(null);
  const satellite = useRef<Mesh>(null);

  useFrame((state, delta) => {
    const scrollSpin = (scrollProgress?.get() ?? 0) * SCROLL_ROTATION_RANGE;
    if (earth.current) earth.current.rotation.y += delta * 0.06;
    if (group.current) group.current.rotation.y = scrollSpin;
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
    // Anchored low so the planet reads as rising from the bottom edge of the
    // hero, not floating centered in empty space. `group`'s own rotation is
    // the scroll-driven part; `earth`/`clouds` spin continuously inside it.
    <group position={[0, -1.3, 0]}>
      <group ref={group}>
        <mesh ref={earth}>
          <sphereGeometry args={[GLOBE_RADIUS, 48, 48]} />
          <meshStandardMaterial map={earthMap} roughness={0.9} metalness={0} />
        </mesh>
        <mesh scale={1.18}>
          <sphereGeometry args={[GLOBE_RADIUS, 32, 32]} />
          <meshBasicMaterial color="#4da8ff" transparent opacity={0.18} side={BackSide} />
        </mesh>
      </group>
      <mesh ref={satellite}>
        <sphereGeometry args={[0.09, 12, 12]} />
        <meshBasicMaterial color="#F5F5F5" />
      </mesh>
    </group>
  );
}

/** The hero's ambient 3D scene. Lazy-loaded only -- see Hero.tsx. Fills whatever
 * element it's mounted in; the caller controls sizing/positioning via CSS on
 * that wrapper, not on the Canvas itself (R3F sets its own inline position on
 * the Canvas's root div, which would otherwise fight an outer absolute layout). */
export default function Globe({ scrollProgress }: { scrollProgress?: MotionValue<number> }) {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 50 }} dpr={[1, 1.5]} aria-hidden="true">
      <ambientLight intensity={0.5} />
      <directionalLight position={[5, 2, 5]} intensity={2.2} />
      <Scene scrollProgress={scrollProgress} />
    </Canvas>
  );
}
