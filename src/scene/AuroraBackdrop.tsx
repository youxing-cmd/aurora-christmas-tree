import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

const auroraVertexShader = `
  varying vec3 vDir;

  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const auroraFragmentShader = `
  uniform float uTime;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyHorizon;
  uniform vec3 uAuroraPrimary;
  uniform vec3 uAuroraSecondary;
  uniform float uIntensity;
  varying vec3 vDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.58;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 2; i++) {
      v += amp * noise(p);
      p = rot * p * 2.05 + vec2(1.7, 9.2);
      amp *= 0.45;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float elev = clamp(dir.y, -0.2, 1.0);
    float skyFactor = smoothstep(-0.04, 0.55, elev);
    vec3 col = mix(uSkyHorizon, uSkyTop, skyFactor);

    // Seamless 360-degree polar curtains using continuous sphere directions (no atan seam)
    vec2 horiz = dir.xz / max(0.25, length(dir.xz));
    vec2 p1 = horiz * 2.1 + vec2(uTime * 0.045, elev * 2.4 - uTime * 0.025);
    float warp1 = fbm(p1);
    float bandA = smoothstep(0.42, 0.82, fbm(horiz * 1.85 + vec2(warp1 * 1.35, elev * 1.2 + 0.4)));
    float raysA = 0.55 + 0.45 * sin(dot(horiz, vec2(11.0, -7.0)) + warp1 * 8.5 + uTime * 0.45);
    float verticalMaskA = smoothstep(0.05, 0.22, elev) * (1.0 - smoothstep(0.38, 0.72, elev));
    float auroraMaskA = bandA * raysA * verticalMaskA;

    vec2 p2 = horiz * 2.5 + vec2(-uTime * 0.035 + 3.1, elev * 2.1 + uTime * 0.02);
    float warp2 = fbm(p2);
    float bandB = smoothstep(0.46, 0.85, fbm(horiz * 2.05 + vec2(-warp2 * 1.25, elev * 1.35 + 1.2)));
    float raysB = 0.6 + 0.4 * cos(dot(horiz, vec2(-9.0, 12.0)) - warp2 * 7.0 + uTime * 0.38);
    float verticalMaskB = smoothstep(0.12, 0.30, elev) * (1.0 - smoothstep(0.44, 0.78, elev));
    float auroraMaskB = bandB * raysB * verticalMaskB;

    vec3 auroraColor =
      uAuroraPrimary * auroraMaskA * 0.85 +
      uAuroraSecondary * auroraMaskB * 0.72;

    // Subtle emerald-to-magenta edge blending inside each curtain
    float colorShift = smoothstep(0.14, 0.45, elev);
    auroraColor += mix(uAuroraPrimary, uAuroraSecondary, colorShift) * (auroraMaskA * auroraMaskB) * 0.55;

    // Seamless background stars embedded in upper dome
    vec2 starGrid = vec2(horiz.x * 38.0 + horiz.y * 24.0, elev * 75.0);
    float starHash = hash21(floor(starGrid));
    float starDist = length(fract(starGrid) - 0.5);
    float starDot = step(0.985, starHash) * smoothstep(0.28, 0.03, starDist) * smoothstep(0.03, 0.16, elev);
    float starTwinkle = 0.55 + 0.45 * sin(uTime * 1.8 + starHash * 40.0);

    col += auroraColor * uIntensity;
    col += vec3(0.88, 0.94, 1.0) * starDot * starTwinkle * 0.85;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export default function AuroraBackdrop({
  skyTop,
  skyHorizon,
  auroraPrimary,
  auroraSecondary,
  reveal = 1,
}: {
  skyTop: string;
  skyHorizon: string;
  auroraPrimary: string;
  auroraSecondary: string;
  reveal?: number;
}) {
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSkyTop: { value: new THREE.Color() },
      uSkyHorizon: { value: new THREE.Color() },
      uAuroraPrimary: { value: new THREE.Color() },
      uAuroraSecondary: { value: new THREE.Color() },
      uIntensity: { value: 1 },
    }),
    [],
  );

  useEffect(() => {
    uniforms.uSkyTop.value.set(skyTop);
    uniforms.uSkyHorizon.value.set(skyHorizon);
    uniforms.uAuroraPrimary.value.set(auroraPrimary);
    uniforms.uAuroraSecondary.value.set(auroraSecondary);
    uniforms.uIntensity.value = 0.7 + reveal * 0.35;
  }, [skyTop, skyHorizon, auroraPrimary, auroraSecondary, reveal, uniforms]);

  useFrame((state) => {
    uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <mesh scale={[180, 180, 180]} frustumCulled={false}>
      <sphereGeometry args={[1, 32, 20]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={auroraVertexShader}
        fragmentShader={auroraFragmentShader}
        side={THREE.BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}
