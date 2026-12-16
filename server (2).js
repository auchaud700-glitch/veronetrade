'use strict';
// Serveur sans aucune dépendance : Node.js 18+ suffit.
// Le serveur tire au sort lui-même (crypto), impose l'attente de 10 s et partage
// le même résultat à tous ceux qui appuient dans la même fenêtre de 10 s.
// Aucun résultat, secret ou nonce n'est jamais écrit dans les logs.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const COOL = 10000;                       // fenêtre de partage ET attente par visiteur
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const hex = (n) => crypto.randomBytes(n).toString('hex');

// Secret engagé à l'avance : on publie son empreinte (commit) AVANT chaque tirage.
let secret = hex(16);
let commit = sha(secret);
let round = null;                         // tirage en cours (valable 10 s)
let n = 0, buys = 0, sells = 0, history = '';
const lastByCid = new Map();              // cooldown par visiteur
const ipHits = new Map();                 // frein anti-abus par IP

function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
}
function sendJson(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 1024) { reject(new Error('too big')); req.destroy(); } });
    req.on('end', () => resolve(b));
    req.on('error', reject);
  });
}
function publicRound(r) {
  return {
    n: r.n, result: r.result, secret: r.secret, nonce: r.nonce, commit: r.commit,
    history, buys, sells, nextCommit: commit
  };
}

async function generate(req, res) {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) { return sendJson(res, 400, { error: 'bad_request' }); }
  const nonce = String((body && body.nonce) || ''), cid = String((body && body.cid) || '');
  if (!/^[0-9a-f]{16,64}$/.test(nonce) || !/^[0-9a-f]{8,64}$/.test(cid)) return sendJson(res, 400, { error: 'bad_request' });

  const now = Date.now();
  // Frein par IP (réseaux partagés : large, juste contre l'abus)
  const ip = clientIp(req);
  const hits = (ipHits.get(ip) || []).filter((t) => now - t < COOL);
  if (hits.length >= 12) return sendJson(res, 429, { error: 'cooldown', retryAfterMs: COOL });
  hits.push(now); ipHits.set(ip, hits);

  // Attente de 10 s imposée par le serveur, par visiteur
  const last = lastByCid.get(cid) || 0;
  if (now - last < COOL - 500) return sendJson(res, 429, { error: 'cooldown', retryAfterMs: COOL - (now - last) });
  lastByCid.set(cid, now);

  if (!round || now - round.at >= COOL) {
    // Nouveau tirage : résultat = parité du 1er octet de SHA-256(secret | nonce du visiteur)
    const h = sha(secret + '|' + nonce);
    const result = parseInt(h.slice(0, 2), 16) % 2 === 0 ? 'buy' : 'sell';
    n += 1;
    round = { n, result, at: now, secret, nonce, commit };
    history = (result === 'buy' ? 'B' : 'S') + history.slice(0, 9);
    if (result === 'buy') buys += 1; else sells += 1;
    secret = hex(16);                     // nouveau secret pour le tirage suivant
    commit = sha(secret);
  }
  sendJson(res, 200, publicRound(round));
}

const indexHtml = () => fs.readFileSync(path.join(__dirname, 'public', 'index.html'));

http.createServer(async (req, res) => {
  try {
    const url = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && url === '/healthz') { res.writeHead(200); return res.end('ok'); }
    if (req.method === 'GET' && url === '/api/commit') return sendJson(res, 200, { commit });
    if (req.method === 'POST' && url === '/api/generate') return await generate(req, res);
    if (req.method === 'GET' && (url === '/' || url === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      return res.end(indexHtml());
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    try { sendJson(res, 500, { error: 'server' }); } catch (x) {}
  }
}).listen(PORT, () => console.log('Serveur démarré sur le port ' + PORT));

// Nettoyage mémoire
setInterval(() => {
  const now = Date.now();
  for (const [k, t] of lastByCid) if (now - t > 60000) lastByCid.delete(k);
  for (const [k, a] of ipHits) if (!a.some((t) => now - t < COOL)) ipHits.delete(k);
}, 60000).unref();
