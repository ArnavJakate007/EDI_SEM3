import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending, BackSide, PointsMaterial, TextureLoader, type Group, type Mesh, type Points,
} from "three";
import earthUrl from "../../assets/landing/earth-day.jpg";

gsap.registerPlugin(ScrollTrigger);

const GLOBE_RADIUS = 2.7;
const ORBIT_RADIUS = 3.75;
const ORBIT_TILT = 0.3;
const STAR_COUNT = 1800;
const CAMERA_START_Z = 5.1;
const CAMERA_END_Z = 3.6;

// Classic view-angle (Fresnel) atmosphere rim glow: brightest at the grazing
// edge of the sphere, fading toward the center, rendered on the sphere's
// inside (BackSide) with additive blending so it only ever adds light.
// Colour matches the Hero / "Deep Space" zone accent, #83B7FF.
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
    gl_FragColor = vec4(0.514, 0.718, 1.0, 1.0) * intensity;
  }
`;

function Starfield({ materialRef }: { materialRef: React.RefObject<PointsMaterial | null> }) {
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
      <pointsMaterial
        ref={materialRef}
        size={0.07}
        color="#ffffff"
        sizeAttenuation
        transparent
        opacity={0}
      />
    </points>
  );
}

function Scene({ heroRef }: { heroRef: React.RefObject<HTMLElement | null> }) {
  const earthMap = useLoader(TextureLoader, earthUrl);
  const { camera } = useThree();
  const planet = useRef<Group>(null); // earth + atmosphere: entrance scale lives here
  const earth = useRef<Mesh>(null); // continuous ambient rotation lives here
  const satellite = useRef<Group>(null); // orbit position + entrance scale
  const starsMaterial = useRef<PointsMaterial>(null);

  useFrame((state, delta) => {
    if (earth.current) earth.current.rotation.y += delta * 0.025;
    if (satellite.current) {
      const t = state.clock.elapsedTime * 0.3;
      satellite.current.position.set(
        Math.cos(t) * ORBIT_RADIUS,
        Math.sin(t) * ORBIT_RADIUS * ORBIT_TILT,
        Math.sin(t) * ORBIT_RADIUS,
      );
    }
  });

  // Entrance choreography (plays once on mount) + scroll-driven camera dolly.
  // GSAP/ScrollTrigger owns this; Framer Motion (in Hero.tsx) separately owns
  // the DOM text fade -- the two never animate the same property.
  useEffect(() => {
    camera.position.set(0, 0, CAMERA_START_Z);
    if (planet.current) planet.current.scale.setScalar(0.001);
    if (satellite.current) satellite.current.scale.setScalar(0);

    const tl = gsap.timeline({ defaults: { ease: "power2.out" } });
    if (starsMaterial.current) tl.to(starsMaterial.current, { opacity: 0.85, duration: 1.2 }, 0);
    if (planet.current) tl.to(planet.current.scale, { x: 1, y: 1, z: 1, duration: 1.4 }, 0.25);
    if (satellite.current) tl.to(satellite.current.scale, { x: 1, y: 1, z: 1, duration: 0.6 }, 1.2);

    const trigger = heroRef.current
      ? ScrollTrigger.create({
        trigger: heroRef.current,
        start: "top top",
        end: "bottom top",
        scrub: 0.6,
        onUpdate: (self) => {
          camera.position.z = CAMERA_START_Z + (CAMERA_END_Z - CAMERA_START_Z) * self.progress;
        },
      })
      : null;

    return () => {
      tl.kill();
      trigger?.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <Starfield materialRef={starsMaterial} />
      {/* Anchored low enough to clear the text column but high enough that the
          planet dominates the frame -- not a thin cropped strip at the bottom. */}
      <group position={[0, -0.7, 0]}>
        <group ref={planet}>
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
        <group ref={satellite}>
          <mesh>
            <sphereGeometry args={[0.09, 12, 12]} />
            <meshBasicMaterial color="#F5F5F5" />
          </mesh>
        </group>
      </group>
    </>
  );
}

/** The hero's ambient 3D scene. Lazy-loaded only -- see Hero.tsx. Fills whatever
 * element it's mounted in; the caller controls sizing/positioning via CSS on
 * that wrapper, not on the Canvas itself (R3F sets its own inline position on
 * the Canvas's root div, which would otherwise fight an outer absolute layout). */
export default function Globe({ heroRef }: { heroRef: React.RefObject<HTMLElement | null> }) {
  return (
    <Canvas camera={{ position: [0, 0, CAMERA_START_Z], fov: 50 }} dpr={[1, 1.5]} aria-hidden="true">
      <ambientLight intensity={0.35} />
      <directionalLight position={[5, 2, 5]} intensity={2.6} />
      <Scene heroRef={heroRef} />
    </Canvas>
  );
}
