import * as Ph from 'phaser';
import * as Pl from '@box2d/core';
import {Physics} from './Physics';
import {DEBUG, secretModeActive, setSecretModeActive, stats} from '../index';
import GameScene from '../scenes/GameScene';
import {WickedSnowboard} from './Snowboard';
import {State} from './State';
import {RubeEntity} from '../util/RUBE/RubeLoaderInterfaces';
import {DebugMouseJoint} from '../util/DebugMouseJoint';
import {PanelIds} from '../scenes/GameUIScene';


export class PlayerController {
  readonly scene: GameScene;
  readonly b2Physics: Physics;
  private readonly cursors: Ph.Types.Input.Keyboard.CursorKeys | undefined;
  private readonly keyW: Phaser.Input.Keyboard.Key | undefined;
  private readonly keyA: Phaser.Input.Keyboard.Key | undefined;
  private readonly keyS: Phaser.Input.Keyboard.Key | undefined;
  private readonly keyD: Phaser.Input.Keyboard.Key | undefined;
  private readonly keyR: Phaser.Input.Keyboard.Key | undefined;

  parts: IBodyParts;
  board: WickedSnowboard;
  state: State;

  private readonly jumpForce: number = 780 * 60;
  private leanForce: number = 3.2 * 60;
  private readonly jumpVector: Pl.b2Vec2 = new Pl.b2Vec2(0, 0);
  private boardDetached: boolean = false;
  private debugControls: Phaser.Cameras.Controls.SmoothedKeyControl;
  private isPreGameLocked: boolean = false;

