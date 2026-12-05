import * as Ph from 'phaser';
import {
  DEBUG,
  getSecretMultiplier,
  DEFAULT_WIDTH,
  KEY_LEVEL_CURRENT,
  leaderboardService,
  LEVEL_SUCCESS_BONUS_POINTS,
  LevelKeys,
  POINTS_PER_COIN,
  SceneKeys,
  SETTINGS_KEY_RESOLUTION,
  SETTINGS_KEY_VOLUME_MUSIC,
  SETTINGS_KEY_VOLUME_SFX,
} from '../index';
import {IComboTrickScore, IScore} from '../components/State';
import {calculateTotalScore} from '../util/calculateTotalScore';
import {getCurrentLevel} from '../util/getCurrentLevel';


export enum PanelIds {
  PANEL_PLAYER_NAME = 'panel-player-name',
  PANEL_PAUSE_MENU = 'panel-pause-menu',
  PANEL_SELECT_LEVEL = 'panel-select-level',
  PANEL_LEADERBOARDS = 'panel-leaderboards',
  PANEL_HOW_TO_PLAY = 'panel-how-to-play',
  PANEL_SETTINGS = 'panel-settings',
  PANEL_CREDITS = 'panel-credits',
  PANEL_YOUR_SCORE = 'panel-your-score',
  NONE = 'none',
}


enum HudIds {
  HUD_DISTANCE = 'hud-distance',
  HUD_COMBO = 'hud-combo',
  HUD_SCORE = 'hud-score',
}

const SESSION_NAME_CONFIRMED_KEY = 'snowboarding_game_name_confirmed_session';


export default class GameUIScene extends Ph.Scene {
  private observer: Phaser.Events.EventEmitter;
  private restartGame: () => void;

  private music: Phaser.Sound.BaseSound;
  private sfx_jump_start: Phaser.Sound.BaseSound;
  private sfx_pickup_present: Phaser.Sound.BaseSound;
  private sfx_death: Phaser.Sound.BaseSound;
  private sfx_grunt: Phaser.Sound.BaseSound;
  private sfx_applause: Phaser.Sound.BaseSound;
  private sfx_game_over_demon: Phaser.Sound.BaseSound;

  private comboLeewayChart: Ph.GameObjects.Graphics;
  private resolutionMod: number;

  private panels: HTMLElement[] = [];
  private panelPlayerName: HTMLElement | null;
  private panelPauseMenu: HTMLElement | null;
  private panelLeaderboards: HTMLElement | null;
  private panelSelectLevel: HTMLElement | null;
  private panelHowToPlay: HTMLElement | null;
  private panelSettings: HTMLElement | null;
  private panelCredits: HTMLElement | null;
  private panelYourScore: HTMLElement | null;

  private hudDistance: HTMLElement | null;
  private hudCombo: HTMLElement | null;
  private hudScore: HTMLElement | null;

  private pendingScore: IScore | null = null;
  private crashed: boolean = false;
  private finished: boolean = false;
  private previousPanel: PanelIds = PanelIds.PANEL_PAUSE_MENU;
  private viewedLeaderboardLevel: LevelKeys = LevelKeys.level_001;
  private unsubscribeLeaderboard: (() => void) | null = null;
  private unsubscribeEndRank: (() => void) | null = null;

  constructor() {
    super({key: SceneKeys.GAME_UI_SCENE});
  }

  init([observer, restartGameCB]: [Ph.Events.EventEmitter, () => void]) {
    this.observer = observer;
    this.restartGame = restartGameCB;
    this.resolutionMod = this.game.canvas.width / DEFAULT_WIDTH;
    this.crashed = false;
    this.finished = false;
    this.pendingScore = null;
  }

