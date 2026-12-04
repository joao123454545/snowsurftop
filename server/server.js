const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, '..', 'data');
const RANKING_FILE = path.join(DATA_DIR, 'ranking.json');
const DIST_DIR = path.join(__dirname, '..', 'dist');

app.use(express.json());
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

function ensureRankingFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(RANKING_FILE)) {
    const initialData = {
      updatedAt: new Date().toISOString(),
      levels: {
        level_001: [],
        level_002: [],
        level_003: [],
        level_004: []
      }
    };
    fs.writeFileSync(RANKING_FILE, JSON.stringify(initialData, null, 2), 'utf-8');
  }
}

function readRanking() {
  ensureRankingFile();
  try {
    const raw = fs.readFileSync(RANKING_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed.levels) parsed.levels = {};
    return parsed;
  } catch (err) {
    console.error('Erro ao ler ranking.json:', err);
    return { updatedAt: new Date().toISOString(), levels: {} };
  }
}

function writeRanking(data) {
  ensureRankingFile();
  data.updatedAt = new Date().toISOString();
  fs.writeFileSync(RANKING_FILE, JSON.stringify(data, null, 2), 'utf-8');
}

// Retorna o ranking de um nível específico (?level=level_001) ou todos os níveis
app.get('/api/leaderboard', (req, res) => {
  const data = readRanking();
  const level = req.query.level;
  if (level) {
    const scores = Array.isArray(data.levels[level]) ? data.levels[level] : [];
    return res.json({ level, scores, updatedAt: data.updatedAt });
  }
  return res.json(data);
});

// Download direto do arquivo ranking.json completo
app.get('/api/leaderboard/export', (req, res) => {
  ensureRankingFile();
  res.download(RANKING_FILE, 'ranking.json');
});

// Salva ou atualiza a melhor pontuação do jogador no nível
app.post('/api/leaderboard', (req, res) => {
  const score = req.body;
  if (!score || !score.level || typeof score.total !== 'number') {
    return res.status(400).json({ error: 'Dados de pontuação inválidos.' });
  }

  const data = readRanking();
  if (!Array.isArray(data.levels[score.level])) {
    data.levels[score.level] = [];
  }

  const levelScores = data.levels[score.level];
  const playerKey = score.userID || score.userName;
  const existingIndex = levelScores.findIndex(
    (s) => (s.userID && s.userID === playerKey) || (!s.userID && s.userName === score.userName)
  );

  let isNewRecord = false;
  if (existingIndex === -1) {
    levelScores.push(score);
    isNewRecord = true;
  } else if (score.total > (levelScores[existingIndex].total || 0)) {
    levelScores[existingIndex] = score;
    isNewRecord = true;
  } else if (score.userName && levelScores[existingIndex].userName !== score.userName) {
    levelScores[existingIndex].userName = score.userName;
  }

  // Ordena do maior para o menor
  levelScores.sort((a, b) => (b.total || 0) - (a.total || 0));
  data.levels[score.level] = levelScores;
  writeRanking(data);

  const rank = levelScores.findIndex(
    (s) => (s.userID && s.userID === playerKey) || s.userName === score.userName
  );

  return res.json({
    saved: true,
    isNewRecord,
    rank: rank !== -1 ? rank + 1 : null,
    totalPlayers: levelScores.length,
    scores: levelScores
  });
});

// Serve o jogo compilado (pasta dist)
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

ensureRankingFile();
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
  console.log(`Ranking salvo em: ${RANKING_FILE}`);
});
