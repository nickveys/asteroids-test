import * as THREE from 'three';
import { sfx, startThruster, stopThruster, toggleMuted } from '../../shared/audio.js';
import { KonamiMatcher, normalizeGameKey } from '../../shared/eastereggs.js';
import {
  ASTEROID, BOMB, COW, GAME, PARTICLE, POWERUP, SHIP, TIME, UFO, WAVE, WORLD,
  asteroidCountForLevel, asteroidSpeedFactorForLevel,
} from '../../shared/game/constants.js';
import {
  asteroidsInBlastRadius, bulletAnglesDeg, bulletLifeMs, circlesCollide, consumeBomb,
  consumeShieldLayer, crossedCowTrigger, fireCooldownMs, initialGameState,
  makeAsteroid, makeBomb, makeBullet, nextUfoDelayMs, pickupBomb, pickupRapidFire,
  rapidFireLevel, scoreForAsteroid, splitAsteroid, ufoAllowed,
  ufoScore, waveClearBonus, wrapPosition,
} from '../../shared/game/rules.js';
import type { Asteroid, Bomb, Bullet, GameState, PowerUp, PowerUpKind } from '../../shared/game/types.js';
import { vec, type Vec } from '../../shared/game/vec.js';
import { THREE3D } from './constants.js';
import { Hud } from './hud.js';
import {
  ParticleSystem, createAsteroid, createBomb, createBullet, createCow, createExplosionRing,
  createPowerUp, createShip, createUfo, setFlameVisible, setShipGolden,
} from './models.js';
import { createElectricShields, updateElectricShields } from './electric-shield.js';
import { createWorld, scrollBackground, type World3D } from './renderer.js';
import { loadShip } from './ship-model.js';
import { nextTurnTilt } from './ship-tilt.js';
import { worldToScene } from './transform.js';

const POWERUP_KINDS: PowerUpKind[] = ['shield', 'life', 'rapid-fire', 'bomb'];
type Phase = 'title' | 'playing' | 'gameover';

interface BulletEntry { mesh: THREE.Mesh; rule: Bullet }
interface BombEntry { mesh: THREE.Mesh; rule: Bomb }
interface PowerUpEntry { group: THREE.Group; rule: PowerUp }
interface AsteroidEntry { group: THREE.Group; rule: Asteroid; phase: number }

export class Game3D {
  private readonly world: World3D;
  private readonly hud: Hud;
  private readonly particles: ParticleSystem;
  private ship: THREE.Group;
  private readonly shieldRings: THREE.Mesh[];
  private phase: Phase = 'title';
  private state!: GameState;
  private shipVelocity: Vec = vec();
  private shipAngle = 0;
  private shipTilt = 0;
  private shipAlive = true;
  private golden = false;
  private asteroids = new Map<number, AsteroidEntry>();
  private bullets: BulletEntry[] = [];
  private bombs: BombEntry[] = [];
  private readonly explosionRing: THREE.Mesh;
  private explosionStartedAtMs = -Infinity;
  private powerups: PowerUpEntry[] = [];
  private ufo: { group: THREE.Group; direction: number; nextFireAtMs: number } | null = null;
  private cow: { group: THREE.Group; expiresAtMs: number } | null = null;
  private paused = false;
  private invulnerableUntilMs = 0;
  private lastBlinkAtMs = 0;
  private lastFiredAtMs = 0;
  private waveTransitioning = false;
  private nextEntityId = 1;
  private enteringName = false;
  private callsign = 'ACE';
  private keys = new Set<string>();
  private konami = new KonamiMatcher();
  private timers: { atMs: number; fn: () => void }[] = [];

  constructor(container: HTMLElement) {
    this.world = createWorld(container);
    this.hud = new Hud(container);
    this.particles = new ParticleSystem(this.world.scene);
    this.ship = createShip();
    this.ship.visible = false;
    this.world.scene.add(this.ship);
    // Swap in the loaded model once ready; keep the procedural ship on failure.
    void loadShip().then((loaded) => {
      const { position, rotation, visible } = this.ship;
      this.world.scene.remove(this.ship);
      this.ship = loaded;
      this.ship.position.copy(position);
      this.ship.rotation.copy(rotation);
      this.ship.visible = visible;
      this.world.scene.add(this.ship);
      setShipGolden(this.ship, this.golden);
    }).catch(() => { /* keep procedural fallback */ });
    this.shieldRings = createElectricShields();
    for (const ring of this.shieldRings) this.world.scene.add(ring);
    this.explosionRing = createExplosionRing(BOMB.BLAST_RADIUS);
    this.world.scene.add(this.explosionRing);
    this.bindInput();
    this.hud.showTitle(false);
  }