  create() {
    const musicVolume = Number(localStorage.getItem(SETTINGS_KEY_VOLUME_MUSIC) || 80) / 100;
    this.music = this.sound.add('riverside_ride', {loop: true, volume: musicVolume * 0.3, rate: 0.95, delay: 1, detune: 0});
    if (this.sound.locked) {
      this.sound.once(Ph.Sound.Events.UNLOCKED, () => {
        if (this.music && !this.crashed && !this.finished) this.music.play();
      });
    } else {
      try { this.music.play(); } catch (e) { console.warn('Áudio aguardando interação:', e); }
    }
    const sfxVolume = Number(localStorage.getItem(SETTINGS_KEY_VOLUME_SFX) || 80) / 100;
    this.sfx_jump_start = this.sound.add('boink', {detune: -200, volume: sfxVolume});
    this.sfx_pickup_present = this.sound.add('pickup_present', {detune: 100, rate: 1.1, volume: sfxVolume});
    this.sfx_death = this.sound.add('death', {detune: 700, rate: 1.25, volume: sfxVolume});
    this.sfx_grunt = this.sound.add('grunt', {detune: 700, rate: 1.25, volume: sfxVolume * 0.6});
    this.sfx_applause = this.sound.add('applause', {detune: 0, rate: 1, volume: sfxVolume * 0.6});
    this.sfx_game_over_demon = this.sound.add('game_over_demon', {detune: 0, rate: 0.95, volume: sfxVolume * 0.6});

    const screenCenterX = this.cameras.main.worldView.x + this.cameras.main.width / 2;

    const currentLevel = getCurrentLevel();
    this.viewedLeaderboardLevel = currentLevel;
    leaderboardService.setLevel(currentLevel);
    this.initDomUi();

    this.observer.on('toggle_pause', (paused, activePanel) => {
      if (paused && activePanel === PanelIds.PANEL_LEADERBOARDS) {
        this.previousPanel = PanelIds.NONE;
        this.openLeaderboards(getCurrentLevel(), PanelIds.NONE);
        return;
      }
      this.setPanelVisibility(paused ? activePanel : PanelIds.NONE);
    });
    this.observer.on('quick_restart', () => this.playAgain());
    this.observer.on('jump_start', () => this.sfx_jump_start.play({delay: 0.15, detune: -200, rate: 1}));
    this.observer.on('pickup_present', total => {
      if (this.hudDistance) this.hudDistance.innerText = String(total) + 'x';
      this.sfx_pickup_present.play();
    });
    this.observer.on('combo_change', (accumulated, multiplier) => {
      if (this.hudCombo) this.hudCombo.innerText = accumulated ? (accumulated + 'x' + multiplier) : '-';
    });
    this.observer.on('score_change', score => {
      if (this.hudScore) this.hudScore.innerText = String(calculateTotalScore(score));
    });

    this.comboLeewayChart = this.add.graphics();
    this.observer.on('combo_leeway_update', (value) => {
      this.comboLeewayChart
        .clear()
        .fillStyle(0xffffff)
        .slice(screenCenterX, 72 * this.resolutionMod, 12 * this.resolutionMod, value, Math.PI * 1.5)
        .fillPath();
    });

    this.observer.on('enter_crashed', (score: IScore) => {
      this.pendingScore = score;
      this.crashed = true;
      this.sfx_death.play();
      this.sfx_grunt.play();
      if (this.finished) return;
      this.comboLeewayChart.clear();
      if (this.hudCombo) this.hudCombo.innerText = '-';
      this.sfx_game_over_demon.play();
      this.tweens.add({
        targets: this.music,
        volume: 0.0,
        detune: -500,
        rate: 0.5,
        duration: 750,
        onComplete: async () => {
          this.music.stop();
          await this.updateYourScorePanelData(score);
          this.setPanelVisibility(PanelIds.PANEL_YOUR_SCORE);
        },
      });
    });

    this.observer.on('level_finish', (score: IScore) => {
      if (this.crashed) return;
      this.pendingScore = score;
      this.finished = true;
      this.sfx_applause.play();
      this.comboLeewayChart.clear();
      this.tweens.add({
        targets: this.music,
        volume: 0,
        duration: 2000,
        onComplete: async () => {
          this.music.stop();
          await this.updateYourScorePanelData(score);
          this.setPanelVisibility(PanelIds.PANEL_YOUR_SCORE);
        },
      });
    });

    this.events.once(Ph.Scenes.Events.SHUTDOWN, () => {
      this.clearLeaderboardSubscriptions();
    });

    // Exige/confirma o nome do jogador antes de começar a partida
    const savedName = leaderboardService.getSavedPlayerName();
    const confirmedInSession = sessionStorage.getItem(SESSION_NAME_CONFIRMED_KEY) === '1';
    if (!savedName || !confirmedInSession) {
      this.openPlayerNamePanel(true);
    }
  }

