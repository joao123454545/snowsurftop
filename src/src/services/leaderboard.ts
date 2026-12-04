import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/database';
import 'firebase/compat/analytics';
import {env} from '../environment';
import {DEBUG, KEY_LEVEL_CURRENT, KEY_USER_ID, KEY_USER_NAME, KEY_USER_SCORES, LevelKeys, LEVELS} from '../constants';
import {calculateTotalScore} from '../util/calculateTotalScore';
import {pseudoRandomId} from '../util/pseudoRandomId';
import {IScore} from '../components/State';
import {getCurrentLevel} from '../util/getCurrentLevel';

export type LeaderboardUpdateCallback = (scores: IScore[], isOnline: boolean) => void;

export class LeaderboardService {
  auth: firebase.auth.Auth | null = null;
  db: firebase.database.Database | null = null;
  currentLevel: LevelKeys;
  serverAvailable: boolean = false;
  firebaseReady: boolean = false;

  private scoresCache: Map<LevelKeys, IScore[]> = new Map();
  private levelListeners: Map<LevelKeys, (snapshot: firebase.database.DataSnapshot) => void> = new Map();
  private subscribers: Map<LevelKeys, Set<LeaderboardUpdateCallback>> = new Map();

  constructor() {
    this.ensurePlayerId();
    this.currentLevel = getCurrentLevel();

    if (env.FIREBASE_LEADERBOARD_ENABLED && env.FIREBASE_API_KEY && env.FIREBASE_PROJECT_ID) {
      try {
        const databaseURL =
          env.FIREBASE_DATABASE_URL && !env.FIREBASE_DATABASE_URL.includes('<get-from-firebase>')
            ? env.FIREBASE_DATABASE_URL
            : `https://${env.FIREBASE_PROJECT_ID}-default-rtdb.firebaseio.com`;

        const firebaseConfig = {
          apiKey: env.FIREBASE_API_KEY,
          authDomain: env.FIREBASE_AUTH_DOMAIN,
          databaseURL,
          projectId: env.FIREBASE_PROJECT_ID,
          storageBucket: env.FIREBASE_STORAGE_BUCKET,
          messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID,
          appId: env.FIREBASE_APP_ID,
          measurementId: env.FIREBASE_MEASUREMENT_ID,
        };

        if (!firebase.apps.length) {
          firebase.initializeApp(firebaseConfig);
        }

        try {
          if (typeof window !== 'undefined' && env.FIREBASE_MEASUREMENT_ID) {
            firebase.analytics();
          }
        } catch (_) {}

        this.db = firebase.database();
        this.firebaseReady = true;
        this.serverAvailable = true;

        // Monitora status da conexão em tempo real com o Firebase Realtime Database
        this.db.ref('.info/connected').on('value', (snap) => {
          this.serverAvailable = Boolean(snap.val());
          const currentScores = this.scoresCache.get(this.currentLevel) || this.getLocalScores(this.currentLevel);
          this.notifySubscribers(this.currentLevel, currentScores);
        });

        // Autenticação anônima opcional (não bloqueia caso esteja desativada no console do Firebase)
        try {
          this.auth = firebase.auth();
          this.auth.onAuthStateChanged((user) => {
            DEBUG && console.log('Firebase auth state:', user?.uid);
          });
          if (!this.auth.currentUser) {
            this.auth.signInAnonymously().catch((err) => {
              DEBUG && console.warn('Auth anônimo opcional indisponível, usando ID local persistente:', err?.message);
            });
          }
        } catch (authErr) {
          DEBUG && console.warn('Firebase Auth ignorado:', authErr);
        }

        this.startRealtimeListener(this.currentLevel);
      } catch (err) {
        console.error('Erro ao inicializar Firebase Realtime Database:', err);
        this.firebaseReady = false;
        this.serverAvailable = false;
      }
    }
  }

  ensurePlayerId(): string {
    let playerId = localStorage.getItem(KEY_USER_ID);
    if (!playerId) {
      playerId = `player_${pseudoRandomId()}_${Date.now().toString(36)}`;
      localStorage.setItem(KEY_USER_ID, playerId);
    }
    return playerId;
  }

  getPlayerId(): string {
    return this.ensurePlayerId();
  }

