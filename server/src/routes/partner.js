import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { db, UPLOADS_DIR, addDaysISO, runTransaction, generateCode } from '../db.js';
import { decryptPII, encryptPII } from '../crypto.js';
import { authRequired, requireRole } from '../middleware.js';
import { calculateSubscriptionBreakdown, MONTHLY_SUBSCRIPTION_FEE } from '../services/payments.js';
import { dispatchNotification } from '../services/notifications.js';

const router = Router();
router.use(authRequired, requireRole('mitra'));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '.pdf').replace(/[^a-zA-Z0-9.]/g, '') || '.pdf';
    cb(null, `izin-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

function getPartnerByUser(userId) {
  return db.prepare('SELECT * FROM partners WHERE user_id = ?').get(userId);
}

// GET /api/partner/overview — Profil mitra, status verifikasi, layanan, slot, reservasi masuk, langganan, rujukan
router.get('/overview', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  if (!partner) {
    return res.status(404).json({ error: 'Profil mitra belum ditemukan.' });
  }

  const services = db
    .prepare('SELECT * FROM services WHERE partner_id = ? ORDER BY id DESC')
    .all(partner.id);

  const slots = db
    .prepare('SELECT * FROM schedule_slots WHERE partner_id = ? ORDER BY slot_date ASC, start_time ASC')
    .all(partner.id);

  // Isolasi data: Mitra hanya dapat melihat reservasi miliknya sendiri
  const bookings = db
    .prepare(`
      SELECT b.*, p.name AS pet_name, p.species AS pet_species, p.breed AS pet_breed, p.notes AS pet_notes,
             u.name AS owner_name, u.whatsapp_encrypted AS owner_wa_enc,
             t.gross_amount, t.platform_commission, t.partner_net_amount, t.status AS payment_status
      FROM bookings b
      JOIN pets p ON p.id = b.pet_id
      JOIN users u ON u.id = b.owner_id
      LEFT JOIN transactions t ON t.booking_id = b.id
      WHERE b.partner_id = ?
      ORDER BY b.slot_date DESC, b.slot_time ASC
    `)
    .all(partner.id)
    .map((b) => {
      const ownerWa = decryptPII(b.owner_wa_enc).replace(/\D/g, '');
      delete b.owner_wa_enc;
      return { ...b, owner_whatsapp: ownerWa };
    });

  const subscription = db.prepare('SELECT * FROM subscriptions WHERE partner_id = ?').get(partner.id);

  const referrals = db
    .prepare(`
      SELECT r.*, p.business_name AS referred_business_name, p.verification_status
      FROM referrals r
      JOIN partners p ON p.id = r.referred_partner_id
      WHERE r.referrer_partner_id = ?
      ORDER BY r.created_at DESC
    `)
    .all(partner.id);

  const revenueStats = db
    .prepare(`
      SELECT
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN gross_amount ELSE 0 END), 0) AS total_gross,
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN platform_commission ELSE 0 END), 0) AS total_commission,
        COALESCE(SUM(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN partner_net_amount ELSE 0 END), 0) AS total_net,
        COUNT(CASE WHEN tx_type = 'reservasi' AND status = 'paid' THEN 1 END) AS paid_count
      FROM transactions
      WHERE partner_id = ?
    `)
    .get(partner.id);

  const safePartner = {
    ...partner,
    whatsapp: decryptPII(partner.whatsapp_encrypted)
  };
  delete safePartner.whatsapp_encrypted;

  res.json({
    partner: safePartner,
    services,
    slots,
    bookings,
    subscription,
    referrals,
    revenueStats
  });
});

// PUT /api/partner/profile — F-11 perbarui profil layanan, jam praktik, kapasitas kandang
router.put('/profile', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Mitra tidak ditemukan.' });

  const { businessName, area, address, whatsapp, description, operatingHours, kennelCapacity, licenseNumber } = req.body || {};

  db.prepare(`
    UPDATE partners
    SET business_name = ?, area = ?, address = ?, whatsapp_encrypted = ?,
        description = ?, operating_hours = ?, kennel_capacity = ?, license_number = ?
    WHERE id = ?
  `).run(
    (businessName ?? partner.business_name).trim(),
    (area ?? partner.area).trim(),
    (address ?? partner.address).trim(),
    whatsapp !== undefined ? encryptPII(String(whatsapp).trim()) : partner.whatsapp_encrypted,
    (description ?? partner.description).trim(),
    (operatingHours ?? partner.operating_hours).trim(),
    partner.category === 'penitipan' ? Math.max(1, Number(kennelCapacity ?? partner.kennel_capacity) || 1) : 0,
    (licenseNumber ?? partner.license_number).trim(),
    partner.id
  );

  res.json({ message: 'Profil usaha mitra berhasil diperbarui.' });
});

// POST /api/partner/license — F-10 Unggah dokumen izin praktik untuk verifikasi admin
router.post('/license', upload.single('document'), (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Mitra tidak ditemukan.' });

  const licenseNumber = (req.body?.licenseNumber || partner.license_number || '').trim();
  const docName = req.file ? req.file.originalname : (req.body?.documentName || '').trim();
  const docUrl = req.file ? `/uploads/${req.file.filename}` : partner.license_doc_url;

  if (!licenseNumber && !docName) {
    return res.status(400).json({ error: 'Harap masukkan nomor izin atau unggah berkas dokumen izin praktik.' });
  }

  // If previously rejected, re-submitting moves status back to pending
  const nextStatus = partner.verification_status === 'verified' ? 'verified' : 'pending';

  db.prepare(`
    UPDATE partners
    SET license_number = ?, license_doc_name = ?, license_doc_url = ?,
        verification_status = ?, verification_notes = ?
    WHERE id = ?
  `).run(
    licenseNumber,
    docName || partner.license_doc_name,
    docUrl || '',
    nextStatus,
    nextStatus === 'pending' ? 'Dokumen izin baru diunggah. Menunggu verifikasi Admin.' : partner.verification_notes,
    partner.id
  );

  res.json({
    message: 'Dokumen izin praktik berhasil diunggah. Admin Platform akan segera melakukan verifikasi.',
    licenseDocName: docName,
    licenseDocUrl: docUrl,
    verificationStatus: nextStatus
  });
});

// POST /api/partner/services — F-11 Tambah paket layanan
router.post('/services', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  if (!partner) return res.status(404).json({ error: 'Mitra tidak ditemukan.' });

  const { name, description = '', price, durationMinutes = 45 } = req.body || {};
  if (!name?.trim() || !price || Number(price) < 1000) {
    return res.status(400).json({ error: 'Nama layanan dan harga (min. Rp 1.000) wajib diisi.' });
  }

  const info = db
    .prepare(`
      INSERT INTO services (partner_id, name, description, price, duration_minutes)
      VALUES (?, ?, ?, ?, ?)
    `)
    .run(partner.id, name.trim(), description.trim(), Math.round(Number(price)), Math.max(15, Number(durationMinutes) || 45));

  const service = db.prepare('SELECT * FROM services WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json({ message: 'Layanan baru berhasil ditambahkan.', service });
});

// PUT /api/partner/services/:id — Edit / aktif-nonaktifkan layanan
router.put('/services/:id', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  const service = db.prepare('SELECT * FROM services WHERE id = ? AND partner_id = ?').get(Number(req.params.id), partner.id);
  if (!service) return res.status(404).json({ error: 'Layanan tidak ditemukan.' });

  const { name, description, price, durationMinutes, isActive } = req.body || {};
  db.prepare(`
    UPDATE services
    SET name = ?, description = ?, price = ?, duration_minutes = ?, is_active = ?
    WHERE id = ?
  `).run(
    (name ?? service.name).trim(),
    (description ?? service.description).trim(),
    price !== undefined ? Math.round(Number(price)) : service.price,
    durationMinutes !== undefined ? Math.max(15, Number(durationMinutes)) : service.duration_minutes,
    isActive !== undefined ? (isActive ? 1 : 0) : service.is_active,
    service.id
  );
  res.json({ message: 'Layanan diperbarui.' });
});

// DELETE /api/partner/services/:id
router.delete('/services/:id', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  const hasBooking = db
    .prepare('SELECT COUNT(*) AS c FROM bookings WHERE service_id = ? AND partner_id = ?')
    .get(Number(req.params.id), partner.id).c;
  if (hasBooking > 0) {
    db.prepare('UPDATE services SET is_active = 0 WHERE id = ? AND partner_id = ?').run(Number(req.params.id), partner.id);
    return res.json({ message: 'Layanan dinonaktifkan karena sudah memiliki riwayat reservasi.' });
  }
  db.prepare('DELETE FROM services WHERE id = ? AND partner_id = ?').run(Number(req.params.id), partner.id);
  res.json({ message: 'Layanan dihapus.' });
});

// POST /api/partner/slots — F-11 Tambah slot jadwal / kapasitas kandang
router.post('/slots', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  const { slotDate, startTime, endTime, capacity = 1 } = req.body || {};
  if (!slotDate || !startTime || !endTime) {
    return res.status(400).json({ error: 'Tanggal, jam mulai, dan jam selesai wajib diisi.' });
  }
  const cap = Math.max(1, Number(capacity) || 1);
  try {
    const info = db
      .prepare(`
        INSERT INTO schedule_slots (partner_id, slot_date, start_time, end_time, capacity)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(partner.id, slotDate, startTime, endTime, cap);
    const slot = db.prepare('SELECT * FROM schedule_slots WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({ message: 'Slot jadwal berhasil ditambahkan.', slot });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Slot pada tanggal dan jam mulai tersebut sudah ada.' });
    }
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/partner/slots/:id
router.delete('/slots/:id', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  const slot = db.prepare('SELECT * FROM schedule_slots WHERE id = ? AND partner_id = ?').get(Number(req.params.id), partner.id);
  if (!slot) return res.status(404).json({ error: 'Slot tidak ditemukan.' });
  if (slot.booked_count > 0) {
    return res.status(400).json({ error: 'Slot yang sudah terisi reservasi tidak dapat dihapus.' });
  }
  db.prepare('DELETE FROM schedule_slots WHERE id = ?').run(slot.id);
  res.json({ message: 'Slot jadwal dihapus.' });
});

