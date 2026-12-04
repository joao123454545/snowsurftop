export const SETTINGS_KEY_DEBUG = 'snowboarding_game_debug';
export const SETTINGS_KEY_DEBUG_ZOOM = 'snowboarding_game_debug_zoom';
export const SETTINGS_KEY_RESOLUTION = 'snowboarding_game_resolution';
export const SETTINGS_KEY_VOLUME_MUSIC = 'snowboarding_game_volume_music';
export const SETTINGS_KEY_VOLUME_SFX = 'snowboarding_game_volume_sfx';

export const KEY_USER_ID = 'snowboarding_game_user_id';
export const KEY_USER_NAME = 'snowboarding_game_user_name';
export const KEY_USER_SCORES = 'snowboarding_game_user_scores_v3';
export const KEY_LEVEL_CURRENT = 'snowboarding_game_level_current';

export enum LevelKeys {
  level_001 = 'level_001',
  level_002 = 'level_002',
  level_003 = 'level_003',
  level_004 = 'level_004',
  level_005 = 'level_005',
}

export const LEVELS = [
  LevelKeys.level_001,
  LevelKeys.level_002,
  LevelKeys.level_003,
  LevelKeys.level_004,
];

export const DEBUG: boolean = Boolean(localStorage.getItem(SETTINGS_KEY_DEBUG));
export const DEFAULT_ZOOM: number = Number(localStorage.getItem(SETTINGS_KEY_DEBUG_ZOOM)) || 0.9;
export const RESOLUTION_SCALE: number = Number(localStorage.getItem(SETTINGS_KEY_RESOLUTION)) || 1;
