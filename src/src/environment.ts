const resolveEnv = (value: string | undefined, fallback: string): string => {
  if (!value || value.includes('<get-from-firebase>')) return fallback;
  return value;
};

const SERVER_LEADERBOARD_URL = process.env.SERVER_LEADERBOARD_URL || '/api/leaderboard';
const FIREBASE_LEADERBOARD_ENABLED =
  process.env.FIREBASE_LEADERBOARD_ENABLED === undefined
    ? true
    : process.env.FIREBASE_LEADERBOARD_ENABLED.toLowerCase() === 'true';

const FIREBASE_API_KEY = resolveEnv(process.env.FIREBASE_API_KEY, 'AIzaSyCGK3vhpkjnNToSuN-3tFgUHhVsMzuo_jc');
const FIREBASE_AUTH_DOMAIN = resolveEnv(process.env.FIREBASE_AUTH_DOMAIN, 'snowsurf-f4cb6.firebaseapp.com');
const FIREBASE_DATABASE_URL = resolveEnv(process.env.FIREBASE_DATABASE_URL, 'https://snowsurf-f4cb6-default-rtdb.firebaseio.com');
const FIREBASE_PROJECT_ID = resolveEnv(process.env.FIREBASE_PROJECT_ID, 'snowsurf-f4cb6');
const FIREBASE_STORAGE_BUCKET = resolveEnv(process.env.FIREBASE_STORAGE_BUCKET, 'snowsurf-f4cb6.firebasestorage.app');
const FIREBASE_MESSAGING_SENDER_ID = resolveEnv(process.env.FIREBASE_MESSAGING_SENDER_ID, '977754391945');
const FIREBASE_APP_ID = resolveEnv(process.env.FIREBASE_APP_ID, '1:977754391945:web:d15a78321a05b642f84d58');
const FIREBASE_MEASUREMENT_ID = resolveEnv(process.env.FIREBASE_MEASUREMENT_ID, 'G-Y8KQLMTEYX');

export const env = {
  SERVER_LEADERBOARD_URL,
  FIREBASE_LEADERBOARD_ENABLED,
  FIREBASE_API_KEY,
  FIREBASE_AUTH_DOMAIN,
  FIREBASE_DATABASE_URL,
  FIREBASE_PROJECT_ID,
  FIREBASE_STORAGE_BUCKET,
  FIREBASE_MESSAGING_SENDER_ID,
  FIREBASE_APP_ID,
  FIREBASE_MEASUREMENT_ID,
};