  start(): void {
    let last = performance.now();
    const frame = (now: number) => {
      const deltaMs = Math.min(now - last, 50);
      last = now;
      if (!this.paused && this.phase !== 'title') this.update(now, deltaMs);
      scrollBackground(this.world, deltaMs / 1000);
      this.world.renderer.render(this.world.scene, this.world.camera);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private bindInput(): void {
    window.addEventListener('keydown', (event) => {
      if (this.keys.has(event.code)) return;
      this.keys.add(event.code);
      if (event.code === 'Space') event.preventDefault();
      if (this.konami.feed(normalizeGameKey(event.key))) this.unlockGolden();
      if (this.phase === 'title' && event.key === 'Enter') this.startRun();
      else if (this.phase === 'playing' && event.code === 'KeyP') this.togglePause();
      else if (this.phase === 'playing' && event.code === 'KeyM') {
        this.hud.setPauseHint(toggleMuted() ? 'MUTED' : 'P pause - M mute');
      } else if (this.phase === 'playing' && event.key === 'Enter') this.fireBomb();
      else if (this.phase === 'gameover') this.handleGameOverKey(event.key);
    });
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
  }

  private unlockGolden(): void {
    if (this.golden) return;
    this.golden = true;
    setShipGolden(this.ship, true);
    if (this.phase === 'title') this.hud.showTitle(true);
    else this.hud.showToast('GOLDEN SHIP UNLOCKED!');
  }

  private startRun(): void {
    this.hud.hideOverlay();
    this.phase = 'playing';
    this.paused = false;
    this.state = initialGameState(performance.now());
    this.shipAlive = true;
    this.waveTransitioning = false;
    this.hud.hideCowBubble();
    this.nextEntityId = 1;
    this.timers = [];
    for (const entry of this.asteroids.values()) this.world.scene.remove(entry.group);
    this.asteroids.clear();
    for (const entry of this.bullets) this.world.scene.remove(entry.mesh);
    this.bullets = [];
    for (const bomb of this.bombs) this.world.scene.remove(bomb.mesh);
    this.bombs = [];
    this.explosionRing.visible = false;
    for (const entry of this.powerups) this.world.scene.remove(entry.group);
    this.powerups = [];
    this.removeUfo();
    this.ufo = null;
    if (this.cow) {
      this.world.scene.remove(this.cow.group);
      this.cow = null;
    }
    this.shipVelocity = vec();
    this.shipAngle = 0;
    this.ship.visible = true;
    setShipGolden(this.ship, this.golden);
    this.placeShipAtCenter();
    this.updateHud();
    this.startWave();
  }

  private placeShipAtCenter(): void {
    this.ship.position.set(...toSceneTuple(WORLD.WIDTH / 2, WORLD.HEIGHT / 2), 0);
    this.shipVelocity = vec();
    this.shipAngle = 0;
    this.shipTilt = 0;
    this.ship.rotation.set(0, 0, 0);
    this.invulnerableUntilMs = 0;
    this.ship.visible = true;
  }

  private update(time: number, deltaMs: number): void {
    const delta = deltaMs / 1000;
    this.runTimers(time);
    if (this.shipAlive) this.updateShip(time, delta);
    this.updateAsteroids(time, delta);
    this.checkShipAsteroids(time);
    this.updateBullets(time, delta);
    this.updateBombs(delta);
    this.updateExplosionRing(time);
    this.updatePowerUps(time, deltaMs);
    this.checkShipPowerUps();
    this.updateUfo(time, delta);
    this.updateCow(time, deltaMs);
    this.checkWaveClear();
    if (this.shipAlive && this.ufo) {
      const shipScene = this.ship.position;
      const ufoScene = this.ufo.group.position;
      if (circlesCollide(
        { position: vec(shipScene.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - shipScene.y), radius: SHIP.RADIUS },
        { position: vec(ufoScene.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - ufoScene.y), radius: UFO.RADIUS },
      )) {
        this.destroyUfo();
        this.hitShip();
      }
    }
    this.state.shieldExpiresAtMs = this.state.shieldExpiresAtMs.filter((expiry) => expiry > time);
    this.shieldRings.forEach((ring, i) => {
      ring.visible = this.shipAlive && i < this.state.shieldExpiresAtMs.length;
      if (ring.visible) ring.position.copy(this.ship.position).setZ(3);
    });
    updateElectricShields(this.shieldRings, time / 1000);
    this.particles.update(delta);
  }

  private runTimers(time: number): void {
    this.timers = this.timers.filter(({ atMs, fn }) => {
      if (time < atMs) return true;
      fn();
      return false;
    });
  }

  private schedule(delayMs: number, fn: () => void): void {
    this.timers.push({ atMs: performance.now() + delayMs, fn });
  }

  private updateShip(time: number, delta: number): void {
    const turn = SHIP.ROTATION_SPEED * delta;
    const turningLeft = this.keys.has('ArrowLeft') || this.keys.has('KeyA');
    const turningRight = this.keys.has('ArrowRight') || this.keys.has('KeyD');
    if (turningLeft) this.shipAngle -= turn;
    if (turningRight) this.shipAngle += turn;
    this.shipTilt = nextTurnTilt(
      this.shipTilt, (turningRight ? 1 : 0) - (turningLeft ? 1 : 0), delta,
    );
    this.ship.rotation.z = -this.shipAngle;
    this.ship.rotation.y = this.shipTilt;
    const thrusting = this.keys.has('ArrowUp') || this.keys.has('KeyW');
    if (thrusting) {
      this.shipVelocity.x += Math.sin(this.shipAngle) * SHIP.THRUST * delta;
      this.shipVelocity.y -= Math.cos(this.shipAngle) * SHIP.THRUST * delta;
      const tail = 26;
      const backX = this.ship.position.x - Math.sin(this.shipAngle) * tail;
      const backY = this.ship.position.y - Math.cos(this.shipAngle) * tail;
      this.particles.spawn(backX, backY, -Math.sin(this.shipAngle) * 110, -Math.cos(this.shipAngle) * 110, PARTICLE.THRUST_LIFETIME_MS);
      setFlameVisible(this.ship, true, 0.8 + Math.random() * 0.5);
      startThruster();
    } else {
      setFlameVisible(this.ship, false);
      stopThruster();
    }
    const dragFactor = 1 - SHIP.BODY_DAMPING * delta * 10;
    this.shipVelocity.x *= dragFactor;
    this.shipVelocity.y *= dragFactor;
    // shipVelocity is world-space (y down); scene y is flipped.
    this.ship.position.x += this.shipVelocity.x * delta;
    this.ship.position.y -= this.shipVelocity.y * delta;
    const worldPos = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
    if (worldPos.x < -SHIP.RADIUS || worldPos.x > WORLD.WIDTH + SHIP.RADIUS
      || worldPos.y < -SHIP.RADIUS || worldPos.y > WORLD.HEIGHT + SHIP.RADIUS) {
      const wrapped = wrapPosition(worldPos, SHIP.RADIUS);
      const scene = worldToScene(wrapped);
      this.ship.position.x = scene.x;
      this.ship.position.y = scene.y;
    }
    const rapidLevel = rapidFireLevel(this.state, time);
    if (this.keys.has('Space') && time - this.lastFiredAtMs >= fireCooldownMs(rapidLevel)) {
      this.lastFiredAtMs = time;
      this.fireBullet(true, rapidLevel);
    }
    if (time < this.invulnerableUntilMs) {
      if (time - this.lastBlinkAtMs > SHIP.BLINK_MS) {
        this.lastBlinkAtMs = time;
        this.ship.visible = !this.ship.visible;
      }
    } else if (!this.ship.visible) this.ship.visible = true;
  }

  private fireBullet(friendly: boolean, rapidLevel = 0): void {
    const origin = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
    const angles = friendly ? bulletAnglesDeg(rapidLevel) : [0];
    for (const spreadDeg of angles) {
      const heading = this.shipAngle + (spreadDeg * Math.PI) / 180;
      const rule = makeBullet(this.nextEntityId++, origin, heading, friendly, bulletLifeMs(rapidLevel));
      const mesh = createBullet(friendly);
      const scene = worldToScene(rule.position);
      mesh.position.set(scene.x, scene.y, THREE3D.BULLET_Z);
      mesh.rotation.z = -heading;
      this.world.scene.add(mesh);
      this.bullets.push({ mesh, rule });
    }
    if (friendly) sfx.laser();
  }

  private fireBomb(): void {
    if (!this.shipAlive || !consumeBomb(this.state)) return;
    const origin = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
    const rule = makeBomb(this.nextEntityId++, origin, this.shipAngle);
    const mesh = createBomb();
    const scene = worldToScene(rule.position);
    mesh.position.set(scene.x, scene.y, THREE3D.BOMB_Z);
    this.world.scene.add(mesh);
    this.bombs.push({ mesh, rule });
    this.updateHud();
  }

  private updateBombs(delta: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const entry = this.bombs[i];
      if (!entry) continue;
      entry.rule.lifeMs -= delta * TIME.MS_PER_SECOND;
      if (entry.rule.lifeMs <= 0) {
        const position = entry.rule.position;
        this.removeBomb(i);
        this.detonateBomb(position);
        continue;
      }
      entry.rule.position = wrapPosition(vec(
        entry.rule.position.x + entry.rule.velocity.x * delta,
        entry.rule.position.y + entry.rule.velocity.y * delta,
      ));
      const scene = worldToScene(entry.rule.position);
      entry.mesh.position.set(scene.x, scene.y, THREE3D.BOMB_Z);
      if (this.ufo && circlesCollide(
        { position: entry.rule.position, radius: entry.rule.radius },
        { position: vec(this.ufo.group.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ufo.group.position.y), radius: UFO.RADIUS },
      )) {
        const position = entry.rule.position;
        this.removeBomb(i);
        this.detonateBomb(position);
        continue;
      }
      const hit = [...this.asteroids.values()].find((asteroid) =>
        circlesCollide({ position: entry.rule.position, radius: entry.rule.radius }, asteroid.rule));
      if (hit) {
        const position = entry.rule.position;
        this.removeBomb(i);
        this.detonateBomb(position);
      }
    }
  }

  private removeBomb(index: number): void {
    const [entry] = this.bombs.splice(index, 1);
    if (entry) this.world.scene.remove(entry.mesh);
  }

  private detonateBomb(worldPosition: Vec): void {
    const scene = worldToScene(worldPosition);
    this.explosionRing.position.set(scene.x, scene.y, THREE3D.EXPLOSION_RING_Z);
    this.explosionRing.scale.setScalar(0.001);
    (this.explosionRing.material as THREE.MeshBasicMaterial).opacity = 1;
    this.explosionRing.visible = true;
    this.explosionStartedAtMs = performance.now();
    this.particles.explode(scene.x, scene.y, PARTICLE.BOMB_BURST, 60, 320, 500);
    sfx.bombExplosion();
    if (this.ufo && Math.hypot(this.ufo.group.position.x + WORLD.WIDTH / 2 - worldPosition.x,
      WORLD.HEIGHT / 2 - this.ufo.group.position.y - worldPosition.y) <= BOMB.BLAST_RADIUS + UFO.RADIUS) {
      this.destroyUfo();
    }
    // Re-scan after each pass: split children spawned inside the blast are destroyed too.
    while (this.asteroids.size > 0) {
      const victims = asteroidsInBlastRadius([...this.asteroids.values()].map((entry) => entry.rule), worldPosition, BOMB.BLAST_RADIUS);
      if (victims.length === 0) break;
      for (const victim of victims) {
        const entry = this.asteroids.get(victim.id);
        if (entry) this.destroyAsteroid(entry, true);
      }
    }
  }

  private updateExplosionRing(time: number): void {
    if (!this.explosionRing.visible) return;
    const progress = (time - this.explosionStartedAtMs) / BOMB.EXPLOSION_MS;
    if (progress >= 1) {
      this.explosionRing.visible = false;
      return;
    }
    this.explosionRing.scale.setScalar(Math.max(0.001, progress * BOMB.BLAST_RADIUS));
    (this.explosionRing.material as THREE.MeshBasicMaterial).opacity = 1 - progress;
  }

  private updateAsteroids(time: number, delta: number): void {
    for (const entry of this.asteroids.values()) {
      const { rule, group } = entry;
      rule.position.x += rule.velocity.x * delta;
      rule.position.y += rule.velocity.y * delta;
      rule.position = wrapPosition(rule.position, rule.radius);
      rule.rotation += rule.angularVelocity * delta;
      const scene = worldToScene(rule.position);
      group.position.set(scene.x, scene.y, 0);
      group.rotation.z = -rule.rotation;
      group.rotation.x = Math.sin(time / 900 + entry.phase) * THREE3D.ASTEROID_WOBBLE_AMPLITUDE;
      group.rotation.y = Math.cos(time / 1100 + entry.phase) * THREE3D.ASTEROID_WOBBLE_AMPLITUDE;
    }
  }

  private updateBullets(time: number, delta: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const entry = this.bullets[i]!;
      entry.rule.lifeMs -= delta * TIME.MS_PER_SECOND;
      if (entry.rule.lifeMs <= 0) {
        this.removeBullet(i);
        continue;
      }
      entry.rule.position.x += entry.rule.velocity.x * delta;
      entry.rule.position.y += entry.rule.velocity.y * delta;
      entry.rule.position = wrapPosition(entry.rule.position, entry.rule.radius);
      const scene = worldToScene(entry.rule.position);
      entry.mesh.position.set(scene.x, scene.y, THREE3D.BULLET_Z);
      if (this.ufo && entry.rule.friendly) {
        const ufoScene = this.ufo.group.position;
        if (circlesCollide(entry.rule, { position: vec(ufoScene.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - ufoScene.y), radius: UFO.RADIUS })) {
          this.removeBullet(i);
          this.destroyUfo();
          continue;
        }
      }
      if (!entry.rule.friendly && this.shipAlive && time >= this.invulnerableUntilMs) {
        const shipWorld = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
        if (circlesCollide(entry.rule, { position: shipWorld, radius: SHIP.RADIUS })) {
          this.removeBullet(i);
          this.hitShip();
          continue;
        }
      }
    }
    // Friendly bullet vs asteroid (checked after movement, as in 2D overlap).
    for (let bi = this.bullets.length - 1; bi >= 0; bi--) {
      const bullet = this.bullets[bi]!;
      if (!bullet.rule.friendly) continue;
      for (const asteroid of [...this.asteroids.values()]) {
        if (circlesCollide(bullet.rule, asteroid.rule)) {
          this.removeBullet(bi);
          this.destroyAsteroid(asteroid, bullet.rule.friendly);
          break;
        }
      }
    }
  }

