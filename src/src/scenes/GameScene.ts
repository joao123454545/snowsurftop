import * as Ph from 'phaser';
import * as Pl from '@box2d/core';
import Terrain from '../components/Terrain';
import {Physics} from '../components/Physics';
import {DEBUG, DEFAULT_WIDTH, DEFAULT_ZOOM, getSecretMultiplier, SceneKeys, stats} from '../index';
import {Backdrop} from '../components/Backdrop';
import {PlayerController} from '../components/PlayerController';
import {getCurrentLevel} from '../util/getCurrentLevel';

export default class GameScene extends Ph.Scene {
  observer: Phaser.Events.EventEmitter;
  private b2Physics: Physics;
  private terrain: Terrain;
  private playerController: PlayerController;
  private backdrop: Backdrop;
  private snowEmitter: any;
  private trailEmitter: any;

  constructor() {
    super({key: SceneKeys.GAME_SCENE});
  }

  private create() {
    this.cameras.main.setDeadzone(50, 125);
    this.cameras.main.setBackgroundColor(0x0b162c);
    const resolutionMod = this.cameras.main.width / DEFAULT_WIDTH;
    this.cameras.main.setZoom(DEFAULT_ZOOM * resolutionMod);
    this.cameras.main.scrollX -= this.cameras.main.width;
    this.cameras.main.scrollY -= this.cameras.main.height;

    if (this.observer) this.observer.destroy();
    this.observer = new Ph.Events.EventEmitter();

    this.b2Physics = new Physics(this, 40, new Pl.b2Vec2(0, -10));
    this.b2Physics.loadRubeScene(getCurrentLevel());
    this.playerController = new PlayerController(this, this.b2Physics);
    this.terrain = new Terrain(this, this.b2Physics);

    const playerImg = this.b2Physics.rubeLoader.getBodiesByCustomProperty('bool', 'phaserCameraFollow', true)[0].GetUserData() as Phaser.GameObjects.Image;
    this.cameras.main.startFollow(playerImg, false, 0.8, 0.25);
    this.cameras.main.followOffset.set(-250, 0);

    if (this.scene.isActive(SceneKeys.GAME_UI_SCENE)) {
      this.scene.stop(SceneKeys.GAME_UI_SCENE);
    }
    this.scene.launch(SceneKeys.GAME_UI_SCENE, [this.observer, () => {
      this.playerController.state.reset();
      this.scene.restart();
    }]);

    this.backdrop = new Backdrop(this);
    this.createParticles();

    if (DEBUG) {
      const graphics = this.add.graphics();
      graphics.lineStyle(5, 0x048708, 1.0);
      graphics.beginPath();
      graphics.moveTo(0, 0);
      graphics.lineTo(40, 0);
      graphics.closePath();
      graphics.setDepth(1000);
      graphics.strokePath();

      graphics.lineStyle(5, 0xba0b28, 1.0);
      graphics.beginPath();
      graphics.moveTo(0, 0);
      graphics.lineTo(0, 40);
      graphics.closePath();
      graphics.setDepth(1000);
      graphics.strokePath();
    }

    this.observer.on('enter_crashed', () => {
      this.cameras.main.shake(250, 0.035 * (1 / resolutionMod));
      this.cameras.main.flash(180, 255, 80, 80);
    });

    this.observer.on('trick_landed', (numFlips: number, points: number, direction: string) => {
      const label = numFlips > 1 ? `${numFlips}x ${direction}! +${points}` : `${direction}! +${points}`;
      this.showFloatingPopup(playerImg.x, playerImg.y - 75, label, '#ffe066');
    });

    this.observer.on('pickup_present_pos', (x: number, y: number) => {
      this.showFloatingPopup(x, y - 30, `+${100 * getSecretMultiplier()}`, '#7bed9f');
    });

    this.observer.on('combo_banked', (comboPoints: number) => {
      if (comboPoints > 0) {
        this.showFloatingPopup(playerImg.x, playerImg.y - 105, `COMBO +${comboPoints}!`, '#70a1ff');
      }
    });
  }