  update() {}

  private clearLeaderboardSubscriptions() {
    if (this.unsubscribeLeaderboard) {
      this.unsubscribeLeaderboard();
      this.unsubscribeLeaderboard = null;
    }
    if (this.unsubscribeEndRank) {
      this.unsubscribeEndRank();
      this.unsubscribeEndRank = null;
    }
  }

  private openPlayerNamePanel(lockPreGame: boolean) {
    const input = document.getElementById('pregame-username') as HTMLInputElement | null;
    const errorEl = document.getElementById('pregame-name-error');
    const savedName = leaderboardService.getSavedPlayerName();

    if (errorEl) errorEl.classList.add('hidden');
    if (input) {
      input.value = savedName;
      input.setAttribute('value', savedName);
    }

    if (lockPreGame) {
      this.observer.emit('pregame_lock', true);
    } else {
      this.observer.emit('set_paused', true);
    }

    this.setPanelVisibility(PanelIds.PANEL_PLAYER_NAME);
    setTimeout(() => input?.focus(), 80);
  }

  private async confirmPlayerNameAndStart() {
    const input = document.getElementById('pregame-username') as HTMLInputElement | null;
    const errorEl = document.getElementById('pregame-name-error');
    const rawValue = (input?.value || '').trim();

    if (rawValue.length < 2) {
      if (errorEl) {
        errorEl.innerText = 'Digite um nome com pelo menos 2 caracteres.';
        errorEl.classList.remove('hidden');
      }
      input?.focus();
      return;
    }

    if (errorEl) errorEl.classList.add('hidden');
    await leaderboardService.setPlayerName(rawValue);
    sessionStorage.setItem(SESSION_NAME_CONFIRMED_KEY, '1');

    const soundManager = this.sound as Ph.Sound.WebAudioSoundManager;
    if (soundManager.context && soundManager.context.state === 'suspended') {
      soundManager.context.resume().catch(() => {});
    }
    if (this.music && !this.music.isPlaying && !this.crashed && !this.finished) {
      try { this.music.play(); } catch (_) {}
    }

    this.setPanelVisibility(PanelIds.NONE);
    this.observer.emit('resume_game');
  }

  private openLeaderboards(level: LevelKeys, returnTo: PanelIds) {
    this.previousPanel = returnTo;
    this.viewedLeaderboardLevel = level;
    this.updateLeaderboardTabsUI(level);
    this.setPanelVisibility(PanelIds.PANEL_LEADERBOARDS);

    if (this.unsubscribeLeaderboard) {
      this.unsubscribeLeaderboard();
      this.unsubscribeLeaderboard = null;
    }

    this.unsubscribeLeaderboard = leaderboardService.subscribeToLevel(level, (scores, isOnline) => {
      this.renderLeaderboardRows(scores, isOnline);
    });
  }

  private updateLeaderboardTabsUI(activeLevel: LevelKeys) {
    const tabs = document.querySelectorAll('.lb-level-tab');
    tabs.forEach((tab) => {
      const el = tab as HTMLElement;
      if (el.dataset.level === activeLevel) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });
  }