// POST /api/partner/bookings/:id/complete — F-08 & F-05 Tandai reservasi selesai & perbarui riwayat perawatan hewan
router.post('/bookings/:id/complete', async (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  const bookingId = Number(req.params.id);
  const { careSummary = '', nextDueDate = '', recordType = '' } = req.body || {};

  const booking = db
    .prepare(`
      SELECT b.*, p.name AS pet_name
      FROM bookings b JOIN pets p ON p.id = b.pet_id
      WHERE b.id = ? AND b.partner_id = ?
    `)
    .get(bookingId, partner.id);

  if (!booking) return res.status(404).json({ error: 'Reservasi tidak ditemukan.' });
  if (booking.status !== 'dikonfirmasi') {
    return res.status(400).json({ error: 'Hanya reservasi berstatus dikonfirmasi yang dapat diselesaikan.' });
  }

  const finalSummary =
    String(careSummary || '').trim() || `Layanan ${booking.service_name_snapshot} selesai dilaksanakan di ${partner.business_name}.`;

  runTransaction(() => {
    db.prepare(`
      UPDATE bookings
      SET status = 'selesai', care_summary = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(finalSummary, booking.id);

    // Also add into health_records if partner specifies nextDueDate or it's klinik/grooming
    const inferredType =
      recordType && ['vaksin', 'pemeriksaan', 'grooming'].includes(recordType)
        ? recordType
        : partner.category === 'grooming'
          ? 'grooming'
          : booking.service_name_snapshot.toLowerCase().includes('vaksin')
            ? 'vaksin'
            : 'pemeriksaan';

    if (nextDueDate || partner.category !== 'penitipan') {
      db.prepare(`
        INSERT INTO health_records (pet_id, owner_id, record_type, title, performed_date, next_due_date, provider_name, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        booking.pet_id,
        booking.owner_id,
        inferredType,
        booking.service_name_snapshot,
        booking.slot_date,
        nextDueDate || null,
        partner.business_name,
        finalSummary
      );
    }
  });

  await dispatchNotification({
    userId: booking.owner_id,
    bookingId: booking.id,
    subject: `Perawatan ${booking.pet_name} Selesai (${booking.booking_code})`,
    message: `Layanan ${booking.service_name_snapshot} untuk ${booking.pet_name} di ${partner.business_name} telah SELESAI. Riwayat perawatan digital telah diperbarui.`,
    fallbackUrl: `/konfirmasi/${booking.booking_code}`
  });

  res.json({ message: 'Reservasi ditandai selesai dan riwayat perawatan hewan telah diperbarui.' });
});