  constructor(scene: GameScene, b2Physics: Physics) {
    this.scene = scene;
    this.b2Physics = b2Physics;
    this.cursors = this.scene.input.keyboard?.createCursorKeys();
    this.keyW = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyA = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyS = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.S);
    this.keyD = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyR = this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.R);

    this.scene.observer.on('pause_game_icon_pressed', () => this.pauseGame());
    this.scene.observer.on('how_to_play_icon_pressed', () => this.pauseGame(PanelIds.PANEL_HOW_TO_PLAY));
    this.scene.observer.on('leaderboards_icon_pressed', () => this.pauseGame(PanelIds.PANEL_LEADERBOARDS));

    this.scene.observer.on('set_paused', (paused: boolean) => {
      this.b2Physics.isPaused = Boolean(paused);
      this.state?.updateComboLeeway();
    });

    this.scene.observer.on('pregame_lock', (locked: boolean) => {
      this.isPreGameLocked = Boolean(locked);
      this.b2Physics.isPaused = Boolean(locked);
    });

    this.scene.input.keyboard?.on('keydown-ESC', () => {
      if (this.isTypingInInput() || this.isPreGameLocked) return;
      this.pauseGame();
    });
    this.cursors?.space.on('down', () => {
      if (this.isTypingInInput() || this.isPreGameLocked) return;
      this.pauseGame();
    });
    this.scene.observer.on('resume_game', () => {
      this.isPreGameLocked = false;
      this.b2Physics.isPaused = false;
    });

    let rTapTimes: number[] = [];
    this.keyR?.on('down', () => {
      if (this.isTypingInInput() || this.isPreGameLocked) return;
      const now = this.scene.game.getTime();
      rTapTimes = rTapTimes.filter(t => now - t <= 1500);
      rTapTimes.push(now);
      if (rTapTimes.length >= 3) {
        rTapTimes = [];
        setSecretModeActive(!secretModeActive);
        this.applyCharacterAppearance();
        this.scene.observer.emit('score_change', this.state.getCurrentScore());
      }
    });

    const triggerJumpSound = () => {
      if (this.isTypingInInput() || this.isPreGameLocked) return;
      if (!this.state.isCrashed && !this.state.levelFinished && this.state.getState() === 'grounded' && !this.b2Physics.isPaused) {
        this.scene.observer.emit('jump_start');
      }
    };

    this.cursors?.up.on('down', triggerJumpSound);
    this.keyW?.on('down', triggerJumpSound);

    this.initBodyParts();
    this.applyCharacterAppearance();
    this.board = new WickedSnowboard(this);
    this.state = new State(this);

    if (DEBUG) {
      new DebugMouseJoint(scene, b2Physics);
      this.debugControls = new Phaser.Cameras.Controls.SmoothedKeyControl({
        camera: this.scene.cameras.main,
        zoomIn: this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
        zoomOut: this.scene.input.keyboard?.addKey(Phaser.Input.Keyboard.KeyCodes.E),
        acceleration: 0.05,
        drag: 0.0015,
        maxSpeed: 1.0,
        zoomSpeed: 0.02,
      });
    }
  }

  private isTypingInInput(): boolean {
    const tag = document.activeElement?.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA';
  }

  private pauseGame(activePanel: PanelIds = PanelIds.PANEL_PAUSE_MENU) {
    if (this.state.isCrashed || this.state.levelFinished || this.isPreGameLocked) return;
    this.b2Physics.isPaused = !this.b2Physics.isPaused;
    this.state.updateComboLeeway();
    this.scene.observer.emit('toggle_pause', this.b2Physics.isPaused, activePanel);
  }

  update(delta: number) {
    if (this.b2Physics.isPaused) return;
    stats.begin('snowman');

    if (DEBUG) {
      this.debugControls && this.debugControls.update(delta);
    }

    this.state.update(delta);
    if (this.state.isCrashed && !this.boardDetached) {
      this.detachBoard();
      this.boardDetached = true;
    }
    this.board.getTimeInAir() > 100 && this.resetLegs();

    if (!this.state.isCrashed && !this.state.levelFinished) {
      this.board.update(delta);

      const touchState = (window as any).__mobileTouchState || {};
      const touchLeft = Boolean(touchState.left);
      const touchRight = Boolean(touchState.right);
      const touchCenter = Boolean(touchState.center);
      const touchJump = Boolean(touchState.jump);
      const touchJumpTime = Number(touchState.jumpTimeDown || 0);

      if (!touchLeft && !touchRight && !touchCenter && !touchJump &&
          this.scene.input.activePointer?.isDown && this.scene.input.activePointer.wasTouch) {
        const pointer = this.scene.input.activePointer;
        pointer.motionFactor = 0.2;
        this.scene.input.activePointer.x < this.scene.cameras.main.width / 2 ? this.leanBackward(delta) : this.leanForward(delta);
        pointer.velocity.y < -30 && this.scene.game.getTime() - pointer.moveTime <= 250 && this.jump(delta);
      } else {
        this.scene.input.activePointer.motionFactor = 0.8;
      }

      const upDown = Boolean(this.cursors?.up.isDown || this.keyW?.isDown || touchJump);
      const leftDown = Boolean(this.cursors?.left.isDown || this.keyA?.isDown || touchLeft);
      const rightDown = Boolean(this.cursors?.right.isDown || this.keyD?.isDown || touchRight);
      const downDown = Boolean(this.cursors?.down.isDown || this.keyS?.isDown || touchCenter);

      const upTimeDown = touchJump
        ? touchJumpTime
        : (this.cursors?.up.isDown ? this.cursors.up.timeDown : (this.keyW?.timeDown || 0));

      upDown && this.leanUp(delta);
      leftDown && this.leanBackward(delta);
      rightDown && this.leanForward(delta);
      downDown && this.leanCenter(delta);
      upDown && this.scene.game.getTime() - upTimeDown <= 250 && this.jump(delta);
    }
    stats.end('snowman');
  }

  private detachBoard() {
    try {
      this.parts.bindingLeft && this.b2Physics.world.DestroyJoint(this.parts.bindingLeft);
      this.parts.bindingRight && this.b2Physics.world.DestroyJoint(this.parts.bindingRight);
      this.parts.distanceLegLeft && this.b2Physics.world.DestroyJoint(this.parts.distanceLegLeft);
      this.parts.distanceLegRight && this.b2Physics.world.DestroyJoint(this.parts.distanceLegRight);
      this.parts.weldCenter && this.b2Physics.world.DestroyJoint(this.parts.weldCenter);
      this.parts.prismatic && this.b2Physics.world.DestroyJoint(this.parts.prismatic);
    } catch (e) {
      console.warn('Erro ao soltar prancha:', e);
    }
    this.parts.bindingLeft = null;
    this.parts.bindingRight = null;
    this.parts.distanceLegLeft = null;
    this.parts.distanceLegRight = null;
    this.parts.weldCenter = null;
    this.parts.prismatic = null;
  }

  private jump(delta: number) {
    if (this.scene.game.getTime() - this.state.timeGrounded < 100) return;

    this.leanUp(delta);

    const {isTailGrounded, isCenterGrounded, isNoseGrounded} = this.board;
    if (isCenterGrounded || isTailGrounded || isNoseGrounded) {
      const force = this.jumpForce * delta;
      const jumpVector = this.jumpVector.Set(0, 0);
      isCenterGrounded
        ? this.parts.body.GetWorldVector({x: 0, y: force * 0.3}, jumpVector).Add({x: 0, y: force * 1.25})
        : this.parts.body.GetWorldVector({x: 0, y: force * 0.5}, jumpVector).Add({x: 0, y: force * 0.85});
      this.parts.body.ApplyForceToCenter(jumpVector, true);
    }
  }

  private resetLegs() {
    this.parts.distanceLegLeft?.SetLength(0.65);
    this.parts.distanceLegRight?.SetLength(0.65);
  }

  private leanBackward(delta: number) {
    this.parts.distanceLegLeft?.SetLength(0.55);
    this.parts.distanceLegRight?.SetLength(0.8);
    // @ts-ignore
    this.parts.weldCenter.m_referenceAngle = Math.PI / 180 * -10;
    this.parts.body.ApplyAngularImpulse(this.leanForce * delta);
  }

  private leanForward(delta: number) {
    this.parts.distanceLegLeft?.SetLength(0.8);
    this.parts.distanceLegRight?.SetLength(0.55);
    // @ts-ignore
    this.parts.weldCenter.m_referenceAngle = Math.PI / 180 * 10;
    this.parts.body.ApplyAngularImpulse(-this.leanForce * delta);
  }

  private leanCenter(delta: number) {
    this.parts.distanceLegLeft?.SetLength(0.55);
    this.parts.distanceLegRight?.SetLength(0.55);
    // @ts-ignore
    this.parts.weldCenter.m_referenceAngle = 0;
  }

  private leanUp(delta: number) {
    this.parts.distanceLegLeft?.SetLength(0.8);
    this.parts.distanceLegRight?.SetLength(0.8);
    // @ts-ignore
    this.parts.weldCenter.m_referenceAngle = 0;
  }

  private applyCharacterAppearance() {
    const frameMap: Record<string, string> = secretModeActive
      ? {
          'santa-head-with-face.png': 'santa-head-alt.png',
          'santa-body.png': 'santa-body-alt.png',
          'santa-arm-lower-left.png': 'santa-arm-lower-alt.png',
          'santa upper.png': 'santa-upper-alt.png',
          'santa-leg-lower.png': 'santa-leg-lower-alt.png',
        }
      : {
          'santa-head-alt.png': 'santa-head-with-face.png',
          'santa-body-alt.png': 'santa-body.png',
          'santa-arm-lower-alt.png': 'santa-arm-lower-left.png',
          'santa-upper-alt.png': 'santa upper.png',
          'santa-leg-lower-alt.png': 'santa-leg-lower.png',
        };

    for (const img of this.b2Physics.rubeLoader.loadedImages) {
      if (!img || img.texture?.key !== 'atlas_santa') continue;
      const currentFrame = img.frame?.name;
      if (currentFrame && frameMap[currentFrame]) {
        img.setFrame(frameMap[currentFrame]);
      }
    }
  }

  private initBodyParts() {
    this.parts = {
      head: this.b2Physics.rubeLoader.getBodiesByCustomProperty('string', 'phaserPlayerCharacterPart', 'head')[0],
      body: this.b2Physics.rubeLoader.getBodiesByCustomProperty('string', 'phaserPlayerCharacterPart', 'body')[0],
      boardSegments: this.b2Physics.rubeLoader.getBodiesByCustomProperty('string', 'phaserPlayerCharacterPart', 'boardSegment'),

      bindingLeft: this.b2Physics.rubeLoader.getJointsByCustomProperty('string', 'phaserPlayerCharacterSpring', 'bindingLeft')[0] as Pl.b2RevoluteJoint,
      bindingRight: this.b2Physics.rubeLoader.getJointsByCustomProperty('string', 'phaserPlayerCharacterSpring', 'bindingRight')[0] as Pl.b2RevoluteJoint,
      distanceLegLeft: this.b2Physics.rubeLoader.getJointsByCustomProperty('string', 'phaserPlayerCharacterSpring', 'distanceLegLeft')[0] as Pl.b2DistanceJoint,
      distanceLegRight: this.b2Physics.rubeLoader.getJointsByCustomProperty('string', 'phaserPlayerCharacterSpring', 'distanceLegRight')[0] as Pl.b2DistanceJoint,
      weldCenter: this.b2Physics.rubeLoader.getJointsByCustomProperty('string', 'phaserPlayerCharacterSpring', 'weldCenter')[0] as Pl.b2WeldJoint,
      prismatic: this.b2Physics.rubeLoader.getJointsByCustomProperty('string', 'phaserPlayerCharacterSpring', 'prismatic')[0] as Pl.b2PrismaticJoint,
    };
  }
}


export interface IBodyParts {
  head: Pl.b2Body & RubeEntity;
  body: Pl.b2Body & RubeEntity;
  boardSegments: (Pl.b2Body & RubeEntity)[];

  bindingLeft: Pl.b2RevoluteJoint & RubeEntity | null;
  bindingRight: Pl.b2RevoluteJoint & RubeEntity | null;
  distanceLegLeft: Pl.b2DistanceJoint & RubeEntity | null;
  distanceLegRight: Pl.b2DistanceJoint & RubeEntity | null;
  weldCenter: Pl.b2WeldJoint & RubeEntity | null;
  prismatic: Pl.b2PrismaticJoint & RubeEntity | null;
}