  private initDomUi(): Ph.GameObjects.DOMElement {
    const screenCenterX = this.cameras.main.worldView.x + this.cameras.main.width / 2;
    const screenCenterY = this.cameras.main.worldView.y + this.cameras.main.height / 2;

    const element = this.add.dom(screenCenterX, screenCenterY).createFromCache('dom_game_ui');
    element.setScale(this.resolutionMod).addListener('click');

    const val = localStorage.getItem(SETTINGS_KEY_RESOLUTION) || '1';
    const radios: HTMLInputElement[] = Array.from(document.querySelectorAll('#settings-form input[name="resolution"]'));
    for (const radio of radios) if (radio.value === val) radio.checked = true;
    const valVolumeMusic = localStorage.getItem(SETTINGS_KEY_VOLUME_MUSIC) || '80';
    const inputVolumeMusic: HTMLInputElement | null = document.querySelector('#settings-form input[name="volumeMusic"]');
    if (inputVolumeMusic) inputVolumeMusic.value = valVolumeMusic;
    const valVolumeSfx = localStorage.getItem(SETTINGS_KEY_VOLUME_SFX) || '80';
    const inputVolumeSfx: HTMLInputElement | null = document.querySelector('#settings-form input[name="volumeSfx"]');
    if (inputVolumeSfx) inputVolumeSfx.value = valVolumeSfx;

    const browser = this.sys.game.device.browser;
    if (!(browser.chrome || browser.edge || browser.opera)) {
      const elUnsupportedBrowserNotice = document.getElementById('unsupported-browser-notice');
      if (elUnsupportedBrowserNotice) {
        elUnsupportedBrowserNotice.classList.remove('hidden');
      }
    }

    const elPauseIcon = document.getElementById('pause-game-icon');
    const elHowToPlayIcon = document.getElementById('how-to-play-icon');
    const elLeaderboardHudIcon = document.getElementById('leaderboard-hud-icon');
    if (elPauseIcon && elHowToPlayIcon) {
      setTimeout(() => {
        const anyPanelOpen = this.panels.some((p) => !p.classList.contains('hidden'));
        if (!anyPanelOpen) {
          elPauseIcon.classList.remove('hidden');
          elHowToPlayIcon.classList.remove('hidden');
          elLeaderboardHudIcon?.classList.remove('hidden');
        }
      }, 250);
    }

    this.panelPlayerName = document.getElementById(PanelIds.PANEL_PLAYER_NAME);
    this.panelPauseMenu = document.getElementById(PanelIds.PANEL_PAUSE_MENU);
    this.panelSelectLevel = document.getElementById(PanelIds.PANEL_SELECT_LEVEL);
    this.panelHowToPlay = document.getElementById(PanelIds.PANEL_HOW_TO_PLAY);
    this.panelLeaderboards = document.getElementById(PanelIds.PANEL_LEADERBOARDS);
    this.panelSettings = document.getElementById(PanelIds.PANEL_SETTINGS);
    this.panelCredits = document.getElementById(PanelIds.PANEL_CREDITS);
    this.panelYourScore = document.getElementById(PanelIds.PANEL_YOUR_SCORE);

    this.hudDistance = document.getElementById(HudIds.HUD_DISTANCE);
    this.hudCombo = document.getElementById(HudIds.HUD_COMBO);
    this.hudScore = document.getElementById(HudIds.HUD_SCORE);

    if (!this.panelPlayerName) throw new Error('panelPlayerName not found');
    if (!this.panelPauseMenu) throw new Error('panelPauseMenu not found');
    if (!this.panelSelectLevel) throw new Error('panelSelectLevel not found');
    if (!this.panelHowToPlay) throw new Error('panelHowToPlay not found');
    if (!this.panelLeaderboards) throw new Error('panelLeaderboards not found');
    if (!this.panelSettings) throw new Error('panelSettings not found');
    if (!this.panelCredits) throw new Error('panelCredits not found');
    if (!this.panelYourScore) throw new Error('panelYourScore not found');

    if (!this.hudDistance) throw new Error('hudDistance not found');
    if (!this.hudCombo) throw new Error('hudCombo not found');
    if (!this.hudScore) throw new Error('hudScore not found');

    this.panels = [
      this.panelPlayerName,
      this.panelPauseMenu,
      this.panelSelectLevel,
      this.panelHowToPlay,
      this.panelLeaderboards,
      this.panelSettings,
      this.panelCredits,
      this.panelYourScore,
    ];

    // Permite confirmar o nome apertando Enter no teclado
    const pregameInput = document.getElementById('pregame-username') as HTMLInputElement | null;
    pregameInput?.addEventListener('keydown', (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        this.confirmPlayerNameAndStart();
      }
    });

