import type { MotionValue } from "framer-motion";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BackSide, TextureLoader, type Group, type Mesh, type Points } from "three";
import earthUrl from "../../assets/landing/earth-day.jpg";

const GLOBE_RADIUS = 2.1;
const ORBIT_RADIUS = 3.1;
const ORBIT_TILT = 0.3;
const STAR_COUNT = 1800;
// How much extra rotation scrolling through the hero adds, on top of the
// globe's own continuous ambient spin -- the "moves as you scroll" part.
const SCROLL_ROTATION_RANGE = Math.PI * 0.9;

// Classic view-angle (Fresnel) atmosphere rim glow: brightest at the grazing
// edge of the sphere, fading toward the center, rendered on the sphere's
// inside (BackSide) with additive blending so it only ever adds light.
const ATMOSPHERE_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const ATMOSPHERE_FRAGMENT = /* glsl */ `
  varying vec3 vNormal;
  void main() {
    float intensity = pow(0.65 - dot(vNormal, vec3(0.0, 0.0, 1.0)), 3.2);
    gl_FragColor = vec4(0.35, 0.65, 1.0, 1.0) * intensity;
  }
`;

function Starfield() {
  const positions = useMemo(() => {
    const arr = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const r = 30 + Math.random() * 25;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      arr[i * 3 + 2] = r * Math.cos(phi);
    }
    return arr;
  }, []);
  const points = useRef<Points>(null);

  useFrame((_state, delta) => {
    if (points.current) points.current.rotation.y += delta * 0.003;
  });

  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial size={0.07} color="#ffffff" sizeAttenuation transparent opacity={0.85} />
    </points>
  );
}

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
    <>
      <Starfield />
      {/* Anchored low so the planet reads as rising from the bottom edge of the
          hero, not floating centered in empty space. `group`'s own rotation is
          the scroll-driven part; `earth`/`clouds` spin continuously inside it. */}
      <group position={[0, -1.3, 0]}>
        <group ref={group}>
          <mesh ref={earth}>
            <sphereGeometry args={[GLOBE_RADIUS, 48, 48]} />
            <meshStandardMaterial map={earthMap} roughness={0.9} metalness={0} />
          </mesh>
          <mesh scale={1.22}>
            <sphereGeometry args={[GLOBE_RADIUS, 48, 48]} />
            <shaderMaterial
              vertexShader={ATMOSPHERE_VERTEX}
              fragmentShader={ATMOSPHERE_FRAGMENT}
              blending={AdditiveBlending}
              side={BackSide}
              transparent
            />
          </mesh>
        </group>
        <mesh ref={satellite}>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshBasicMaterial color="#F5F5F5" />
        </mesh>
      </group>
    </>
  );
}

/** The hero's ambient 3D scene. Lazy-loaded only -- see Hero.tsx. Fills whatever
 * element it's mounted in; the caller controls sizing/positioning via CSS on
 * that wrapper, not on the Canvas itself (R3F sets its own inline position on
 * the Canvas's root div, which would otherwise fight an outer absolute layout). */
export default function Globe({ scrollProgress }: { scrollProgress?: MotionValue<number> }) {
  return (
    <Canvas camera={{ position: [0, 0, 6], fov: 50 }} dpr={[1, 1.5]} aria-hidden="true">
      <ambientLight intensity={0.35} />
      <directionalLight position={[5, 2, 5]} intensity={2.6} />
      <Scene scrollProgress={scrollProgress} />
    </Canvas>
  );
}
