import Phaser from 'phaser';
import { sfx, startThruster, stopThruster, toggleMuted } from '../../../shared/audio.js';
import { KonamiMatcher, normalizeGameKey } from '../../../shared/eastereggs.js';
import {
  ASTEROID,
  BOMB,
  BULLET,
  COLOR,
  COW,
  FONT,
  GAME,
  HUD,
  PARTICLE,
  POWERUP,
  SHIP,
  SHIP_DRAWING,
  TEXTURE,
  TIME,
  UFO,
  WAVE,
  WORLD,
  asteroidCountForLevel,
  asteroidSpeedFactorForLevel,
} from '../../../shared/game/constants.js';
import { createBackground, scrollBackground, type Background } from './background.js';
import { bitmapText } from './text.js';
import {
  asteroidsInBlastRadius,
  bulletAnglesDeg,
  bulletLifeMs,
  circlesCollide,
  consumeBomb,
  consumeShieldLayer,
  crossedCowTrigger,
  fireCooldownMs,
  initialGameState,
  makeAsteroid,
  makeBomb,
  makeBullet,
  nextUfoDelayMs,
  pickupBomb,
  pickupRapidFire,
  pickupShield,
  rapidFireLevel,
  scoreForAsteroid,
  splitAsteroid,
  ufoAllowed,
  ufoScore,
  waveClearBonus,
  wrapPosition,
} from '../../../shared/game/rules.js';
import type { Asteroid, Bomb, Bullet, GameState, PowerUp, PowerUpKind } from '../../../shared/game/types.js';
import { vec, type Vec } from '../../../shared/game/vec.js';

interface InitData {
  goldenShip?: boolean;
}

const POWERUP_KINDS: PowerUpKind[] = ['shield', 'life', 'rapid-fire', 'bomb'];

export default class GameScene extends Phaser.Scene {
  private state!: GameState;
  private ship!: Phaser.Physics.Arcade.Image;
  private shipTexture = 'ship';
  private startGolden = false;
  private asteroids!: Phaser.Physics.Arcade.Group;
  private bullets!: Phaser.Physics.Arcade.Group;
  private bombs!: Phaser.Physics.Arcade.Group;
  private powerups!: Phaser.Physics.Arcade.Group;
  private explosionEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private thrusterEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private thrusterHeadingDeg = 90; // screen-space angle of the exhaust, set each thrust frame
  private background!: Background;
  private ufo: Phaser.Physics.Arcade.Sprite | null = null;
  private ufoNextFireAtMs = 0;
  private ufoDirection = 1;
  private paused = false;
  private shipAlive = true;
  private invulnerableUntilMs = 0;
  private lastBlinkAtMs = 0;
  private lastFiredAtMs = 0;
  private waveTransitioning = false;
  private scoreText!: Phaser.GameObjects.BitmapText;
  private levelText!: Phaser.GameObjects.BitmapText;
  private livesText!: Phaser.GameObjects.BitmapText;
  private shieldsText!: Phaser.GameObjects.BitmapText;
  private gunsText!: Phaser.GameObjects.BitmapText;
  private bombsText!: Phaser.GameObjects.BitmapText;
  private bombIcons: Phaser.GameObjects.Image[] = [];
  private pauseHint!: Phaser.GameObjects.BitmapText;
  private shieldRing!: Phaser.GameObjects.Graphics;
  private explosionRing!: Phaser.GameObjects.Graphics;
  private blasts: { x: number; y: number; startedAtMs: number }[] = [];
  private cowSprite: Phaser.GameObjects.Image | null = null;
  private cowBubble: Phaser.GameObjects.BitmapText | null = null;
  private cowExpiresAtMs = 0;
  private konami = new KonamiMatcher();
  private keys!: {
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
    up: Phaser.Input.Keyboard.Key;
    space: Phaser.Input.Keyboard.Key;
    a: Phaser.Input.Keyboard.Key;
    d: Phaser.Input.Keyboard.Key;
    w: Phaser.Input.Keyboard.Key;
  };
  private nextEntityId = 1;

  constructor() {
    super({ key: 'Game' });
  }

  init(data: InitData): void {
    // The golden ship is a tint of the normal ship, applied in create().
    this.shipTexture = 'ship';
    this.startGolden = Boolean(data.goldenShip);
  }

  create(): void {
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stopThruster);
    this.state = initialGameState(this.time.now);
    this.paused = false;
    this.shipAlive = true;
    this.waveTransitioning = false;
    this.ufo = null;
    this.cowSprite = null;
    this.cowBubble = null;
    this.nextEntityId = 1;

    this.background = createBackground(this);
    this.ship = this.physics.add.image(WORLD.WIDTH / 2, WORLD.HEIGHT / 2, this.shipTexture);
    this.applyShipDisplaySize();
    if (this.startGolden) this.ship.setTint(COLOR.SHIP_GOLDEN);
    this.setDisplayCircle(this.ship, SHIP.RADIUS);
    this.ship.setDepth(10);