  getSavedPlayerName(): string {
    return (localStorage.getItem(KEY_USER_NAME) || '').trim();
  }

  async setPlayerName(rawName: string): Promise<string> {
    const cleanName = rawName.trim().slice(0, 18) || `Jogador_${pseudoRandomId().slice(0, 4)}`;
    localStorage.setItem(KEY_USER_NAME, cleanName);

    if (this.auth?.currentUser) {
      this.auth.currentUser.updateProfile({displayName: cleanName}).catch(() => {});
    }

    // Sincroniza o novo nome nos recordes já existentes do jogador no Firebase Realtime Database
    if (this.firebaseReady && this.db) {
      const playerId = this.getPlayerId();
      try {
        const updates: Record<string, unknown> = {
          [`players/${playerId}/userName`]: cleanName,
          [`players/${playerId}/updatedAt`]: firebase.database.ServerValue.TIMESTAMP,
        };

        for (const lvl of LEVELS) {
          const cached = this.scoresCache.get(lvl);
          if (cached?.some((entry) => entry.userID === playerId)) {
            updates[`leaderboards/${lvl}/${playerId}/userName`] = cleanName;
          }
        }

        await this.db.ref().update(updates);
      } catch (err) {
        DEBUG && console.warn('Não foi possível sincronizar novo nome no Firebase:', err);
      }
    }

    return cleanName;
  }

  setLevel(level: LevelKeys) {
    this.currentLevel = level;
    localStorage.setItem(KEY_LEVEL_CURRENT, level);
    if (this.firebaseReady && this.db) {
      this.startRealtimeListener(level);
    }
  }

  /**
   * Inscreve a UI para receber atualizações ao vivo sempre que qualquer jogador pontuar.
   */
  subscribeToLevel(level: LevelKeys, callback: LeaderboardUpdateCallback): () => void {
    if (!this.subscribers.has(level)) {
      this.subscribers.set(level, new Set());
    }
    this.subscribers.get(level)!.add(callback);

    if (this.firebaseReady && this.db) {
      this.startRealtimeListener(level);
    }

    const initial = this.scoresCache.get(level) || this.getLocalScores(level);
    callback(initial, this.serverAvailable);

    return () => {
      const subs = this.subscribers.get(level);
      if (subs) {
        subs.delete(callback);
        if (subs.size === 0 && level !== this.currentLevel) {
          this.stopRealtimeListener(level);
        }
      }
    };
  }

  private startRealtimeListener(level: LevelKeys) {
    if (!this.firebaseReady || !this.db || this.levelListeners.has(level)) return;

    const query = this.db
      .ref(`leaderboards/${level}`)
      .orderByChild('total')
      .limitToLast(100);

    const handler = (snapshot: firebase.database.DataSnapshot) => {
      const list: IScore[] = [];
      snapshot.forEach((child) => {
        const val = child.val();
        if (val && typeof val === 'object') {
          list.push({
            ...val,
            userID: val.userID || child.key || undefined,
            level: val.level || level,
            total: typeof val.total === 'number' ? val.total : calculateTotalScore(val as IScore, false),
          });
        }
        return false;
      });

      list.sort((a, b) => Number(b.total || 0) - Number(a.total || 0));
      this.scoresCache.set(level, list);
      this.serverAvailable = true;
      this.notifySubscribers(level, list);
    };

    query.on('value', handler, (err) => {
      console.error(`Erro no listener em tempo real (${level}):`, err);
      this.serverAvailable = false;
      this.notifySubscribers(level, this.getLocalScores(level));
    });

    this.levelListeners.set(level, handler);
  }

  private stopRealtimeListener(level: LevelKeys) {
    const handler = this.levelListeners.get(level);
    if (handler && this.db) {
      this.db.ref(`leaderboards/${level}`).off('value', handler);
      this.levelListeners.delete(level);
    }
  }

  private notifySubscribers(level: LevelKeys, scores: IScore[]) {
    const subs = this.subscribers.get(level);
    if (!subs) return;
    subs.forEach((cb) => cb(scores, this.serverAvailable));
  }

