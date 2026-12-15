const crypto = require('node:crypto');
const { db } = require('./db.js');

function createSession(userId, role) {
  const token = crypto.randomBytes(32).toString('hex');
  // 7 days expiration
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  
  db.prepare(`
    INSERT INTO sessions (token, user_id, role, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(token, userId, role, expiresAt);

  return token;
}

function getUserByToken(token) {
  if (!token) return null;

  const session = db.prepare(`
    SELECT s.token, s.user_id, s.role, s.expires_at,
           u.id, u.username, u.full_name, u.phone, u.license_number, u.assigned_vehicle, u.is_blocked
    FROM sessions s
    JOIN users u ON s.user_id = u.id
    WHERE s.token = ?
  `).get(token);

  if (!session) return null;

  // Check expiration
  if (new Date(session.expires_at) < new Date()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  // Check if driver was blocked
  if (session.is_blocked === 1 && session.role === 'driver') {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: session.id,
    username: session.username,
    role: session.role,
    fullName: session.full_name,
    phone: session.phone,
    licenseNumber: session.license_number,
    assignedVehicle: session.assigned_vehicle,
    isBlocked: session.is_blocked
  };
}

function destroySession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

module.exports = {
  createSession,
  getUserByToken,
  destroySession
};