// POST /api/partner/subscription/pay — F-13 Aktivasi / Perpanjang Langganan Rp 100.000/bulan
router.post('/subscription/pay', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  const { paymentMethod = 'va_bca_simulasi' } = req.body || {};
  const sub = db.prepare('SELECT * FROM subscriptions WHERE partner_id = ?').get(partner.id);
  if (!sub) return res.status(404).json({ error: 'Data langganan tidak ditemukan.' });

  const now = new Date();
  const baseDate = new Date(sub.current_period_end) > now ? sub.current_period_end : now.toISOString();
  const nextPeriodEnd = addDaysISO(baseDate, 30);
  const breakdown = calculateSubscriptionBreakdown(MONTHLY_SUBSCRIPTION_FEE);
  const orderId = `MID-SUB-${generateCode('P', 5)}-${Date.now().toString().slice(-4)}`;

  runTransaction(() => {
    db.prepare(`
      UPDATE subscriptions
      SET status = 'active', current_period_end = ?, updated_at = datetime('now')
      WHERE partner_id = ?
    `).run(nextPeriodEnd, partner.id);

    db.prepare(`
      INSERT INTO transactions (
        booking_id, partner_id, owner_id, tx_type, midtrans_order_id, payment_method,
        gross_amount, platform_commission, pg_fee, net_platform_margin, partner_net_amount, status, paid_at
      ) VALUES (NULL, ?, ?, 'langganan', ?, ?, ?, ?, ?, ?, 0, 'paid', datetime('now'))
    `).run(
      partner.id,
      req.user.id,
      orderId,
      paymentMethod,
      breakdown.grossAmount,
      breakdown.platformCommission,
      breakdown.pgFee,
      breakdown.netPlatformMargin
    );
  });

  const updated = db.prepare('SELECT * FROM subscriptions WHERE partner_id = ?').get(partner.id);
  res.json({
    message: 'Pembayaran langganan Rp 100.000 berhasil! Masa aktif mitra diperpanjang 30 hari.',
    subscription: updated,
    orderId
  });
});

// POST /api/partner/subscription/cancel — Berhenti berlangganan setelah uji coba
router.post('/subscription/cancel', (req, res) => {
  const partner = getPartnerByUser(req.user.id);
  db.prepare("UPDATE subscriptions SET status = 'cancelled', updated_at = datetime('now') WHERE partner_id = ?").run(partner.id);
  res.json({ message: 'Langganan mitra dihentikan. Profil usaha Anda tidak lagi ditampilkan di pencarian.' });
});

export default router;
