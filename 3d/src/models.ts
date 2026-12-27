import * as THREE from 'three';
import {
  ASTEROID_DRAWING, COLOR, GOOGLY, POWERUP, SHIP, TEXTURE, type AsteroidSize,
} from '../../shared/game/constants.js';
import type { Vec } from '../../shared/game/vec.js';
import { THREE3D } from './constants.js';

/** Procedural 3D models, built from the same outlines/sizes as the 2D art. */

const shipMaterial = new THREE.MeshStandardMaterial({
  color: COLOR.SHIP, emissive: COLOR.SHIP, emissiveIntensity: 0.25,
  metalness: 0.35, roughness: 0.4,
});
const goldenShipMaterial = new THREE.MeshStandardMaterial({
  color: COLOR.SHIP_GOLDEN, emissive: COLOR.SHIP_GOLDEN, emissiveIntensity: 0.3,
  metalness: 0.6, roughness: 0.3,
});
const rockMaterial = new THREE.MeshStandardMaterial({
  color: 0x9aa0a8, flatShading: true, roughness: 1, metalness: 0.05,
});
const bulletMaterial = new THREE.MeshStandardMaterial({
  color: COLOR.PARTICLE, emissive: COLOR.PARTICLE, emissiveIntensity: 1.4,
});
const hostileBulletMaterial = new THREE.MeshStandardMaterial({
  color: 0xfb7185, emissive: 0xfb7185, emissiveIntensity: 1.4,
});
const whiteMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
const darkMaterial = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.6 });

const originalEmissives = new WeakMap<THREE.MeshStandardMaterial, { color: THREE.Color; intensity: number }>();

export function setShipGolden(ship: THREE.Group, golden: boolean): void {
  // Procedural ship: swap the hull material.
  const body = ship.getObjectByName('ship-body') as THREE.Mesh | undefined;
  if (body) {
    body.material = golden ? goldenShipMaterial : shipMaterial;
    return;
  }
  // Loaded model: tint the emissive of every (textured) mesh instead.
  const seen = new Set<THREE.MeshStandardMaterial>();
  ship.traverse((child) => {
    if (!(child instanceof THREE.Mesh) || child.name === 'flame') return;
    const material = child.material as THREE.MeshStandardMaterial | undefined;
    if (!material || !('emissive' in material) || seen.has(material)) return;
    seen.add(material);
    if (!originalEmissives.has(material)) {
      originalEmissives.set(material, {
        color: material.emissive.clone(), intensity: material.emissiveIntensity,
      });
    }
    const original = originalEmissives.get(material)!;
    if (golden) {
      material.emissive.setHex(COLOR.SHIP_GOLDEN);
      material.emissiveIntensity = 0.4;
    } else {
      material.emissive.copy(original.color);
      material.emissiveIntensity = original.intensity;
    }
  });
}

export function createFlame(halfHeight: number): THREE.Mesh {
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(5, 14, 12),
    new THREE.MeshStandardMaterial({ color: COLOR.FLAME, emissive: COLOR.FLAME, emissiveIntensity: 1.6 }),
  );
  flame.name = 'flame';
  flame.rotation.x = Math.PI; // apex points out the back (-y)
  flame.position.y = -halfHeight - 6;
  flame.visible = false;
  return flame;
}

export function createShip(): THREE.Group {
  const halfH = TEXTURE.SHIP_HEIGHT / 2;
  const shape = new THREE.Shape();
  shape.moveTo(0, halfH);
  shape.lineTo(10, -halfH + 16);
  shape.lineTo(TEXTURE.SHIP_WIDTH / 2, -halfH);
  shape.lineTo(8, -halfH + 4);
  shape.lineTo(0, -halfH + 10);
  shape.lineTo(-8, -halfH + 4);
  shape.lineTo(-TEXTURE.SHIP_WIDTH / 2, -halfH);
  shape.lineTo(-10, -halfH + 16);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: THREE3D.SHIP_DEPTH, bevelEnabled: true,
    bevelThickness: THREE3D.SHIP_BEVEL, bevelSize: THREE3D.SHIP_BEVEL, bevelSegments: 1,
  });
  geometry.translate(0, 0, -THREE3D.SHIP_DEPTH / 2);
  const body = new THREE.Mesh(geometry, shipMaterial);
  body.name = 'ship-body';
  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(4, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xa5f3fc, emissive: 0x22d3ee, emissiveIntensity: 0.8 }),
  );
  cockpit.position.set(0, 6, THREE3D.SHIP_DEPTH / 2 + 1);
  const group = new THREE.Group();
  // Roll about the local forward axis before yawing, so the roll follows the heading.
  group.rotation.order = 'ZYX';
  group.add(body, cockpit, createFlame(halfH));
  return group;
}