  private checkShipAsteroids(time: number): void {
    if (!this.shipAlive || time < this.invulnerableUntilMs) return;
    const shipWorld = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
    for (const asteroid of [...this.asteroids.values()]) {
      if (circlesCollide({ position: shipWorld, radius: SHIP.RADIUS }, asteroid.rule)) {
        this.destroyAsteroid(asteroid, false);
        this.hitShip();
        break;
      }
    }
  }

  private removeBullet(index: number): void {
    const entry = this.bullets[index];
    if (!entry) return;
    this.world.scene.remove(entry.mesh);
    entry.mesh.geometry.dispose();
    this.bullets.splice(index, 1);
  }

  private updatePowerUps(time: number, deltaMs: number): void {
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const entry = this.powerups[i]!;
      entry.rule.lifeMs -= deltaMs;
      if (entry.rule.lifeMs <= 0) {
        this.world.scene.remove(entry.group);
        this.powerups.splice(i, 1);
        continue;
      }
      entry.group.rotation.y += deltaMs / 1000 * 2;
      entry.group.position.z = THREE3D.POWERUP_Z + Math.sin(time / 300 + entry.rule.id) * THREE3D.POWERUP_BOB_AMPLITUDE;
      entry.group.visible = entry.rule.lifeMs > POWERUP.BLINK_THRESHOLD_MS
        || Math.floor(time / POWERUP.BLINK_INTERVAL_MS) % 2 === 0;
    }
  }

  private updateUfo(time: number, delta: number): void {
    if (this.ufo) {
      const { group, direction } = this.ufo;
      group.position.x += UFO.SPEED * direction * delta;
      group.position.y = Math.sin(time / 400) * THREE3D.UFO_BOB_AMPLITUDE;
      group.rotation.z = -direction * THREE3D.UFO_TILT;
      if (direction > 0 && group.position.x > WORLD.WIDTH / 2 + UFO.EXIT_MARGIN) this.removeUfo();
      else if (direction < 0 && group.position.x < -WORLD.WIDTH / 2 - UFO.EXIT_MARGIN) this.removeUfo();
      if (this.ufo && time >= this.ufo.nextFireAtMs && this.shipAlive) {
        this.ufo.nextFireAtMs = time + UFO.FIRE_INTERVAL_MS;
        const from = vec(group.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - group.position.y);
        const shipWorld = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
        const angle = Math.atan2(shipWorld.y - from.y, shipWorld.x - from.x);
        const heading = angle + Math.PI / 2;
        const rule = makeBullet(this.nextEntityId++, from, heading, false);
        rule.velocity = vec(Math.cos(angle) * UFO.FIRE_BULLET_SPEED, Math.sin(angle) * UFO.FIRE_BULLET_SPEED);
        const mesh = createBullet(false);
        const scene = worldToScene(rule.position);
        mesh.position.set(scene.x, scene.y, THREE3D.BULLET_Z);
        mesh.rotation.z = -heading;
        this.world.scene.add(mesh);
        this.bullets.push({ mesh, rule });
      }
      return;
    }
    if (ufoAllowed(this.state.level) && !this.state.ufoSeenThisLevel && time >= this.state.nextUfoAtMs) {
      this.state.ufoSeenThisLevel = true;
      this.spawnUfo();
    }
  }

  private spawnUfo(): void {
    const direction = Math.random() < GAME.CENTER_OFFSET ? 1 : -1;
    const group = createUfo();
    const x = direction > 0 ? -UFO.MARGIN : WORLD.WIDTH + UFO.MARGIN;
    const scene = worldToScene(vec(x, Math.random() * (WORLD.HEIGHT - 2 * UFO.MARGIN) + UFO.MARGIN));
    group.position.set(scene.x, scene.y, 0);
    this.world.scene.add(group);
    this.ufo = { group, direction, nextFireAtMs: performance.now() + UFO.FIRE_INTERVAL_MS };
  }

  private removeUfo(): void {
    this.ufo?.group.parent?.remove(this.ufo.group);
    this.ufo = null;
    this.state.nextUfoAtMs = performance.now() + nextUfoDelayMs();
  }

  private destroyUfo(): void {
    if (!this.ufo) return;
    const { group } = this.ufo;
    const scene = group.position;
    this.particles.explode(scene.x, scene.y, PARTICLE.BURST, PARTICLE.EXPLOSION_SPEED_MIN, PARTICLE.EXPLOSION_SPEED_MAX, PARTICLE.LIFETIME_MS);
    sfx.bigExplosion();
    this.addScore(ufoScore());
    this.removeUfo();
  }

  private destroyAsteroid(entry: AsteroidEntry, awardScore: boolean): void {
    const { rule, group } = entry;
    if (!this.asteroids.has(rule.id)) return;
    const scene = worldToScene(rule.position);
    this.particles.explode(scene.x, scene.y, PARTICLE.BURST, PARTICLE.EXPLOSION_SPEED_MIN, PARTICLE.EXPLOSION_SPEED_MAX, PARTICLE.LIFETIME_MS);
    if (rule.googly) {
      sfx.sadTrombone();
      this.dropPowerUp(rule.position, 'life');
    } else if (rule.size === 'large') {
      sfx.bigExplosion();
    } else {
      sfx.explosion();
    }
    if (awardScore) {
      this.state.asteroidsDestroyedThisLevel++;
      this.addScore(scoreForAsteroid(rule.size));
    }
    this.world.scene.remove(group);
    this.asteroids.delete(rule.id);
    for (const child of splitAsteroid(rule, () => this.nextEntityId++)) this.spawnAsteroid(child);
    if (!rule.googly && Math.random() < POWERUP.DROP_CHANCE) {
      this.dropPowerUp(rule.position, POWERUP_KINDS[Math.floor(Math.random() * POWERUP_KINDS.length)]!);
    }
    this.updateHud();
  }

  private spawnAsteroid(rule: Asteroid): void {
    const group = createAsteroid(rule.outline, rule.radius, rule.size, rule.googly);
    const scene = worldToScene(rule.position);
    group.position.set(scene.x, scene.y, 0);
    group.rotation.z = -rule.rotation;
    this.world.scene.add(group);
    this.asteroids.set(rule.id, { group, rule, phase: rule.id * 1.7 });
  }

  private dropPowerUp(position: Vec, kind: PowerUpKind): void {
    const group = createPowerUp(kind);
    const scene = worldToScene(position);
    group.position.set(scene.x, scene.y, THREE3D.POWERUP_Z);
    this.world.scene.add(group);
    this.powerups.push({
      group,
      rule: { id: this.nextEntityId++, position: vec(position.x, position.y), velocity: vec(0, 0), radius: POWERUP.RADIUS, kind, lifeMs: POWERUP.LIFE_MS },
    });
  }

  private onPowerUp(entry: PowerUpEntry): void {
    this.world.scene.remove(entry.group);
    this.powerups.splice(this.powerups.indexOf(entry), 1);
    sfx.powerup();
    if (entry.rule.kind === 'shield') {
      const now = performance.now();
      this.state.shieldExpiresAtMs = this.state.shieldExpiresAtMs.filter((expiry) => expiry > now);
      if (this.state.shieldExpiresAtMs.length < POWERUP.MAX_SHIELD_LAYERS) {
        this.state.shieldExpiresAtMs.push(now + POWERUP.SHIELD_DURATION_MS);
      }
    } else if (entry.rule.kind === 'rapid-fire') {
      pickupRapidFire(this.state, performance.now());
    } else if (entry.rule.kind === 'bomb') {
      pickupBomb(this.state);
    } else {
      this.state.lives = Math.min(this.state.lives + 1, 9);
    }
    this.updateHud();
  }

  private checkShipPowerUps(): void {
    if (!this.shipAlive) return;
    const shipWorld = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
    for (const entry of [...this.powerups]) {
      if (circlesCollide({ position: shipWorld, radius: SHIP.RADIUS }, entry.rule)) this.onPowerUp(entry);
    }
  }

  private hitShip(): void {
    if (consumeShieldLayer(this.state, performance.now())) {
      this.updateHud();
      return;
    }
    this.state.lives--;
    stopThruster();
    setFlameVisible(this.ship, false);
    this.particles.explode(this.ship.position.x, this.ship.position.y, PARTICLE.BURST, PARTICLE.EXPLOSION_SPEED_MIN, PARTICLE.EXPLOSION_SPEED_MAX, PARTICLE.LIFETIME_MS);
    sfx.hit();
    this.shipAlive = false;
    this.ship.visible = false;
    this.updateHud();
    if (this.state.lives <= 0) {
      this.schedule(GAME.GAME_OVER_DELAY_MS, () => this.showGameOver());
      return;
    }
    this.schedule(GAME.RESPAWN_DELAY_MS, () => {
      this.placeShipAtCenter();
      this.invulnerableUntilMs = performance.now() + SHIP.INVULNERABLE_MS;
      this.shipAlive = true;
    });
  }

  private startWave(): void {
    this.waveTransitioning = false;
    for (const entry of this.asteroids.values()) this.world.scene.remove(entry.group);
    this.asteroids.clear();
    this.state.asteroidsDestroyedThisLevel = 0;
    this.state.ufoSeenThisLevel = false;
    this.state.nextUfoAtMs = performance.now() + nextUfoDelayMs();
    const speedFactor = asteroidSpeedFactorForLevel(this.state.level);
    const count = asteroidCountForLevel(this.state.level);
    const shipWorld = vec(this.ship.position.x + WORLD.WIDTH / 2, WORLD.HEIGHT / 2 - this.ship.position.y);
    for (let i = 0; i < count; i++) {
      let position = vec(0, 0);
      do {
        const edge = Math.floor(Math.random() * 4);
        if (edge === 0) position = vec(Math.random() * WORLD.WIDTH, 0);
        else if (edge === 1) position = vec(Math.random() * WORLD.WIDTH, WORLD.HEIGHT);
        else if (edge === 2) position = vec(0, Math.random() * WORLD.HEIGHT);
        else position = vec(WORLD.WIDTH, Math.random() * WORLD.HEIGHT);
      } while (this.shipAlive && Math.hypot(position.x - shipWorld.x, position.y - shipWorld.y) < ASTEROID.SPAWN_CLEARANCE);
      const angle = Math.random() * GAME.FULL_TURN_RADIANS;
      const speed = ASTEROID.SIZES.large.speed * speedFactor;
      this.spawnAsteroid(makeAsteroid(
        this.nextEntityId++, 'large', position,
        vec(Math.cos(angle) * speed, Math.sin(angle) * speed),
        Math.floor(Math.random() * 1_000_000) + 1,
      ));
    }
    this.hud.showBanner(`LEVEL ${this.state.level}`, WAVE.BANNER_MS);
    this.updateHud();
  }

  private checkWaveClear(): void {
    if (this.waveTransitioning || this.asteroids.size > 0) return;
    this.waveTransitioning = true;
    this.addScore(waveClearBonus());
    sfx.waveClear();
    this.state.level++;
    this.schedule(WAVE.BANNER_MS, () => this.startWave());
  }

  private addScore(points: number): void {
    const previous = this.state.score;
    this.state.score += points;
    if (crossedCowTrigger(previous, this.state.score)) this.spawnCow();
    this.updateHud();
  }

  private spawnCow(): void {
    const group = createCow();
    const y = Math.random() * (WORLD.HEIGHT - 2 * COW.EDGE_MARGIN) + COW.EDGE_MARGIN;
    const scene = worldToScene(vec(-COW.EDGE_MARGIN, y));
    group.position.set(scene.x, scene.y, 0);
    this.world.scene.add(group);
    this.cow = { group, expiresAtMs: performance.now() + COW.LIFETIME_MS };
    sfx.moo();
  }

  private updateCow(time: number, deltaMs: number): void {
    if (!this.cow) return;
    if (time >= this.cow.expiresAtMs || this.cow.group.position.x > WORLD.WIDTH / 2 + COW.EDGE_MARGIN) {
      this.world.scene.remove(this.cow.group);
      this.cow = null;
      this.hud.hideCowBubble();
      return;
    }
    this.cow.group.position.x += COW.DRIFT_SPEED * (deltaMs / TIME.MS_PER_SECOND);
    const rect = this.world.renderer.domElement.getBoundingClientRect();
    this.hud.showCowBubble(
      rect.left + (this.cow.group.position.x + WORLD.WIDTH / 2) / WORLD.WIDTH * rect.width,
      rect.top + (WORLD.HEIGHT / 2 - this.cow.group.position.y) / WORLD.HEIGHT * rect.height - COW.BUBBLE_OFFSET_Y,
    );
  }

  private updateHud(): void {
    this.hud.setHud(this.state.score, this.state.level, this.state.lives, this.state.bombs);
  }

  private togglePause(): void {
    this.paused = !this.paused;
    this.hud.setPauseHint(this.paused ? 'PAUSED' : 'P pause - M mute');
    if (this.paused) stopThruster();
  }

  private showGameOver(): void {
    this.phase = 'gameover';
    this.ship.visible = false;
    this.callsign = 'ACE';
    this.enteringName = this.hud.showGameOver(this.state.score, this.state.level);
  }

  private handleGameOverKey(key: string): void {
    if (this.enteringName) {
      if (key === 'Enter') {
        this.enteringName = false;
        this.hud.commitHighScore(this.callsign, this.state.score, this.state.level);
        this.hud.refreshGameOverTable(false);
        return;
      }
      if (key === 'Backspace') {
        this.callsign = this.callsign.slice(0, -1);
        this.hud.setCallsign(this.callsign);
        return;
      }
      if (/^[a-zA-Z0-9 ]$/.test(key) && this.callsign.length < 8) {
        this.callsign += key.toUpperCase();
        this.hud.setCallsign(this.callsign);
      }
      return;
    }
    if (key === 'Enter') this.startRun();
    else if (key.toLowerCase() === 'q') {
      this.phase = 'title';
      this.hud.showTitle(this.golden);
    }
  }
}

function toSceneTuple(x: number, y: number): [number, number] {
  const scene = worldToScene(vec(x, y));
  return [scene.x, scene.y];
}