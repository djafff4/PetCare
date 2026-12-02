import { Router } from 'express';
import { db, addDaysISO, runTransaction } from '../db.js';
import { decryptPII } from '../crypto.js';
import { authRequired, requireRole } from '../middleware.js';
import {
  getNotificationSimConfig,
  setNotificationSimConfig
} from '../services/notifications.js';
import { runReminderCron, getSchedulerStatus } from '../services/scheduler.js';
import { MONTHLY_FIXED_COST_ASSUMPTION } from '../services/payments.js';

const router = Router();
router.use(authRequired, requireRole('admin'));

// GET /api/admin/overview — F-15 Panel admin: verifikasi mitra, transaksi, komisi, BEP, notifikasi
router.get('/overview', (_req, res) => {
  const partners = db
    .prepare(`
      SELECT p.*, u.name AS owner_name, u.email AS owner_email,
             s.status AS subscription_status, s.trial_ends_at, s.current_period_end, s.bonus_months,
             (SELECT COUNT(*) FROM services sv WHERE sv.partner_id = p.id) AS service_count,
             (SELECT COUNT(*) FROM bookings b WHERE b.partner_id = p.id) AS booking_count
      FROM partners p
      JOIN users u ON u.id = p.user_id
      LEFT JOIN subscriptions s ON s.partner_id = p.id
      ORDER BY CASE p.verification_status WHEN 'pending' THEN 0 WHEN 'verified' THEN 1 ELSE 2 END, p.created_at DESC
    `)
    .all()
    .map((p) => {
      const wa = decryptPII(p.whatsapp_encrypted);
      delete p.whatsapp_encrypted;
      return { ...p, whatsapp: wa };
    });

  const transactions = db
    .prepare(`
      SELECT t.*, pr.business_name, u.name AS customer_name, b.booking_code, b.status AS booking_status, b.refund_status
      FROM transactions t
      JOIN partners pr ON pr.id = t.partner_id
      LEFT JOIN users u ON u.id = t.owner_id
      LEFT JOIN bookings b ON b.id = t.booking_id
      ORDER BY t.created_at DESC
      LIMIT 100
    `)
    .all();

  const summary = db
    .prepare(`
      SELECT
        COUNT(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN 1 END) AS paid_reservations,
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN gross_amount ELSE 0 END), 0) AS reservation_gmv,
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN platform_commission ELSE 0 END), 0) AS total_commission,
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN pg_fee ELSE 0 END), 0) AS total_pg_fee,
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN net_platform_margin ELSE 0 END), 0) AS net_reservation_margin,
        COALESCE(SUM(CASE WHEN tx_type = 'langganan' AND status = 'paid' THEN net_platform_margin ELSE 0 END), 0) AS net_subscription_revenue
      FROM transactions
    `)
    .get();

  const counts = {
    totalOwners: db.prepare("SELECT COUNT(*) AS c FROM users WHERE role = 'pemilik' AND is_deleted = 0").get().c,
    totalPets: db.prepare('SELECT COUNT(*) AS c FROM pets').get().c,
    verifiedPartners: partners.filter((p) => p.verification_status === 'verified').length,
    pendingPartners: partners.filter((p) => p.verification_status === 'pending').length,
    activeSubscribers: partners.filter((p) => p.subscription_status === 'active').length,
    trialPartners: partners.filter((p) => p.subscription_status === 'trial').length,
    deletionRequests: db.prepare('SELECT COUNT(*) AS c FROM data_deletion_requests').get().c
  };

  const totalNetRevenue = summary.net_reservation_margin + summary.net_subscription_revenue;
  const bepProgressPct = Math.min(100, Math.round((totalNetRevenue / MONTHLY_FIXED_COST_ASSUMPTION) * 100));

  const notificationLogs = db
    .prepare(`
      SELECT nl.*, u.name AS user_name
      FROM notification_logs nl
      LEFT JOIN users u ON u.id = nl.user_id
      ORDER BY nl.created_at DESC
      LIMIT 40
    `)
    .all();

  const deletionLogs = db
    .prepare('SELECT * FROM data_deletion_requests ORDER BY processed_at DESC LIMIT 20')
    .all();

  res.json({
    partners,
    transactions,
    metrics: {
      ...summary,
      ...counts,
      totalNetRevenue,
      monthlyFixedCost: MONTHLY_FIXED_COST_ASSUMPTION,
      bepTargetTransactions: 79,
      bepTargetSubscribers: 10,
      bepProgressPct
    },
    notificationLogs,
    deletionLogs,
    notificationSimConfig: getNotificationSimConfig(),
    scheduler: getSchedulerStatus()
  });
});