    this.asteroids = this.physics.add.group();
    this.bullets = this.physics.add.group();
    this.bombs = this.physics.add.group();
    this.powerups = this.physics.add.group();
    this.blasts = [];

    this.explosionEmitter = this.add.particles(0, 0, 'particle', {
      speed: { min: PARTICLE.EXPLOSION_SPEED_MIN, max: PARTICLE.EXPLOSION_SPEED_MAX },
      lifespan: PARTICLE.LIFETIME_MS,
      scale: { min: PARTICLE.SCALE_MIN, max: PARTICLE.SCALE_MAX },
      emitting: false,
    });
    // Exhaust is aimed straight out the back of the ship, within a narrow cone.
    // (setEmitterAngle({min, max}) does not update the op's range, so use an
    // onEmit callback reading the heading set each thrust frame instead.)
    this.thrusterEmitter = this.add.particles(0, 0, 'particle', {
      speed: { min: PARTICLE.THRUST_SPEED_MIN, max: PARTICLE.THRUST_SPEED_MAX },
      lifespan: PARTICLE.THRUST_LIFETIME_MS,
      scale: { min: PARTICLE.SCALE_MIN, max: PARTICLE.SCALE_MAX },
      angle: {
        onEmit: () => this.thrusterHeadingDeg + (Math.random() * 2 - 1) * PARTICLE.THRUST_SPREAD_DEG,
      },
      emitting: false,
    });

    this.shieldRing = this.add.graphics().setDepth(11);
    this.explosionRing = this.add.graphics().setDepth(12);

    this.scoreText = bitmapText(this, HUD.MARGIN, HUD.MARGIN, '', FONT.HUD_SIZE, 0xffffff);
    this.shieldsText = bitmapText(this, HUD.SHIELDS_X, HUD.MARGIN, '', FONT.HUD_SIZE, 0x60a5fa);
    this.gunsText = bitmapText(this, HUD.GUNS_X, HUD.MARGIN, '', FONT.HUD_SIZE, 0x34d399);
    this.bombsText = bitmapText(this, HUD.BOMBS_X, HUD.MARGIN, 'BOMBS', FONT.HUD_SIZE, 0xfb923c).setOrigin(0, 0);
    this.livesText = bitmapText(this, HUD.LIVES_START_X, HUD.MARGIN, '', FONT.HUD_SIZE, 0xfb7185);
    this.levelText = bitmapText(this, HUD.LEVEL_X, HUD.MARGIN, '', FONT.HUD_SIZE, 0xfbbf24).setOrigin(1, 0);
    for (let i = 0; i < POWERUP.MAX_BOMBS; i++) {
      const icon = this.add.image(
        this.bombsText.x + this.bombsText.width + 10 + i * HUD.LIVES_SPACING,
        HUD.MARGIN + HUD.BOMB_ICON_SIZE / 2 + 2,
        'bomb',
      ).setDisplaySize(HUD.BOMB_ICON_SIZE, HUD.BOMB_ICON_SIZE).setVisible(false);
      this.bombIcons.push(icon);
    }
    this.pauseHint = bitmapText(this, HUD.PAUSE_HINT_X, HUD.PAUSE_HINT_Y, 'P pause - M mute', FONT.SMALL_SIZE, 0x6b7280);

    this.physics.add.overlap(this.bullets, this.asteroids, (bullet, asteroid) =>
      this.onBulletAsteroid(bullet as Phaser.Types.Physics.Arcade.GameObjectWithBody, asteroid as Phaser.Types.Physics.Arcade.GameObjectWithBody),
    );
    this.physics.add.collider(this.ship, this.asteroids, (_ship, asteroid) =>
      this.onShipAsteroid(asteroid as Phaser.Types.Physics.Arcade.GameObjectWithBody),
    );
    this.physics.add.overlap(this.ship, this.powerups, (_ship, powerup) =>
      this.onPowerUp(powerup as Phaser.Types.Physics.Arcade.GameObjectWithBody),
    );
    this.physics.add.overlap(this.bombs, this.asteroids, (bomb) =>
      this.onBombAsteroid(bomb as Phaser.Types.Physics.Arcade.GameObjectWithBody),
    );

    const keyboard = this.input.keyboard;
    if (keyboard) {
      // Object form: the result is keyed by the property names given here.
      this.keys = keyboard.addKeys({
        left: Phaser.Input.Keyboard.KeyCodes.LEFT,
        right: Phaser.Input.Keyboard.KeyCodes.RIGHT,
        up: Phaser.Input.Keyboard.KeyCodes.UP,
        space: Phaser.Input.Keyboard.KeyCodes.SPACE,
        a: Phaser.Input.Keyboard.KeyCodes.A,
        d: Phaser.Input.Keyboard.KeyCodes.D,
        w: Phaser.Input.Keyboard.KeyCodes.W,
      }) as unknown as GameScene['keys'];
      keyboard.on('keydown-ENTER', () => this.fireBomb());
      keyboard.on('keydown-P', () => this.togglePause());
      keyboard.on('keydown-M', () => {
        this.pauseHint.setText(toggleMuted() ? 'MUTED' : 'P pause - M mute');
      });
      keyboard.on('keydown', (event: KeyboardEvent) => {
        if (this.konami.feed(normalizeGameKey(event.key))) this.ship.setTint(COLOR.SHIP_GOLDEN);
      });
    }

