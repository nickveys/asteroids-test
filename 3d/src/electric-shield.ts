import * as THREE from 'three';
import { COLOR, POWERUP, SHIP } from '../../shared/game/constants.js';

/**
 * Electric-border style shield: a ring of noise-displaced current strands
 * with a hot white core, travelling pulses and a soft glow, adapted from the
 * React Bits Electric Border look (gradient-noise strands along a perimeter).
 */

const BAND = 16; // half-width of the rendered ring band around the shield radius
const SEGMENTS = 128;

export interface ElectricShieldParams {
  speed: number;
  chaos: number;
  intensity: number;
  seed: number;
}

export function electricShieldParams(layer: number): ElectricShieldParams {
  return {
    speed: 1 - layer * 0.15,
    chaos: 0.85 + layer * 0.25,
    intensity: 1 - layer * 0.25,
    seed: layer * 7.13 + 1.7,
  };
}

const VERTEX = /* glsl */ `
varying vec2 vPos;
void main() {
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform float uTime;
uniform float uRadius;
uniform float uIntensity;
uniform float uSpeed;
uniform float uChaos;
uniform float uSeed;
uniform vec3 uColor;
uniform vec3 uGlowColor;
varying vec2 vPos;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y) * 2.0 - 1.0;
}

float angDist(float a, float b) {
  float d = abs(mod(a - b, 6.2831853));
  return min(d, 6.2831853 - d);
}

void main() {
  float r = length(vPos);
  float angle = atan(vPos.y, vPos.x);
  vec2 dir = vec2(cos(angle), sin(angle));
  float t = uTime * uSpeed;

  // Two travelling pulses brighten and agitate the ring as they pass.
  float pulse0 = fract(t * 0.18 + uSeed * 0.37) * 6.2831853;
  float pulse1 = fract(t * 0.13 + uSeed * 0.37 + 0.5) * 6.2831853;
  float heat = exp(-pow(angDist(angle, pulse0) / 0.35, 2.0))
             + 0.7 * exp(-pow(angDist(angle, pulse1) / 0.3, 2.0));
  heat = min(heat, 1.2);

  vec3 light = vec3(0.0);
  float energy = 0.0;

  // Faint base halo so the ring reads as a shield, not just sparks.
  float halo = exp(-abs(r - uRadius) / 7.0) * 0.10;
  light += uGlowColor * halo;
  energy += halo;

  float amps[3];
  float widths[3];
  amps[0] = 7.0 * uChaos;
  amps[1] = 4.5 * uChaos;
  amps[2] = 3.0 * uChaos;
  widths[0] = 1.6;
  widths[1] = 1.2;
  widths[2] = 0.9;

  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float lead = i == 0 ? 1.0 : 0.0;
    // Sample noise on the unit circle so strands wrap seamlessly.
    float n1 = vnoise(dir * 2.5 + vec2(t * 0.7, t * 1.9 + uSeed + fi * 3.1));
    float n2 = vnoise(dir * 6.0 + vec2(t * 2.3, t * 4.6 + fi * 1.7));
    float n3 = vnoise(dir * 14.0 + vec2(t * 6.8, fi * 0.9));
    float offset = (n1 * 0.65 + n2 * 0.35) * amps[i] * (1.0 + heat * 0.3)
                 + n3 * 1.2 * uChaos * (1.0 + heat * 0.3);
    float across = r - uRadius - offset;
    float w = widths[i] * (0.7 + 0.3 * n2);
    float glow = exp(-across * across / (2.0 * w * w))
               + 0.5 * exp(-abs(across) / (w * 2.5));
    float vis = mix(0.45 + 0.55 * (0.5 + 0.5 * vnoise(dir * 3.0 + vec2(t * 0.5, uSeed + fi * 3.7))), 1.0, lead);
    float spark = 1.0 - 0.25 * (0.5 + 0.5 * vnoise(vec2(t * 13.0 + fi * 2.3, uSeed)));
    float weight = vis * spark * (0.7 + 0.6 * heat);
    light += uColor * glow * weight;
    energy += glow * weight;
    // Hot white core on the lead strand only.
    light += vec3(1.0) * exp(-across * across / (2.0 * (w * 0.35) * (w * 0.35))) * lead * weight * 1.2;
  }

  float alpha = 1.0 - exp(-energy * 1.6 * uIntensity);
  gl_FragColor = vec4(clamp(light * uIntensity, 0.0, 1.5), alpha);
}
`;

export function createElectricShield(radius: number, layer: number): THREE.Mesh {
  const params = electricShieldParams(layer);
  const material = new THREE.ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uRadius: { value: radius },
      uIntensity: { value: params.intensity },
      uSpeed: { value: params.speed },
      uChaos: { value: params.chaos },
      uSeed: { value: params.seed },
      uColor: { value: new THREE.Color(COLOR.SHIELD) },
      uGlowColor: { value: new THREE.Color(0xbfdbfe) },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(radius - BAND, radius + BAND, SEGMENTS, 1), material);
  mesh.position.z = 3;
  mesh.visible = false;
  return mesh;
}

export function createElectricShields(): THREE.Mesh[] {
  const shields: THREE.Mesh[] = [];
  for (let i = 0; i < POWERUP.MAX_SHIELD_LAYERS; i++) {
    shields.push(createElectricShield(SHIP.RADIUS + 8 + i * POWERUP.SHIELD_RING_GAP, i));
  }
  return shields;
}

export function updateElectricShields(shields: THREE.Mesh[], timeSeconds: number): void {
  for (const shield of shields) {
    const material = shield.material as THREE.ShaderMaterial;
    if (material.isShaderMaterial && material.uniforms.uTime) {
      material.uniforms.uTime.value = timeSeconds;
    }
  }
}