export function setFlameVisible(ship: THREE.Group, visible: boolean, flicker = 1): void {
  const flame = ship.getObjectByName('flame') as THREE.Mesh | undefined;
  if (!flame) return;
  flame.visible = visible;
  flame.scale.set(1, flicker, 1);
}

const asteroidGeometryCache = new Map<string, THREE.ExtrudeGeometry>();

function asteroidGeometry(outline: Vec[], radius: number, size: AsteroidSize): THREE.ExtrudeGeometry {
  const key = `${size}:${outline.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join('|')}`;
  const cached = asteroidGeometryCache.get(key);
  if (cached) return cached;
  const shape = new THREE.Shape();
  outline.forEach((p, i) => {
    if (i === 0) shape.moveTo(p.x * radius, p.y * radius);
    else shape.lineTo(p.x * radius, p.y * radius);
  });
  shape.closePath();
  const depth = Math.max(4, radius * THREE3D.ASTEROID_DEPTH_FACTOR);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true,
    bevelThickness: THREE3D.ASTEROID_BEVEL, bevelSize: THREE3D.ASTEROID_BEVEL, bevelSegments: 1,
  });
  geometry.translate(0, 0, -depth / 2);
  asteroidGeometryCache.set(key, geometry);
  return geometry;
}

export function createAsteroid(outline: Vec[], radius: number, size: AsteroidSize, googly: boolean): THREE.Group {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(asteroidGeometry(outline, radius, size), rockMaterial);
  group.add(mesh);
  if (googly) {
    const faceZ = radius * THREE3D.ASTEROID_DEPTH_FACTOR / 2 + THREE3D.ASTEROID_BEVEL;
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(GOOGLY.EYE_RADIUS + 2, 12, 10), whiteMaterial);
      eye.position.set(side * ASTEROID_DRAWING.GOOGLY_EYE_X_OFFSET, ASTEROID_DRAWING.GOOGLY_EYE_Y_OFFSET, faceZ);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(GOOGLY.EYE_RADIUS, 10, 8), darkMaterial);
      pupil.position.set(eye.position.x + side * ASTEROID_DRAWING.GOOGLY_PUPIL_OUTWARD_OFFSET, eye.position.y, faceZ + 1);
      group.add(eye, pupil);
    }
  }
  return group;
}

export function createUfo(): THREE.Group {
  const group = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(28, 24, 12),
    new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.7, roughness: 0.35 }),
  );
  hull.scale.set(1, 0.35, 1);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(12, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xa5f3fc, emissive: 0x22d3ee, emissiveIntensity: 0.7, transparent: true, opacity: 0.9 }),
  );
  dome.position.y = 6;
  group.add(hull, dome);
  const lightMaterial = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xfbbf24, emissiveIntensity: 1.6 });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const light = new THREE.Mesh(new THREE.SphereGeometry(2.5, 10, 8), lightMaterial);
    light.position.set(Math.cos(angle) * 22, -4, Math.sin(angle) * 22);
    group.add(light);
  }
  return group;
}

export function createBullet(friendly: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(3, 12, 3, 10), friendly ? bulletMaterial : hostileBulletMaterial);
  mesh.position.z = THREE3D.BULLET_Z;
  return mesh;
}

