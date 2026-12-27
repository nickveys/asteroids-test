import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { POWERUP, SHIP } from '../../shared/game/constants.js';
import {
  createElectricShield, createElectricShields, electricShieldParams, updateElectricShields,
} from './electric-shield.js';

describe('electricShieldParams', () => {
  it('keeps the base layer brightest and fastest, outer layers dimmer, slower and more chaotic', () => {
    const base = electricShieldParams(0);
    const outer = electricShieldParams(2);
    expect(base.intensity).toBe(1);
    expect(outer.intensity).toBeCloseTo(0.5);
    expect(outer.speed).toBeLessThan(base.speed);
    expect(outer.chaos).toBeGreaterThan(base.chaos);
    expect(outer.seed).not.toBe(base.seed);
  });
});

describe('createElectricShield', () => {
  it('builds a hidden shader ring at the given radius', () => {
    const shield = createElectricShield(30, 0);
    expect(shield.visible).toBe(false);
    expect(shield.position.z).toBe(3);
    const material = shield.material as THREE.ShaderMaterial;
    expect(material.isShaderMaterial).toBe(true);
    expect(material.uniforms.uRadius!.value).toBe(30);
    expect(material.uniforms.uTime!.value).toBe(0);
  });

  it('creates one shield per layer, spaced by SHIELD_RING_GAP', () => {
    const shields = createElectricShields();
    expect(shields).toHaveLength(POWERUP.MAX_SHIELD_LAYERS);
    const radius = (i: number) => (shields[i]!.material as THREE.ShaderMaterial).uniforms.uRadius!.value;
    expect(radius(0)).toBe(SHIP.RADIUS + 8);
    expect(radius(1)).toBe(SHIP.RADIUS + 8 + POWERUP.SHIELD_RING_GAP);
  });

  it('advances the shader time uniform', () => {
    const shields = createElectricShields();
    updateElectricShields(shields, 1.25);
    for (const shield of shields) {
      expect((shield.material as THREE.ShaderMaterial).uniforms.uTime!.value).toBe(1.25);
    }
  });
});