    element.on('click', async (evt) => {
      const targetEl = (evt.target as HTMLElement)?.closest('[id]') as HTMLElement | null;
      const targetId = targetEl?.id || evt.target.id;

      // Abas de nível dentro do Placar de Líderes
      if (targetEl?.classList.contains('lb-level-tab') && targetEl.dataset.level) {
        const selectedLvl = targetEl.dataset.level as LevelKeys;
        this.openLeaderboards(selectedLvl, this.previousPanel);
        return;
      }

      switch (targetId) {
        case 'btn-start-game': {
          await this.confirmPlayerNameAndStart();
          break;
        }
        case 'btn-pregame-leaderboards': {
          const input = document.getElementById('pregame-username') as HTMLInputElement | null;
          if (input && input.value.trim().length >= 2) {
            await leaderboardService.setPlayerName(input.value.trim());
          }
          this.openLeaderboards(getCurrentLevel(), PanelIds.PANEL_PLAYER_NAME);
          break;
        }
        case 'btn-change-player-name': {
          this.openPlayerNamePanel(false);
          break;
        }
        case 'btn-goto-pause-menu': {
          this.setPanelVisibility(PanelIds.PANEL_PAUSE_MENU);
          break;
        }
        case 'btn-leaderboards-back': {
          if (this.unsubscribeLeaderboard) {
            this.unsubscribeLeaderboard();
            this.unsubscribeLeaderboard = null;
          }
          if (this.previousPanel === PanelIds.NONE) {
            this.setPanelVisibility(PanelIds.NONE);
            this.observer.emit('resume_game');
          } else {
            this.setPanelVisibility(this.previousPanel);
          }
          break;
        }
        case 'btn-resume-game': {
          this.setPanelVisibility(PanelIds.NONE);
          this.observer.emit('resume_game');
          break;
        }
        case 'btn-goto-select-level': {
          const backBtn = document.querySelector('#panel-select-level #btn-goto-pause-menu');
          backBtn && (this.crashed ? backBtn.classList.add('hidden') : backBtn.classList.remove('hidden'));
          this.setPanelVisibility(PanelIds.PANEL_SELECT_LEVEL);
          break;
        }
        case 'btn-goto-how-to-play': {
          this.setPanelVisibility(PanelIds.PANEL_HOW_TO_PLAY);
          break;
        }
        case 'btn-goto-leaderboards': {
          this.openLeaderboards(getCurrentLevel(), PanelIds.PANEL_PAUSE_MENU);
          break;
        }
        case 'btn-score-leaderboards': {
          this.openLeaderboards(this.pendingScore?.level || getCurrentLevel(), PanelIds.PANEL_YOUR_SCORE);
          break;
        }
        case 'leaderboard-hud-icon': {
          if (this.panelLeaderboards?.classList.contains('hidden')) {
            this.observer.emit('leaderboards_icon_pressed');
          }
          break;
        }
        case 'btn-goto-settings': {
          this.setPanelVisibility(PanelIds.PANEL_SETTINGS);
          break;
        }
        case 'btn-goto-credits': {
          this.setPanelVisibility(PanelIds.PANEL_CREDITS);
          break;
        }
        case 'pause-game-icon': {
          if (this.panelPauseMenu?.classList.contains('hidden')) {
            this.observer.emit('pause_game_icon_pressed');
          }
          break;
        }
        case 'how-to-play-icon': {
          if (this.panelPauseMenu?.classList.contains('hidden')) {
            this.observer.emit('how_to_play_icon_pressed');
          }
          break;
        }
        case 'btn-score-submit': {
          const submitScoreForm = document.querySelector('.submit-score');
          const nameInput: HTMLInputElement | null = document.getElementById('username') as HTMLInputElement;
          const name = nameInput?.value?.trim();
          if (name && this.pendingScore && submitScoreForm) {
            await leaderboardService.setPlayerName(name);
            sessionStorage.setItem(SESSION_NAME_CONFIRMED_KEY, '1');
            await leaderboardService.submit(this.pendingScore);
            submitScoreForm.classList.add('hidden');
          }
          break;
        }
        case 'btn-save-settings': {
          evt.preventDefault();
          const settingsForm = this.panelSettings?.querySelector('form');
          if (settingsForm) {
            localStorage.setItem(SETTINGS_KEY_RESOLUTION, settingsForm.resolution.value || '1');
            localStorage.setItem(SETTINGS_KEY_VOLUME_MUSIC, settingsForm.volumeMusic.value);
            localStorage.setItem(SETTINGS_KEY_VOLUME_SFX, settingsForm.volumeSfx.value);
            location.reload();
          }
          break;
        }
        case 'btn-play-again': {
          this.playAgain();
          break;
        }
        case 'level_001':
        case 'level_002':
        case 'level_003':
        case 'level_004': {
          localStorage.setItem(KEY_LEVEL_CURRENT, targetId);
          leaderboardService.setLevel(targetId as LevelKeys);
          this.playAgain();
          break;
        }
        default: {
          DEBUG && console.log('non-interactable target id', targetId);
        }
      }
    });

