const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DATA_DIR, hashPassword } = require('./store');

const SESSIONS_PATH = path.join(DATA_DIR, 'sessions.json');
const COOKIE_NAME = 'lankaloom_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(String(password), salt, keyBuffer.length);
  if (derived.length !== keyBuffer.length) return false;
  return crypto.timingSafeEqual(derived, keyBuffer);
}

function readSessions() {
  try {
    if (!fs.existsSync(SESSIONS_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(SESSIONS_PATH, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSessions(sessions) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpPath = `${SESSIONS_PATH}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(sessions, null, 2), 'utf8');
  fs.renameSync(tmpPath, SESSIONS_PATH);
}

function pruneExpiredSessions(sessions) {
  const now = Date.now();
  let changed = false;
  for (const [token, session] of Object.entries(sessions)) {
    if (!session || session.expiresAt <= now) {
      delete sessions[token];
      changed = true;
    }
  }
  return changed;
}

function createSession(email) {
  const sessions = readSessions();
  pruneExpiredSessions(sessions);
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions[token] = { email, createdAt: Date.now(), expiresAt };
  writeSessions(sessions);
  return { token, expiresAt };
}

function destroySession(token) {
  if (!token) return;
  const sessions = readSessions();
  if (sessions[token]) {
    delete sessions[token];
    writeSessions(sessions);
  }
}

function destroyAllSessions() {
  writeSessions({});
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  cookieHeader.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  });
  return cookies;
}

function getSessionFromReq(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[COOKIE_NAME];
  if (!token) return null;
  const sessions = readSessions();
  const changed = pruneExpiredSessions(sessions);
  if (changed) writeSessions(sessions);
  const session = sessions[token];
  if (!session) return null;
  return { token, session };
}

function setSessionCookie(res, token) {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const isProd = process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`
  ];
  if (isProd) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

function requireAdmin(req, res, next) {
  const found = getSessionFromReq(req);
  if (!found) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  req.adminSession = found;
  next();
}

module.exports = {
  hashPassword,
  verifyPassword,
  createSession,
  destroySession,
  destroyAllSessions,
  getSessionFromReq,
  setSessionCookie,
  clearSessionCookie,
  requireAdmin
};