  private createParticles() {
    try {
      if (!this.textures.exists('snow_flake_tex')) {
        const gfx = this.make.graphics({x: 0, y: 0, add: false} as any);
        gfx.fillStyle(0xffffff, 1);
        gfx.fillCircle(4, 4, 4);
        gfx.generateTexture('snow_flake_tex', 8, 8);
        gfx.destroy();
      }

      const snowConfig: any = {
        x: {min: -900, max: 900},
        y: -500,
        lifespan: 4500,
        speedY: {min: 60, max: 140},
        speedX: {min: -50, max: -15},
        scale: {start: 0.45, end: 0.2},
        alpha: {start: 0.75, end: 0.1},
        quantity: 2,
        frequency: 60,
      };

      const trailConfig: any = {
        lifespan: 350,
        speedX: {min: -120, max: -40},
        speedY: {min: -80, max: -10},
        scale: {start: 0.65, end: 0.1},
        alpha: {start: 0.85, end: 0},
        quantity: 2,
        frequency: 25,
        on: false,
        emitting: false,
      };

      const snowManager: any = (this.add.particles as any)('snow_flake_tex');
      if (snowManager && typeof snowManager.createEmitter === 'function') {
        snowManager.setDepth(50);
        this.snowEmitter = snowManager.createEmitter(snowConfig);

        const trailManager: any = (this.add.particles as any)('snow_flake_tex');
        trailManager.setDepth(15);
        this.trailEmitter = trailManager.createEmitter(trailConfig);
      } else {
        this.snowEmitter = (this.add.particles as any)(0, 0, 'snow_flake_tex', snowConfig);
        this.snowEmitter?.setDepth?.(50);

        this.trailEmitter = (this.add.particles as any)(0, 0, 'snow_flake_tex', trailConfig);
        this.trailEmitter?.setDepth?.(15);
      }
    } catch (e) {
      console.warn('Partículas desativadas por compatibilidade:', e);
    }
  }

  private showFloatingPopup(x: number, y: number, text: string, color: string) {
    const popup = this.add.text(x, y, text, {
      fontFamily: '"Press Start 2P", monospace, sans-serif',
      fontSize: '16px',
      color,
      stroke: '#000000',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(200);

    this.tweens.add({
      targets: popup,
      y: y - 55,
      alpha: 0,
      duration: 950,
      ease: 'Cubic.easeOut',
      onComplete: () => popup.destroy(),
    });
  }

  update() {
    stats.begin();
    const delta = Math.min(this.game.loop.delta / 1000, 0.05);
    this.b2Physics.update();
    this.playerController.update(delta);
    this.backdrop.update();

    if (this.snowEmitter && typeof this.snowEmitter.setPosition === 'function') {
      this.snowEmitter.setPosition(
        this.cameras.main.scrollX + this.cameras.main.width * 0.5,
        this.cameras.main.scrollY
      );
    }

    if (this.trailEmitter && this.playerController) {
      const isGrounded = this.playerController.state.getState() === 'grounded' && !this.playerController.state.isCrashed;
      const speed = this.playerController.parts.body.GetLinearVelocity().x;
      if (isGrounded && speed > 2) {
        const pos = this.playerController.parts.body.GetPosition();
        this.trailEmitter.setPosition?.(pos.x * this.b2Physics.worldScale - 20, -pos.y * this.b2Physics.worldScale + 22);
        if (typeof this.trailEmitter.start === 'function' && !this.trailEmitter.on && !this.trailEmitter.emitting) {
          this.trailEmitter.start();
        }
      } else {
        if (typeof this.trailEmitter.stop === 'function' && (this.trailEmitter.on || this.trailEmitter.emitting)) {
          this.trailEmitter.stop();
        }
      }
    }

    stats.end();
  }
}