    return element;
  }

  private playAgain() {
    this.clearLeaderboardSubscriptions();
    this.sound.stopAll();
    this.crashed = false;
    this.finished = false;
    this.restartGame();
  }

  private setPanelVisibility(panelId: PanelIds) {
    const elPauseIcon = document.getElementById('pause-game-icon');
    const elHowtoPlay = document.getElementById('how-to-play-icon');
    const elLeaderboardHud = document.getElementById('leaderboard-hud-icon');

    if (elPauseIcon && elHowtoPlay) {
      if (panelId === PanelIds.NONE) {
        elPauseIcon.classList.remove('hidden');
        elHowtoPlay.classList.remove('hidden');
        elLeaderboardHud?.classList.remove('hidden');
      } else {
        elPauseIcon.classList.add('hidden');
        elHowtoPlay.classList.add('hidden');
        elLeaderboardHud?.classList.add('hidden');
      }
    }

    this.panels.forEach(p => {
      if (p.id === panelId) {
        p.classList.remove('hidden');
      } else {
        p.classList.add('hidden');
      }
    });
  }

  private async updateYourScorePanelData(score: IScore) {
    if (!this.panelYourScore) return;

    const elDistance = document.getElementById('your-score-distance');
    const elCoins = document.getElementById('your-score-coins');
    const elTricks = document.getElementById('your-score-trick-score');
    const elBonus = document.getElementById('your-score-bonus');
    const elTricksBestCombo = document.getElementById('your-score-best-combo');
    const elTotal = document.getElementById('your-score-total');
    const elUsername = document.getElementById('username') as HTMLInputElement;
    const elSubmitScoreForm = document.querySelector('.submit-score');

    score.finishedLevel
      ? this.panelYourScore.classList.add('succeeded')
      : this.panelYourScore.classList.remove('succeeded');

    const elScoreTitle = this.panelYourScore.querySelector('.panel-title') as HTMLElement | null;
    if (elScoreTitle) {
      elScoreTitle.innerText = score.finishedLevel ? 'Nível Concluído!' : 'Sua Pontuação';
    }

    const comboScores = score.trickScoreLog.filter(s => s.type === 'combo') as IComboTrickScore[];
    const bestCombo = comboScores.length ? Math.max(...comboScores.map(s => s.accumulator * s.multiplier)) : 0;
    if (elDistance) elDistance.innerText = String(score.distance) + 'm';
    if (elCoins) elCoins.innerText = `${score.coins}x${POINTS_PER_COIN * getSecretMultiplier()}`;
    if (elTricks) elTricks.innerText = String(score.trickScore * getSecretMultiplier());
    if (elBonus) elBonus.innerText = String((score.finishedLevel ? LEVEL_SUCCESS_BONUS_POINTS : 0) * getSecretMultiplier());
    if (elTricksBestCombo) elTricksBestCombo.innerText = String(bestCombo * getSecretMultiplier());
    if (elTotal) elTotal.innerText = String(calculateTotalScore(score));

    const savedName = leaderboardService.getSavedPlayerName();
    const playerId = leaderboardService.getPlayerId();

    if (!savedName) {
      elSubmitScoreForm?.classList.remove('hidden');
      if (elUsername) {
        elUsername.value = '';
        elUsername.setAttribute('value', '');
      }
    } else {
      elSubmitScoreForm?.classList.add('hidden');
      await leaderboardService.submit(score);
    }

    const note: HTMLElement | null = document.querySelector('.submit-score-offline-info');
    if (note) {
      if (leaderboardService.serverAvailable) {
        note.classList.add('hidden');
      } else {
        note.classList.remove('hidden');
      }
    }

    // Atualiza a posição do jogador no ranking em tempo real enquanto a tela final estiver aberta
    if (this.unsubscribeEndRank) {
      this.unsubscribeEndRank();
      this.unsubscribeEndRank = null;
    }

    this.unsubscribeEndRank = leaderboardService.subscribeToLevel(score.level, (scores) => {
      const yourRank = scores.findIndex(s => s.userID === playerId || (savedName && s.userName === savedName));
      const elYourRank = document.getElementById('your-score-rank-value');
      if (elYourRank) {
        elYourRank.innerText = (yourRank !== -1 && scores.length)
          ? `${yourRank + 1}/${scores.length}`
          : `-/${scores.length || 0}`;
      }
    });
  }

  private renderLeaderboardRows(rawScores: IScore[], isOnline: boolean) {
    const note: HTMLElement | null = document.querySelector('.leaderboard-note');
    const liveBadge: HTMLElement | null = document.getElementById('leaderboard-live-badge');

    if (note) {
      if (isOnline) {
        note.classList.add('hidden');
      } else {
        note.classList.remove('hidden');
      }
    }

    if (liveBadge) {
      liveBadge.innerText = isOnline ? '● AO VIVO' : '● OFFLINE';
      liveBadge.className = isOnline ? 'lb-status-badge online' : 'lb-status-badge offline';
    }

    const leaderboardItemTemplate = document.getElementById('leaderboard-item-template') as HTMLTemplateElement | null;
    const leaderboardItemContainer = document.getElementById('leaderboard-item-container');

    if (!this.panelLeaderboards || !leaderboardItemTemplate || !leaderboardItemContainer) return;

    const playerId = leaderboardService.getPlayerId();
    const localPlayerUsername = leaderboardService.getSavedPlayerName();

    const scores: IScore[] = [...rawScores]
      .map(s => ({...s, total: typeof s.total === 'number' ? s.total : calculateTotalScore(s as IScore, false)} as IScore))
      .sort((a, b) => Number(b.total) - Number(a.total));

    leaderboardItemContainer.innerHTML = '';

    if (scores.length === 0) {
      const emptyMsg = document.createElement('div');
      emptyMsg.className = 'leaderboard-empty';
      emptyMsg.innerText = 'Nenhuma pontuação registrada neste nível ainda. Seja o primeiro!';
      leaderboardItemContainer.appendChild(emptyMsg);
      return;
    }

    for (const [i, score] of scores.entries()) {
      const displayName = score.userName || 'Jogador';
      const clone = leaderboardItemTemplate.content.cloneNode(true) as HTMLElement;
      const rowEl = clone.querySelector('.leaderboard-item') as HTMLElement | null;
      const cloneElRank = clone.querySelector('#leaderboard-item-rank') as HTMLElement | null;
      const cloneElUsername = clone.querySelector('#leaderboard-item-username') as HTMLElement | null;
      const cloneElScore = clone.querySelector('#leaderboard-item-score') as HTMLElement | null;

      if (cloneElRank) {
        cloneElRank.innerText = i === 0 ? '1º' : i === 1 ? '2º' : i === 2 ? '3º' : `${i + 1}º`;
      }
      if (rowEl && i < 3) {
        rowEl.classList.add(`top-${i + 1}`);
      }
      if (cloneElUsername) cloneElUsername.innerText = String(displayName);
      if (cloneElScore) cloneElScore.innerText = String(score.total ?? calculateTotalScore(score as IScore));

      const isCurrentPlayer = score.userID === playerId || (Boolean(localPlayerUsername) && score.userName === localPlayerUsername);
      if (cloneElUsername && isCurrentPlayer) {
        cloneElUsername.classList.add('your-own-score');
      }

      leaderboardItemContainer.appendChild(clone);
    }
  }
}
