import * as Ph from 'phaser';

import PreloadScene from './scenes/PreloadScene';
import GameScene from './scenes/GameScene';
import GameStats from 'gamestats.js';
import GameUIScene from './scenes/GameUIScene';
import {LeaderboardService} from './services/leaderboard';
import {
  DEBUG,
  DEFAULT_ZOOM,
  KEY_LEVEL_CURRENT,
  KEY_USER_ID,
  KEY_USER_NAME,
  KEY_USER_SCORES,
  LevelKeys,
  LEVELS,
  RESOLUTION_SCALE,
  SETTINGS_KEY_DEBUG,
  SETTINGS_KEY_DEBUG_ZOOM,
  SETTINGS_KEY_RESOLUTION,
  SETTINGS_KEY_VOLUME_MUSIC,
  SETTINGS_KEY_VOLUME_SFX,
} from './constants';


export const enum SceneKeys {
  PRELOAD_SCENE = 'PreloadScene',
  GAME_SCENE = 'GameScene',
  GAME_UI_SCENE = 'GameUIScene',
}


export const leaderboardService = new LeaderboardService();

const config = {
  autoPlace: true,
  targetFPS: 60,
  redrawInterval: 200,
  maximumHistory: 200,
  scale: 1,
  memoryUpdateInterval: 100,
  memoryMaxHistory: 60 * 10,

  FONT_FAMILY: 'Arial',
  COLOR_FPS_BAR: '#34cfa2',
  COLOR_FPS_AVG: '#FFF',
  COLOR_TEXT_LABEL: '#FFF',
  COLOR_TEXT_TO_LOW: '#eee207',
  COLOR_TEXT_BAD: '#d34646',
  COLOR_TEXT_TARGET: '#d249dd',
  COLOR_BG: '#333333',
};

export let stats: GameStats = {begin: () => null, end: () => null} as unknown as GameStats;
window.addEventListener('load', () => {
  const game = new Ph.Game({
    title: 'Aventura de Natal - Snowboard',
    version: '1.2.0',
    type: Ph.AUTO,
    backgroundColor: '#ffffff',
    disableContextMenu: true,
    parent: 'phaser-wrapper',
    input: {
      activePointers: 4,
    },
    dom: {
      createContainer: true,
    },
    fps: {
      min: 55,
      target: 60,
      smoothStep: true,
    },
    scale: {
      mode: Ph.Scale.FIT,
      autoCenter: Ph.Scale.CENTER_BOTH,
      width: DEFAULT_WIDTH * RESOLUTION_SCALE,
      height: DEFAULT_HEIGHT * RESOLUTION_SCALE,
    },
    scene: [PreloadScene, GameScene, GameUIScene],
  });

  if (DEBUG) {
    stats = new GameStats(config);
    document.body.appendChild(stats.dom);
  }
});

export {
  DEBUG,
  DEFAULT_ZOOM,
  KEY_LEVEL_CURRENT,
  KEY_USER_ID,
  KEY_USER_NAME,
  KEY_USER_SCORES,
  LevelKeys,
  LEVELS,
  RESOLUTION_SCALE,
  SETTINGS_KEY_DEBUG,
  SETTINGS_KEY_DEBUG_ZOOM,
  SETTINGS_KEY_RESOLUTION,
  SETTINGS_KEY_VOLUME_MUSIC,
  SETTINGS_KEY_VOLUME_SFX,
};

export const DEFAULT_WIDTH = 1280;
export const DEFAULT_HEIGHT = 720;
export const POINTS_PER_COIN = 100;
export const LEVEL_SUCCESS_BONUS_POINTS = 5000;
export const BASE_FLIP_POINTS = 200;
export let secretModeActive = false;
export const setSecretModeActive = (val: boolean) => { secretModeActive = val; };
export const getSecretMultiplier = (): number => (secretModeActive ? 5 : 1);
export const TRICK_POINTS_COMBO_FRACTION = 0.2;
export const HEAD_MAX_IMPULSE = 8;