    this.updateHud();
    this.startWave();
  }

  private applyShipDisplaySize(): void {
    this.ship.setDisplaySize(TEXTURE.SHIP_WIDTH, TEXTURE.SHIP_HEIGHT);
  }

  // Arcade setCircle works in source (texture) pixels, not display pixels;
  // convert so the hitbox matches the on-screen size despite display scaling.
  private setDisplayCircle(sprite: Phaser.Physics.Arcade.Image | Phaser.Physics.Arcade.Sprite, displayRadius: number): void {
    const radius = displayRadius / sprite.scaleX;
    (sprite.body as Phaser.Physics.Arcade.Body).setCircle(
      radius,
      (sprite.frame.width - radius * 2) / 2,
      (sprite.frame.height - radius * 2) / 2,
    );
  }

  update(time: number, deltaMs: number): void {
    if (this.paused) return;
    scrollBackground(this.background, deltaMs);
    const delta = deltaMs / 1000;

    if (this.shipAlive) this.updateShip(time, delta);
    this.updateAsteroids(delta);
    this.updateBullets(delta);
    this.updateBombs(deltaMs);
    this.updatePowerUps(time, deltaMs);
    this.updateUfo(time, delta);
    this.updateCow(time, deltaMs);
    this.checkWaveClear();

    if (this.shipAlive && this.ufo) {
      if (circlesCollide(
        { position: vec(this.ship.x, this.ship.y), radius: SHIP.RADIUS },
        { position: vec(this.ufo.x, this.ufo.y), radius: UFO.RADIUS },
      )) {
        this.destroyUfo();
        this.hitShip();
      }
    }

    // Shield rings follow the ship, one concentric ring per layer.
    this.shieldRing.clear();
    if (this.shipAlive && this.state.shieldLayers > 0) {
      for (let i = 0; i < this.state.shieldLayers; i++) {
        this.shieldRing.lineStyle(2, COLOR.SHIELD, 1 - i * 0.25);
        this.shieldRing.strokeCircle(this.ship.x, this.ship.y, SHIP.RADIUS + 8 + i * POWERUP.SHIELD_RING_GAP);
      }
    }
    // Blast rings expand to the full blast radius, then fade.
    this.explosionRing.clear();
    this.blasts = this.blasts.filter((blast) => time - blast.startedAtMs < BOMB.EXPLOSION_MS);
    for (const blast of this.blasts) {
      const progress = (time - blast.startedAtMs) / BOMB.EXPLOSION_MS;
      this.explosionRing.fillStyle(COLOR.BOMB, (1 - progress) * 0.2);
      this.explosionRing.fillCircle(blast.x, blast.y, progress * BOMB.BLAST_RADIUS);
      this.explosionRing.lineStyle(3, COLOR.BOMB, 1 - progress);
      this.explosionRing.strokeCircle(blast.x, blast.y, progress * BOMB.BLAST_RADIUS);
    }
  }

  private updateShip(time: number, delta: number): void {
    const body = this.ship.body as Phaser.Physics.Arcade.Body;
    // Ship angle is in degrees; ROTATION_SPEED is rad/s.
    const turn = Phaser.Math.RadToDeg(SHIP.ROTATION_SPEED * delta);
    if (this.keys.left.isDown || this.keys.a.isDown) this.ship.angle -= turn;
    if (this.keys.right.isDown || this.keys.d.isDown) this.ship.angle += turn;
    const radians = Phaser.Math.DegToRad(this.ship.angle);
    if (this.keys.up.isDown || this.keys.w.isDown) {
      body.velocity.x += Math.sin(radians) * SHIP.THRUST * delta;
      body.velocity.y -= Math.cos(radians) * SHIP.THRUST * delta;
      // Exhaust starts at the tail edge and travels backwards along the heading.
      const tail = TEXTURE.SHIP_HEIGHT / 2 + SHIP_DRAWING.FLAME_OFFSET;
      // Screen-space angle (0 = right) is 90 deg ahead of the ship's up-based heading.
      this.thrusterHeadingDeg = Phaser.Math.RadToDeg(radians) + 90;
      this.thrusterEmitter.explode(1, this.ship.x - Math.sin(radians) * tail, this.ship.y + Math.cos(radians) * tail);
      startThruster();
    } else {
      stopThruster();
    }
    // Gentle drag.
    const dragFactor = 1 - SHIP.BODY_DAMPING * delta * 10;
    body.velocity.x *= dragFactor;
    body.velocity.y *= dragFactor;

    const rapidLevel = rapidFireLevel(this.state, time);
    if (this.keys.space.isDown && time - this.lastFiredAtMs >= fireCooldownMs(rapidLevel)) {
      this.lastFiredAtMs = time;
      this.fireBullet(true, rapidLevel);
    }

    if (this.ship.x < -SHIP.RADIUS || this.ship.x > WORLD.WIDTH + SHIP.RADIUS
      || this.ship.y < -SHIP.RADIUS || this.ship.y > WORLD.HEIGHT + SHIP.RADIUS) {
      const wrapped = wrapPosition(vec(this.ship.x, this.ship.y), SHIP.RADIUS);
      this.ship.setPosition(wrapped.x, wrapped.y);
    }

    if (time < this.invulnerableUntilMs) {
      if (time - this.lastBlinkAtMs > SHIP.BLINK_MS) {
        this.lastBlinkAtMs = time;
        this.ship.setVisible(!this.ship.visible);
      }
    } else if (!this.ship.visible) {
      this.ship.setVisible(true);
    }
  }

  private fireBullet(friendly: boolean, rapidLevel = 0): void {
    const angles = friendly ? bulletAnglesDeg(rapidLevel) : [0];
    for (const spreadDeg of angles) {
      const bullet = this.bullets.get(this.ship.x, this.ship.y, 'bullet') as Phaser.Physics.Arcade.Image | null;
      if (!bullet) return;
      const heading = Phaser.Math.DegToRad(this.ship.angle + spreadDeg);
      const rule = makeBullet(this.nextEntityId++, vec(this.ship.x, this.ship.y), heading, friendly, bulletLifeMs(rapidLevel));
      bullet.setData('rule', rule);
      bullet.setActive(true).setVisible(true);
      bullet.setDisplaySize(TEXTURE.BULLET_WIDTH, TEXTURE.BULLET_HEIGHT);
      // Bullet texture's long axis is vertical, matching angle 0 = up.
      bullet.setRotation(heading);
      const body = bullet.body as Phaser.Physics.Arcade.Body;
      body.reset(rule.position.x, rule.position.y);
      body.setVelocity(rule.velocity.x, rule.velocity.y);
      this.setDisplayCircle(bullet, BULLET.RADIUS);
    }
    if (friendly) sfx.laser();
  }

  private fireBomb(): void {
    if (this.paused || !this.shipAlive || !consumeBomb(this.state)) return;
    const bomb = this.bombs.get(this.ship.x, this.ship.y, 'bomb') as Phaser.Physics.Arcade.Image | null;
    if (!bomb) return;
    const rule = makeBomb(this.nextEntityId++, vec(this.ship.x, this.ship.y), Phaser.Math.DegToRad(this.ship.angle));
    bomb.setData('rule', rule);
    bomb.setActive(true).setVisible(true);
    bomb.setDisplaySize(TEXTURE.BOMB, TEXTURE.BOMB);
    const body = bomb.body as Phaser.Physics.Arcade.Body;
    body.reset(rule.position.x, rule.position.y);
    body.setVelocity(rule.velocity.x, rule.velocity.y);
    this.setDisplayCircle(bomb, BOMB.RADIUS);
    bomb.setDepth(9);
    this.updateHud();
  }

  private updateBombs(deltaMs: number): void {
    for (const sprite of [...(this.bombs.getChildren() as Phaser.Physics.Arcade.Image[])]) {
      const rule = sprite.getData('rule') as Bomb | undefined;
      if (!rule || !sprite.active) continue;
      rule.lifeMs -= deltaMs;
      if (rule.lifeMs <= 0) {
        const { x, y } = sprite;
        sprite.destroy();
        this.detonateBomb(x, y);
        continue;
      }
      this.wrapSprite(sprite, rule.radius, rule.velocity);
      if (this.ufo?.active && circlesCollide(
        { position: vec(sprite.x, sprite.y), radius: rule.radius },
        { position: vec(this.ufo.x, this.ufo.y), radius: UFO.RADIUS },
      )) {
        const { x, y } = sprite;
        sprite.destroy();
        this.detonateBomb(x, y);
      }
    }
  }

  private onBombAsteroid(bombObj: Phaser.Types.Physics.Arcade.GameObjectWithBody): void {
    const bomb = bombObj as Phaser.Physics.Arcade.Image;
    if (!bomb.active) return;
    const { x, y } = bomb;
    bomb.destroy();
    this.detonateBomb(x, y);
  }

  private detonateBomb(x: number, y: number): void {
    this.blasts.push({ x, y, startedAtMs: this.time.now });
    this.explosionEmitter.explode(PARTICLE.BOMB_BURST, x, y);
    sfx.bombExplosion();
    if (this.ufo?.active && circlesCollide(
      { position: vec(x, y), radius: BOMB.BLAST_RADIUS },
      { position: vec(this.ufo.x, this.ufo.y), radius: UFO.RADIUS },
    )) {
      this.destroyUfo();
    }
    // Destroy everything in the blast; children split by a destroyed asteroid
    // are re-checked, so a child spawned inside the radius is destroyed too.
    for (;;) {
      const victims = asteroidsInBlastRadius(
        (this.asteroids.getChildren() as Phaser.Physics.Arcade.Image[])
          .map((sprite) => sprite.getData('rule') as Asteroid | undefined)
          .filter((rule): rule is Asteroid => Boolean(rule)),
        vec(x, y),
        BOMB.BLAST_RADIUS,
      );
      if (victims.length === 0) break;
      for (const victim of victims) {
        const sprite = (this.asteroids.getChildren() as Phaser.Physics.Arcade.Image[])
          .find((candidate) => (candidate.getData('rule') as Asteroid | undefined)?.id === victim.id);
        if (sprite) this.destroyAsteroid(sprite, victim, true);
      }
    }
  }

  // Teleport only when actually out of bounds: resetting the body every
  // frame fights Arcade's sprite/body sync and freezes the object. A bounds
  // check (not an equality check against wrapPosition) is used because the
  // modulo arithmetic can return a value differing in the last ULP.
  // reset() zeroes velocity, so it is re-applied from the rule.
  private wrapSprite(sprite: Phaser.Physics.Arcade.Image, radius: number, velocity: Vec): void {
    if (sprite.x < -radius || sprite.x > WORLD.WIDTH + radius
      || sprite.y < -radius || sprite.y > WORLD.HEIGHT + radius) {
      const wrapped = wrapPosition(vec(sprite.x, sprite.y), radius);
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      body.reset(wrapped.x, wrapped.y);
      body.setVelocity(velocity.x, velocity.y);
    }
  }

  private updateAsteroids(delta: number): void {
    for (const sprite of this.asteroids.getChildren() as Phaser.Physics.Arcade.Image[]) {
      const rule = sprite.getData('rule') as Asteroid | undefined;
      if (!rule) continue;
      this.wrapSprite(sprite, rule.radius, rule.velocity);
      // Keep the rule in sync with the sprite, so splits spawn at the
      // asteroid's current position rather than its spawn point.
      rule.position = vec(sprite.x, sprite.y);
      rule.rotation += rule.angularVelocity * delta;
      sprite.setRotation(rule.rotation);
    }
  }

  private updateBullets(delta: number): void {
    for (const sprite of [...(this.bullets.getChildren() as Phaser.Physics.Arcade.Image[])]) {
      const rule = sprite.getData('rule') as Bullet | undefined;
      if (!rule) continue;
      rule.lifeMs -= delta * TIME.MS_PER_SECOND;
      if (rule.lifeMs <= 0) {
        sprite.destroy();
        continue;
      }
      this.wrapSprite(sprite, rule.radius, rule.velocity);
      if (this.ufo && rule.friendly && circlesCollide(
        { position: vec(sprite.x, sprite.y), radius: rule.radius },
        { position: vec(this.ufo.x, this.ufo.y), radius: UFO.RADIUS },
      )) {
        sprite.destroy();
        this.destroyUfo();
      }
      if (!rule.friendly && this.shipAlive && this.time.now >= this.invulnerableUntilMs
        && circlesCollide(
          { position: vec(sprite.x, sprite.y), radius: rule.radius },
          { position: vec(this.ship.x, this.ship.y), radius: SHIP.RADIUS },
        )) {
        sprite.destroy();
        this.hitShip();
      }
    }
  }

  private updatePowerUps(time: number, deltaMs: number): void {
    for (const sprite of [...(this.powerups.getChildren() as Phaser.Physics.Arcade.Image[])]) {
      const rule = sprite.getData('rule') as PowerUp | undefined;
      if (!rule) continue;
      rule.lifeMs -= deltaMs;
      if (rule.lifeMs <= 0) {
        sprite.destroy();
        continue;
      }
      sprite.setVisible(rule.lifeMs > POWERUP.BLINK_THRESHOLD_MS || Math.floor(time / POWERUP.BLINK_INTERVAL_MS) % 2 === 0);
    }
  }

  private updateUfo(time: number, delta: number): void {
    if (this.ufo && this.ufo.active) {
      const body = this.ufo.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(UFO.SPEED * this.ufoDirection, 0);
      if (this.ufoDirection > 0 && this.ufo.x > WORLD.WIDTH + UFO.EXIT_MARGIN) this.removeUfo();
      else if (this.ufoDirection < 0 && this.ufo.x < -UFO.EXIT_MARGIN) this.removeUfo();

      if (time >= this.ufoNextFireAtMs && this.shipAlive) {
        this.ufoNextFireAtMs = time + UFO.FIRE_INTERVAL_MS;
        const angle = Math.atan2(this.ship.y - this.ufo.y, this.ship.x - this.ufo.x);
        const bullet = this.bullets.get(this.ufo.x, this.ufo.y, 'bullet') as Phaser.Physics.Arcade.Image | null;
        if (bullet) {
          // makeBullet takes the ship convention (angle 0 = up); convert from atan2.
          const heading = angle + Math.PI / 2;
          const rule = makeBullet(this.nextEntityId++, vec(this.ufo.x, this.ufo.y), heading, false);
          rule.velocity = vec(Math.cos(angle) * UFO.FIRE_BULLET_SPEED, Math.sin(angle) * UFO.FIRE_BULLET_SPEED);
          bullet.setData('rule', rule);
          bullet.setActive(true).setVisible(true);
          bullet.setDisplaySize(TEXTURE.BULLET_WIDTH, TEXTURE.BULLET_HEIGHT);
          bullet.setRotation(heading);
          const bulletBody = bullet.body as Phaser.Physics.Arcade.Body;
          bulletBody.reset(rule.position.x, rule.position.y);
          bulletBody.setVelocity(rule.velocity.x, rule.velocity.y);
          this.setDisplayCircle(bullet, BULLET.RADIUS);
        }
      }
      return;
    }
    if (ufoAllowed(this.state.level) && !this.state.ufoSeenThisLevel && time >= this.state.nextUfoAtMs) {
      this.state.ufoSeenThisLevel = true;
      this.spawnUfo();
    }
  }

  private spawnUfo(): void {
    this.ufoDirection = Math.random() < GAME.CENTER_OFFSET ? 1 : -1;
    const x = this.ufoDirection > 0 ? -UFO.MARGIN : WORLD.WIDTH + UFO.MARGIN;
    const y = Phaser.Math.Between(UFO.MARGIN, WORLD.HEIGHT - UFO.MARGIN);
    this.ufo = this.physics.add.sprite(x, y, 'ufo').setDepth(9);
    this.ufo.play('ufo-hover');
    this.ufo.setDisplaySize(UFO.FRAME_SIZE, UFO.FRAME_SIZE);
    this.setDisplayCircle(this.ufo, UFO.RADIUS);
    const body = this.ufo.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(UFO.SPEED * this.ufoDirection, 0);
    this.ufoNextFireAtMs = this.time.now + UFO.FIRE_INTERVAL_MS;
  }

  private removeUfo(): void {
    this.ufo?.destroy();
    this.ufo = null;
    this.state.nextUfoAtMs = this.time.now + nextUfoDelayMs();
  }

  private destroyUfo(): void {
    if (!this.ufo) return;
    this.explosionEmitter.explode(PARTICLE.BURST, this.ufo.x, this.ufo.y);
    sfx.bigExplosion();
    this.addScore(ufoScore());
    this.removeUfo();
  }

  private onBulletAsteroid(bulletObj: Phaser.Types.Physics.Arcade.GameObjectWithBody, asteroidObj: Phaser.Types.Physics.Arcade.GameObjectWithBody): void {
    const bullet = bulletObj as Phaser.Physics.Arcade.Image;
    const asteroid = asteroidObj as Phaser.Physics.Arcade.Image;
    const bulletRule = bullet.getData('rule') as Bullet | undefined;
    const asteroidRule = asteroid.getData('rule') as Asteroid | undefined;
    if (!bulletRule || !asteroidRule) return;
    bullet.destroy();
    // Only the player's bullets score; UFO bullets just break the asteroid.
    this.destroyAsteroid(asteroid, asteroidRule, bulletRule.friendly);
  }

  private onShipAsteroid(asteroidObj: Phaser.Types.Physics.Arcade.GameObjectWithBody): void {
    const asteroid = asteroidObj as Phaser.Physics.Arcade.Image;
    const asteroidRule = asteroid.getData('rule') as Asteroid | undefined;
    if (!asteroidRule || !this.shipAlive || this.time.now < this.invulnerableUntilMs) return;
    this.destroyAsteroid(asteroid, asteroidRule, false);
    this.hitShip();
  }

  private destroyAsteroid(sprite: Phaser.Physics.Arcade.Image, rule: Asteroid, awardScore: boolean): void {
    if (!sprite.active) return;
    const isLarge = rule.size === 'large';
    this.explosionEmitter.explode(PARTICLE.BURST, sprite.x, sprite.y);
    if (rule.googly) {
      sfx.sadTrombone();
      this.dropPowerUp(sprite.x, sprite.y, 'life');
    } else if (isLarge) {
      sfx.bigExplosion();
    } else {
      sfx.explosion();
    }
    if (awardScore) {
      this.state.asteroidsDestroyedThisLevel++;
      this.addScore(scoreForAsteroid(rule.size));
    }
    sprite.destroy();
    for (const child of splitAsteroid(rule, () => this.nextEntityId++)) {
      this.spawnAsteroid(child);
    }
    if (!rule.googly && Math.random() < POWERUP.DROP_CHANCE) {
      this.dropPowerUp(sprite.x, sprite.y, POWERUP_KINDS[Phaser.Math.Between(0, POWERUP_KINDS.length - 1)]!);
    }
    this.updateHud();
  }

  private spawnAsteroid(rule: Asteroid): void {
    const textureSeed = ASTEROID.TEXTURE_SEEDS[Phaser.Math.Between(0, ASTEROID.TEXTURE_SEEDS.length - 1)]!;
    const key = rule.googly ? 'asteroid-googly' : `asteroid-${rule.size}-${ASTEROID.TEXTURE_SEEDS.indexOf(textureSeed)}`;
    const sprite = this.asteroids.get(rule.position.x, rule.position.y, key) as Phaser.Physics.Arcade.Image;
    sprite.setData('rule', rule);
    sprite.setActive(true).setVisible(true);
    sprite.setRotation(rule.rotation);
    sprite.setDisplaySize(
      rule.size === 'large' ? TEXTURE.ASTEROID_LARGE : rule.size === 'medium' ? TEXTURE.ASTEROID_MEDIUM : TEXTURE.ASTEROID_SMALL,
      rule.size === 'large' ? TEXTURE.ASTEROID_LARGE : rule.size === 'medium' ? TEXTURE.ASTEROID_MEDIUM : TEXTURE.ASTEROID_SMALL,
    );
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.reset(rule.position.x, rule.position.y);
    body.setVelocity(rule.velocity.x, rule.velocity.y);
    this.setDisplayCircle(sprite, rule.radius);
    sprite.setDepth(5);
  }

  private dropPowerUp(x: number, y: number, kind: PowerUpKind): void {
    const sprite = this.powerups.get(x, y, `powerup-${kind}`) as Phaser.Physics.Arcade.Image;
    const rule: PowerUp = { id: this.nextEntityId++, position: vec(x, y), velocity: vec(0, 0), radius: POWERUP.RADIUS, kind, lifeMs: POWERUP.LIFE_MS };
    sprite.setData('rule', rule);
    sprite.setActive(true).setVisible(true);
    sprite.setDisplaySize(TEXTURE.POWERUP, TEXTURE.POWERUP);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.reset(x, y);
    body.setVelocity(0, 0);
    this.setDisplayCircle(sprite, POWERUP.RADIUS);
    sprite.setDepth(8);
  }

  private onPowerUp(powerupObj: Phaser.Types.Physics.Arcade.GameObjectWithBody): void {
    const sprite = powerupObj as Phaser.Physics.Arcade.Image;
    const rule = sprite.getData('rule') as PowerUp | undefined;
    if (!rule || !sprite.active) return;
    sprite.destroy();
    sfx.powerup();
    if (rule.kind === 'shield') {
      pickupShield(this.state);
    }
    else if (rule.kind === 'rapid-fire') pickupRapidFire(this.state, this.time.now);
    else if (rule.kind === 'bomb') pickupBomb(this.state);
    else this.state.lives = Math.min(this.state.lives + 1, 9);
    this.updateHud();
  }

  private hitShip(): void {
    if (consumeShieldLayer(this.state)) {
      this.updateHud();
      return;
    }
    this.state.lives--;
    stopThruster();
    this.explosionEmitter.explode(PARTICLE.BURST, this.ship.x, this.ship.y);
    sfx.hit();
    this.shipAlive = false;
    this.ship.setVisible(false);
    this.updateHud();
    if (this.state.lives <= 0) {
      this.time.delayedCall(GAME.GAME_OVER_DELAY_MS, () => this.scene.start('GameOver', { score: this.state.score, level: this.state.level }));
      return;
    }
    this.time.delayedCall(GAME.RESPAWN_DELAY_MS, () => this.respawnShip());
  }

  private respawnShip(): void {
    this.ship.setPosition(WORLD.WIDTH / 2, WORLD.HEIGHT / 2);
    const body = this.ship.body as Phaser.Physics.Arcade.Body;
    body.reset(WORLD.WIDTH / 2, WORLD.HEIGHT / 2);
    body.setVelocity(0, 0);
    this.ship.setAngle(0);
    this.shipAlive = true;
    this.invulnerableUntilMs = this.time.now + SHIP.INVULNERABLE_MS;
    this.ship.setVisible(true);
  }

  private startWave(): void {
    this.waveTransitioning = false;
    for (const sprite of [...(this.asteroids.getChildren() as Phaser.Physics.Arcade.Image[])]) sprite.destroy();
    this.state.asteroidsDestroyedThisLevel = 0;
    this.state.ufoSeenThisLevel = false;
    this.state.nextUfoAtMs = this.time.now + nextUfoDelayMs();
    const speedFactor = asteroidSpeedFactorForLevel(this.state.level);
    const count = asteroidCountForLevel(this.state.level);
    for (let i = 0; i < count; i++) {
      let position = vec(0, 0);
      do {
        const edge = Phaser.Math.Between(0, 3);
        if (edge === 0) position = vec(Phaser.Math.Between(0, WORLD.WIDTH), 0);
        else if (edge === 1) position = vec(Phaser.Math.Between(0, WORLD.WIDTH), WORLD.HEIGHT);
        else if (edge === 2) position = vec(0, Phaser.Math.Between(0, WORLD.HEIGHT));
        else position = vec(WORLD.WIDTH, Phaser.Math.Between(0, WORLD.HEIGHT));
      } while (this.shipAlive && Math.hypot(position.x - this.ship.x, position.y - this.ship.y) < ASTEROID.SPAWN_CLEARANCE);
      const angle = Math.random() * GAME.FULL_TURN_RADIANS;
      const speed = ASTEROID.SIZES.large.speed * speedFactor;
      const rule = makeAsteroid(
        this.nextEntityId++,
        'large',
        position,
        vec(Math.cos(angle) * speed, Math.sin(angle) * speed),
        Phaser.Math.Between(1, 1_000_000),
      );
      this.spawnAsteroid(rule);
    }
    this.showBanner(`LEVEL ${this.state.level}`);
    this.updateHud();
  }

  private checkWaveClear(): void {
    if (this.waveTransitioning || this.asteroids.getChildren().length > 0) return;
    this.waveTransitioning = true;
    this.addScore(waveClearBonus());
    sfx.waveClear();
    this.state.level++;
    this.time.delayedCall(WAVE.BANNER_MS, () => this.startWave());
  }

  private addScore(points: number): void {
    const previous = this.state.score;
    this.state.score += points;
    if (crossedCowTrigger(previous, this.state.score)) this.spawnCow();
    this.updateHud();
  }

  private spawnCow(): void {
    this.cowSprite = this.add.image(-COW.EDGE_MARGIN, Phaser.Math.Between(COW.EDGE_MARGIN, WORLD.HEIGHT - COW.EDGE_MARGIN), 'cow').setDepth(12);
    this.cowBubble = bitmapText(this, this.cowSprite.x, this.cowSprite.y - COW.BUBBLE_OFFSET_Y, 'moo...', COW.BUBBLE_FONT_SIZE, 0xffffff)
      .setOrigin(0.5).setDepth(12);
    this.cowExpiresAtMs = this.time.now + COW.LIFETIME_MS;
    sfx.moo();
  }

  private updateCow(time: number, deltaMs: number): void {
    if (!this.cowSprite) return;
    if (time >= this.cowExpiresAtMs || this.cowSprite.x > WORLD.WIDTH + COW.EDGE_MARGIN) {
      this.cowSprite.destroy();
      this.cowBubble?.destroy();
      this.cowSprite = null;
      this.cowBubble = null;
      return;
    }
    this.cowSprite.x += COW.DRIFT_SPEED * (deltaMs / TIME.MS_PER_SECOND);
    this.cowBubble?.setPosition(this.cowSprite.x, this.cowSprite.y - COW.BUBBLE_OFFSET_Y);
  }

  private showBanner(text: string): void {
    const banner = bitmapText(this, WORLD.WIDTH / 2, WORLD.HEIGHT / 2, text, WAVE.BANNER_FONT_SIZE, 0xffffff)
      .setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: banner, alpha: 0, delay: WAVE.BANNER_MS, duration: 300, onComplete: () => banner.destroy() });
  }

  private updateHud(): void {
    this.scoreText.setText(`SCORE ${this.state.score.toLocaleString()}`);
    this.shieldsText.setText(`SHIELDS ${pips(this.state.shieldLayers, POWERUP.MAX_SHIELD_LAYERS)}`);
    this.gunsText.setText(`GUNS ${pips(rapidFireLevel(this.state, this.time.now), POWERUP.MAX_RAPID_FIRE_STACKS)}`);
    this.bombsText.setText('BOMBS');
    this.livesText.setText(`${HUD.LIVES_PREFIX}${'♥'.repeat(Math.max(0, this.state.lives))}`);
    this.levelText.setText(`LEVEL ${this.state.level}`);
    this.bombIcons.forEach((icon, i) => icon.setVisible(i < this.state.bombs));
  }

  private togglePause(): void {
    if (!this.physics.world) return;
    this.paused = !this.paused;
    if (this.paused) this.physics.world.pause();
    else this.physics.world.resume();
    this.pauseHint.setText(this.paused ? 'PAUSED' : 'P pause - M mute');
  }
}

function pips(filled: number, max: number): string {
  const count = Math.max(0, Math.min(max, filled));
  return '★'.repeat(count) + '·'.repeat(max - count);
}