  async getScores(level: LevelKeys = this.currentLevel || getCurrentLevel()): Promise<IScore[]> {
    if (this.scoresCache.has(level)) {
      return this.scoresCache.get(level)!;
    }

    if (this.firebaseReady && this.db) {
      try {
        this.startRealtimeListener(level);
        const snapshot = await this.db
          .ref(`leaderboards/${level}`)
          .orderByChild('total')
          .limitToLast(100)
          .once('value');

        const list: IScore[] = [];
        snapshot.forEach((child) => {
          const val = child.val();
          if (val && typeof val === 'object') {
            list.push({
              ...val,
              userID: val.userID || child.key || undefined,
              level: val.level || level,
              total: typeof val.total === 'number' ? val.total : calculateTotalScore(val as IScore, false),
            });
          }
          return false;
        });

        list.sort((a, b) => Number(b.total || 0) - Number(a.total || 0));
        this.scoresCache.set(level, list);
        this.serverAvailable = true;
        return list;
      } catch (err) {
        this.serverAvailable = false;
        DEBUG && console.warn('Falha ao ler Firebase, usando ranking local:', err);
      }
    }

    return this.getLocalScores(level);
  }

  async submit(score: IScore): Promise<boolean> {
    const playerId = this.getPlayerId();
    const userName = this.getSavedPlayerName() || score.userName || `Jogador_${pseudoRandomId().slice(0, 4)}`;
    const total = calculateTotalScore(score);

    const cleanScore: IScore = {
      id: pseudoRandomId(),
      timestamp: Date.now(),
      userID: playerId,
      userName,
      total,
      distance: score.distance || 0,
      coins: score.coins || 0,
      trickScore: score.trickScore || 0,
      trickScoreLog: [],
      finishedLevel: Boolean(score.finishedLevel),
      crashed: Boolean(score.crashed),
      level: score.level || this.currentLevel || getCurrentLevel(),
    };

    const isLocalRecord = this.saveScoreLocally(cleanScore);

    if (this.firebaseReady && this.db) {
      try {
        const entryRef = this.db.ref(`leaderboards/${cleanScore.level}/${playerId}`);
        const existingSnap = await entryRef.once('value');
        const existing = existingSnap.val();

        if (!existing || total > Number(existing.total || 0)) {
          await entryRef.set({
            ...cleanScore,
            updatedAt: firebase.database.ServerValue.TIMESTAMP,
          });
          this.serverAvailable = true;
          return true;
        } else if (existing.userName !== userName) {
          await entryRef.update({
            userName,
            updatedAt: firebase.database.ServerValue.TIMESTAMP,
          });
        }
        this.serverAvailable = true;
        return false;
      } catch (err) {
        this.serverAvailable = false;
        console.error('Erro ao salvar pontuação no Firebase Realtime Database:', err);
      }
    }

    return isLocalRecord;
  }

  private getLocalScores(level: LevelKeys): IScore[] {
    try {
      const localScoresMap = JSON.parse(localStorage.getItem(KEY_USER_SCORES) || '{}');
      const raw: IScore[] = Array.isArray(localScoresMap[level]) ? localScoresMap[level] : [];
      const bestByPlayer = new Map<string, IScore>();

      for (const s of raw) {
        const key = s.userID || s.userName || this.getPlayerId();
        const total = typeof s.total === 'number' ? s.total : calculateTotalScore(s, false);
        const prev = bestByPlayer.get(key);
        if (!prev || total > Number(prev.total || 0)) {
          bestByPlayer.set(key, {
            ...s,
            total,
            userID: key,
            userName: s.userName || this.getSavedPlayerName() || 'Jogador',
          });
        }
      }

      return Array.from(bestByPlayer.values()).sort((a, b) => Number(b.total || 0) - Number(a.total || 0));
    } catch {
      return [];
    }
  }

  private saveScoreLocally(score: IScore): boolean {
    let localScoresMap: Record<string, IScore[]> = {};
    try {
      localScoresMap = JSON.parse(localStorage.getItem(KEY_USER_SCORES) || '{}');
    } catch {
      localScoresMap = {};
    }
    const list = Array.isArray(localScoresMap[score.level]) ? localScoresMap[score.level] : [];
    const prevBest = list.reduce((max, item) => Math.max(max, Number(item.total || 0)), 0);
    list.push(score);
    localScoresMap[score.level] = list;
    localStorage.setItem(KEY_USER_SCORES, JSON.stringify(localScoresMap));
    return Number(score.total || 0) > prevBest;
  }
}
