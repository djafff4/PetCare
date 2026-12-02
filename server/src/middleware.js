import { verifyToken } from './crypto.js';
import { db } from './db.js';

export function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) {
    return res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
  }
  const decoded = verifyToken(token);
  if (!decoded || !decoded.sub) {
    return res.status(401).json({ error: 'Sesi sudah berakhir atau tidak valid. Silakan masuk kembali.' });
  }
  const user = db
    .prepare('SELECT id, name, email, role, is_deleted, privacy_consent, privacy_consent_at FROM users WHERE id = ?')
    .get(decoded.sub);
  if (!user || user.is_deleted) {
    return res.status(401).json({ error: 'Akun tidak aktif atau telah dihapus.' });
  }
  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Autentikasi diperlukan.' });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Akses ditolak. Fitur ini hanya tersedia untuk peran: ${roles.join(', ')}.`
      });
    }
    next();
  };
}