export function createPowerUp(kind: 'shield' | 'life' | 'rapid-fire' | 'bomb'): THREE.Group {
  const group = new THREE.Group();
  if (kind === 'bomb') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(12, 16, 12),
      new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.4 }),
    );
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(12, 1.6, 8, 24),
      new THREE.MeshStandardMaterial({ color: COLOR.BOMB, emissive: COLOR.BOMB, emissiveIntensity: 1.1 }),
    );
    band.rotation.x = Math.PI / 2;
    group.add(body, band);
    return group;
  }
  let gem: THREE.Mesh;
  if (kind === 'shield') {
    gem = new THREE.Mesh(
      new THREE.TorusGeometry(11, 3, 10, 28),
      new THREE.MeshStandardMaterial({ color: COLOR.SHIELD, emissive: COLOR.SHIELD, emissiveIntensity: 0.9 }),
    );
  } else if (kind === 'life') {
    gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(13),
      new THREE.MeshStandardMaterial({ color: COLOR.LIFE, emissive: COLOR.LIFE, emissiveIntensity: 0.9 }),
    );
  } else {
    gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(13),
      new THREE.MeshStandardMaterial({ color: COLOR.RAPID_FIRE, emissive: COLOR.RAPID_FIRE, emissiveIntensity: 0.9 }),
    );
    gem.scale.y = 1.4;
  }
  group.add(gem);
  return group;
}

export function createBomb(): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(10, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x1f2937, emissive: COLOR.BOMB, emissiveIntensity: 0.5, roughness: 0.5, metalness: 0.4 }),
  );
  return mesh;
}

/** Blast ring that expands to the full blast radius and fades; caller animates scale/opacity. */
export function createExplosionRing(radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.92, 1, 48),
    new THREE.MeshBasicMaterial({
      color: COLOR.BOMB, transparent: true, opacity: 1,
      side: THREE.DoubleSide, depthWrite: false,
    }),
  );
  ring.scale.setScalar(radius);
  ring.visible = false;
  return ring;
}

export function createShieldRings(): THREE.Object3D[] {
  const rings: THREE.Object3D[] = [];
  for (let i = 0; i < POWERUP.MAX_SHIELD_LAYERS; i++) {
    const radius = SHIP.RADIUS + 8 + i * POWERUP.SHIELD_RING_GAP;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 1.5, radius + 1.5, 48),
      new THREE.MeshBasicMaterial({
        color: COLOR.SHIELD, transparent: true, opacity: 1 - i * 0.25,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.position.z = 3;
    ring.visible = false;
    rings.push(ring);
  }
  return rings;
}

export function createCow(): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(26, 14, 10), whiteMaterial);
  const head = new THREE.Mesh(new THREE.BoxGeometry(12, 10, 10), whiteMaterial);
  head.position.set(15, 2, 0);
  const spot = new THREE.Mesh(new THREE.BoxGeometry(10, 7, 10.5), darkMaterial);
  spot.position.set(-4, 2, 0);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), darkMaterial);
  eye.position.set(21, 4, 4);
  group.add(body, head, spot, eye);
  for (const dx of [-9, 9]) for (const dz of [-3, 3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(3, 8, 3), whiteMaterial);
    leg.position.set(dx, -11, dz);
    group.add(leg);
  }
  return group;
}

/** Pooled burst/thruster particles rendered as a single THREE.Points draw. */
export class ParticleSystem {
  private readonly positions = new Float32Array(THREE3D.PARTICLE_MAX * 3);
  private readonly particles: { x: number; y: number; z: number; vx: number; vy: number; life: number }[] = [];
  private readonly points: THREE.Points;

  constructor(scene: THREE.Scene) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    geometry.setDrawRange(0, 0);
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: COLOR.PARTICLE, size: THREE3D.PARTICLE_SIZE, sizeAttenuation: false,
      transparent: true, opacity: 0.9, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  spawn(x: number, y: number, vx: number, vy: number, lifeMs: number): void {
    if (this.particles.length >= THREE3D.PARTICLE_MAX) return;
    this.particles.push({ x, y, z: 1, vx, vy, life: lifeMs / 1000 });
  }

  explode(x: number, y: number, count: number, speedMin: number, speedMax: number, lifeMs: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      this.spawn(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, lifeMs);
    }
  }

  update(deltaSeconds: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]!;
      p.life -= deltaSeconds;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.x += p.vx * deltaSeconds;
      p.y += p.vy * deltaSeconds;
    }
    this.particles.forEach((p, i) => {
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
    });
    const attribute = this.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    attribute.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.particles.length);
  }
}