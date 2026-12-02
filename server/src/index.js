import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';

import { initSchema, seedIfEmpty, UPLOADS_DIR } from './db.js';
import { startReminderScheduler } from './services/scheduler.js';
import authRoutes from './routes/auth.js';
import petsRoutes from './routes/pets.js';
import marketplaceRoutes from './routes/marketplace.js';
import bookingsRoutes from './routes/bookings.js';
import partnerRoutes from './routes/partner.js';
import remindersRoutes from './routes/reminders.js';
import adminRoutes from './routes/admin.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize SQLite schema & authentic Kota Tegal seed data
initSchema();
seedIfEmpty(false);

export const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Security headers (TLS 1.3 enforced at Nginx reverse proxy in production)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use('/uploads', express.static(UPLOADS_DIR));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'PetCare Connect API',
    version: '1.0.0',
    region: 'Kota Tegal & Sekitarnya',
    timestamp: new Date().toISOString()
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/pets', petsRoutes);
app.use('/api/marketplace', marketplaceRoutes);
app.use('/api/bookings', bookingsRoutes);
app.use('/api/partner', partnerRoutes);
app.use('/api/reminders', remindersRoutes);
app.use('/api/admin', adminRoutes);

// Serve built Vue SPA if dist exists (single-command production mode)
const clientDist = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[API Error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Terjadi kesalahan pada server.' });
});

if (!process.env.VERCEL && process.env.NO_LISTEN !== 'true') {
  app.listen(PORT, () => {
    console.log(`[PetCare Connect API] Berjalan di http://localhost:${PORT}`);
    startReminderScheduler();
  });
}
