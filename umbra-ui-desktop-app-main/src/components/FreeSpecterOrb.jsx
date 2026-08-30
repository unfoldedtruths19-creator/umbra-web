import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Float, Sparkles } from '@react-three/drei';
import * as THREE from 'three';

/**
 * FreeSpecterOrb — a raymarched spectral orb wrapped in shifting smoke.
 *
 * Built with @react-three/fiber + @react-three/drei:
 *  - a custom ShaderMaterial displaces a sphere with animated 3D fbm noise
 *    ("shifting smoke" deformation) in the vertex shader,
 *  - the fragment shader paints a cyan→violet spectral gradient with a
 *    fresnel rim and an additive outer glow,
 *  - drei <Sparkles> adds drifting smoke motes,
 *  - a spring-driven bounce animates the whole orb whenever the agent
 *    "talks" — pass `talking` as a prop, or dispatch
 *    `window.dispatchEvent(new CustomEvent('umbra:agent-talk'))` and the
 *    orb listens on its own.
 *
 * Renders on a dark background; the canvas itself is transparent.
 */

const ORB_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uBounce;
  uniform float uTalk;

  varying vec3 vNormal;
  varying vec3 vPos;
  varying float vDisp;

  // --- 3D value noise + fbm -------------------------------------
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p *= 2.03;
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    // animated smoke displacement along the normal
    vec3 p = position;
    float n = fbm(p * 1.7 + vec3(uTime * 0.12, -uTime * 0.1, uTime * 0.06));
    float disp = (n - 0.5) * 0.42;
    p += normal * disp;

    // gentle breathing + talk-driven swell
    float swell = 1.0 + 0.03 * sin(uTime * 1.6) + 0.05 * uTalk;
    p *= swell;

    // bounce is applied to the whole mesh via uBounce in JS instead
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vPos = mv.xyz;
    vDisp = disp;
    gl_Position = projectionMatrix * mv;
  }
`;

const ORB_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uTalk;

  varying vec3 vNormal;
  varying vec3 vPos;
  varying float vDisp;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(0,1,1)), f.x),
          mix(hash(i + vec3(1,0,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(-vPos);

    // spectral gradient: cyan (bottom) → violet (top), plus smoke variation
    float t = clamp(N.y * 0.5 + 0.5 + vDisp * 1.2, 0.0, 1.0);
    vec3 cyan = vec3(0.0, 0.83, 1.0);
    vec3 violet = vec3(0.48, 0.38, 1.0);
    vec3 col = mix(cyan, violet, t);

    // fresnel rim
    float fres = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
    col += vec3(0.55, 0.55, 1.0) * fres * 0.9;

    // shifting smoke bands on the surface
    float smoke = noise(N * 6.0 + vec3(uTime * 0.25, 0.0, uTime * 0.18));
    col = mix(col, violet, smoke * 0.22);

    // talk-driven brightness pulse
    float bright = 0.82 + 0.5 * uTalk + 0.18 * fres;
    col *= bright;

    // additive outer glow
    float rim = pow(fres, 3.0);
    gl_FragColor = vec4(col * 1.15, 0.85 + 0.35 * fres);
    gl_FragColor.rgb += vec3(0.0, 0.35, 0.55) * rim * 0.8;
  }
`;

function useTalk() {
  // Spring state for the bounce; driven by the `talking` prop and any
  // window 'umbra:agent-talk' events.
  const spring = useRef({ y: 0, vel: 0, energy: 0 });
  const ref = useRef(null);

  useEffect(() => {
    const onTalk = () => {
      spring.current.vel += 0.16;
      spring.current.energy = Math.min(1, spring.current.energy + 0.55);
    };
    window.addEventListener('umbra:agent-talk', onTalk);
    return () => window.removeEventListener('umbra:agent-talk', onTalk);
  }, []);

  useFrame((_, delta) => {
    const s = spring.current;
    const dt = Math.min(0.05, delta);
    s.vel += (-s.y * 55 - s.vel * 7) * dt;
    s.y += s.vel * dt;
    s.energy *= Math.pow(0.03, dt);
    if (ref.current) {
      ref.current.position.y = s.y * 0.5;
      const m = ref.current.material;
      m.uniforms.uBounce.value = s.y;
      m.uniforms.uTalk.value = s.energy;
    }
  });

  return { ref, spring };
}

function SpectralMesh() {
  const { ref } = useTalk();

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uBounce: { value: 0 },
      uTalk: { value: 0 },
    }),
    []
  );

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <mesh ref={ref}>
      <icosahedronGeometry args={[1, 48]} />
      <shaderMaterial
        vertexShader={ORB_VERT}
        fragmentShader={ORB_FRAG}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}

export default function FreeSpecterOrb({ size = 220, talking = false, className = '' }) {
  const talkingRef = useRef(talking);
  talkingRef.current = talking;

  // Bounce while `talking` is true (kept alive by the spring when it flips).
  useEffect(() => {
    if (talking) {
      window.dispatchEvent(new CustomEvent('umbra:agent-talk'));
    }
  }, [talking]);

  return (
    <div className={className} style={{ width: size, height: size, position: 'relative' }}>
      <Canvas
        camera={{ position: [0, 0, 3.2], fov: 45 }}
        gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
        dpr={[1, 2]}
      >
        <Float speed={1.6} rotationIntensity={0.35} floatIntensity={0.6}>
          <SpectralMesh />
        </Float>
        <Sparkles count={36} scale={3.2} size={2.4} speed={0.4} color="#7bd8ff" opacity={0.55} />
      </Canvas>
      {/* soft CSS halo so it reads beautifully on a dark background */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: '-18%',
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(0,212,255,0.18) 0%, rgba(123,97,255,0.10) 45%, transparent 70%)',
          filter: 'blur(6px)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
