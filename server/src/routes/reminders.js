import { Router } from 'express';
import { db } from '../db.js';
import { authRequired, requireRole } from '../middleware.js';
import { runReminderCron, getSchedulerStatus } from '../services/scheduler.js';

const router = Router();
router.use(authRequired, requireRole('pemilik'));

// GET /api/reminders — F-09 daftar pengingat milik pemilik hewan + log pengiriman
router.get('/', (req, res) => {
  const reminders = db
    .prepare(`
      SELECT r.*, p.name AS pet_name, p.species AS pet_species
      FROM reminders r
      LEFT JOIN pets p ON p.id = r.pet_id
      WHERE r.owner_id = ?
      ORDER BY r.target_date ASC, r.created_at DESC
    `)
    .all(req.user.id);

  const logs = db
    .prepare(`
      SELECT id, booking_id, reminder_id, channel, recipient, subject, message, status, error_detail, fallback_url, created_at
      FROM notification_logs
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 30
    `)
    .all(req.user.id);

  res.json({
    reminders,
    logs,
    scheduler: getSchedulerStatus()
  });
});

// POST /api/reminders/run — Jalankan pengecekan cron pengingat manual (bukti idempotensi)
router.post('/run', async (_req, res) => {
  const summary = await runReminderCron();
  res.json({
    message: `Pengecekan pengingat selesai: ${summary.created} pengingat baru dikirim, ${summary.skippedDuplicates} duplikat dicegah (idempotent).`,
    summary
  });
});

export default router;