// POST /api/admin/partners/:id/verify — F-10 Verifikasi / Tolak Mitra + cairkan bonus rujukan F-16 (+1 bulan gratis)
router.post('/partners/:id/verify', (req, res) => {
  const partnerId = Number(req.params.id);
  const { status, notes = '' } = req.body || {};
  if (!['verified', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Status verifikasi harus verified atau rejected.' });
  }

  const partner = db.prepare('SELECT * FROM partners WHERE id = ?').get(partnerId);
  if (!partner) return res.status(404).json({ error: 'Mitra tidak ditemukan.' });

  let referralRewardedTo = null;

  runTransaction(() => {
    db.prepare(`
      UPDATE partners
      SET verification_status = ?, verification_notes = ?,
          verified_at = CASE WHEN ? = 'verified' THEN datetime('now') ELSE verified_at END
      WHERE id = ?
    `).run(status, String(notes || '').trim(), status, partnerId);

    // F-16: Jika diverifikasi dan punya rujukan pending, berikan +1 bulan gratis ke mitra pengajak!
    if (status === 'verified') {
      const pendingRef = db
        .prepare("SELECT * FROM referrals WHERE referred_partner_id = ? AND status = 'pending'")
        .get(partnerId);
      if (pendingRef) {
        const referrerSub = db.prepare('SELECT * FROM subscriptions WHERE partner_id = ?').get(pendingRef.referrer_partner_id);
        const referrer = db.prepare('SELECT business_name FROM partners WHERE id = ?').get(pendingRef.referrer_partner_id);
        if (referrerSub) {
          const newEnd = addDaysISO(referrerSub.current_period_end, 30 * pendingRef.reward_months);
          db.prepare(`
            UPDATE subscriptions
            SET current_period_end = ?, bonus_months = bonus_months + ?, updated_at = datetime('now')
            WHERE partner_id = ?
          `).run(newEnd, pendingRef.reward_months, pendingRef.referrer_partner_id);
        }
        db.prepare("UPDATE referrals SET status = 'awarded', awarded_at = datetime('now') WHERE id = ?").run(pendingRef.id);
        referralRewardedTo = referrer?.business_name || null;
      }
    }
  });

  res.json({
    message:
      status === 'verified'
        ? `Mitra "${partner.business_name}" telah DIVERIFIKASI dan kini tampil di hasil pencarian.${referralRewardedTo ? ` Bonus rujukan +1 bulan gratis diberikan ke ${referralRewardedTo}!` : ''}`
        : `Verifikasi mitra "${partner.business_name}" ditolak.`,
    referralRewardedTo
  });
});

// PUT /api/admin/notification-simulation — Toggle simulasi gagal WA/Email untuk uji F-14 fallback
router.put('/notification-simulation', (req, res) => {
  const { simulateWaFailure, simulateEmailFailure } = req.body || {};
  const updated = setNotificationSimConfig({ simulateWaFailure, simulateEmailFailure });
  res.json({
    message: 'Pengaturan simulasi saluran notifikasi diperbarui.',
    notificationSimConfig: updated
  });
});

// POST /api/admin/reminders/run — Picu cron pengingat manual
router.post('/reminders/run', async (_req, res) => {
  const summary = await runReminderCron();
  res.json({
    message: `Cron pengingat dijalankan: ${summary.created} baru dikirim, ${summary.skippedDuplicates} duplikat dilewati (idempotent).`,
    summary
  });
});

export default router;
