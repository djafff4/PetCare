import { Router } from 'express';
import { db, runTransaction, generateCode } from '../db.js';
import { decryptPII } from '../crypto.js';
import { authRequired, requireRole } from '../middleware.js';
import { calculateReservationBreakdown, createMidtransSnapSession } from '../services/payments.js';
import { dispatchNotification } from '../services/notifications.js';

const router = Router();

// GET /api/bookings/confirmation/:code — F-14 Tautan konfirmasi cadangan langsung (tanpa perlu login ulang)
router.get('/confirmation/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const row = db
    .prepare(`
      SELECT b.id, b.booking_code, b.service_name_snapshot, b.price_snapshot,
             b.slot_date, b.slot_time, b.status, b.notes, b.care_summary,
             b.refund_status, b.created_at, b.updated_at,
             p.name AS pet_name, p.species AS pet_species,
             u.name AS owner_name,
             pr.business_name, pr.category AS partner_category, pr.area AS partner_area,
             pr.address AS partner_address, pr.whatsapp_encrypted AS partner_wa_enc,
             pr.operating_hours,
             t.midtrans_order_id, t.payment_method, t.status AS payment_status, t.paid_at
      FROM bookings b
      JOIN pets p ON p.id = b.pet_id
      JOIN users u ON u.id = b.owner_id
      JOIN partners pr ON pr.id = b.partner_id
      LEFT JOIN transactions t ON t.booking_id = b.id
      WHERE UPPER(b.booking_code) = ?
    `)
    .get(code);

  if (!row) {
    return res.status(404).json({ error: 'Kode reservasi tidak ditemukan.' });
  }

  const partnerWhatsapp = decryptPII(row.partner_wa_enc).replace(/\D/g, '');
  delete row.partner_wa_enc;

  const waText = encodeURIComponent(
    `Halo ${row.business_name}, saya ${row.owner_name} ingin mengonfirmasi reservasi PetCare Connect kode ${row.booking_code} (${row.service_name_snapshot}) untuk ${row.pet_name} pada ${row.slot_date} pukul ${row.slot_time} WIB.`
  );

  res.json({
    booking: {
      ...row,
      partner_whatsapp: partnerWhatsapp,
      direct_whatsapp_url: partnerWhatsapp ? `https://wa.me/${partnerWhatsapp}?text=${waText}` : ''
    }
  });
});

// GET /api/bookings/mine — Daftar reservasi milik pemilik hewan sendiri (isolasi data)
router.get('/mine', authRequired, requireRole('pemilik'), (req, res) => {
  const rows = db
    .prepare(`
      SELECT b.*, p.name AS pet_name, p.species AS pet_species,
             pr.business_name, pr.category AS partner_category, pr.area AS partner_area,
             pr.address AS partner_address, pr.whatsapp_encrypted AS partner_wa_enc,
             t.id AS transaction_id, t.midtrans_order_id, t.payment_method,
             t.gross_amount, t.platform_commission, t.pg_fee, t.status AS payment_status, t.paid_at
      FROM bookings b
      JOIN pets p ON p.id = b.pet_id
      JOIN partners pr ON pr.id = b.partner_id
      LEFT JOIN transactions t ON t.booking_id = b.id
      WHERE b.owner_id = ?
      ORDER BY b.created_at DESC
    `)
    .all(req.user.id)
    .map((r) => {
      const wa = decryptPII(r.partner_wa_enc).replace(/\D/g, '');
      delete r.partner_wa_enc;
      return {
        ...r,
        partner_whatsapp: wa,
        confirmation_url: `/konfirmasi/${r.booking_code}`,
        direct_whatsapp_url: wa
          ? `https://wa.me/${wa}?text=${encodeURIComponent(`Halo ${r.business_name}, saya ingin konfirmasi reservasi kode ${r.booking_code}.`)}`
          : ''
      };
    });

  res.json({ bookings: rows });
});

// POST /api/bookings — F-07 Reservasi atomik anti double-booking + inisiasi pembayaran Midtrans (F-12)
router.post('/', authRequired, requireRole('pemilik'), async (req, res) => {
  const { partnerId, serviceId, petId, slotId, notes = '' } = req.body || {};
  if (!partnerId || !serviceId || !petId || !slotId) {
    return res.status(400).json({ error: 'Mitra, layanan, hewan peliharaan, dan slot jadwal wajib dipilih.' });
  }

  let created;
  try {
    created = runTransaction(() => {
      const partner = db
        .prepare("SELECT * FROM partners WHERE id = ? AND verification_status = 'verified'")
        .get(Number(partnerId));
      if (!partner) {
        const err = new Error('Mitra belum terverifikasi atau tidak ditemukan.');
        err.statusCode = 404;
        throw err;
      }

      const pet = db.prepare('SELECT * FROM pets WHERE id = ? AND owner_id = ?').get(Number(petId), req.user.id);
      if (!pet) {
        const err = new Error('Hewan peliharaan tidak ditemukan pada akun Anda.');
        err.statusCode = 404;
        throw err;
      }

      const service = db
        .prepare('SELECT * FROM services WHERE id = ? AND partner_id = ? AND is_active = 1')
        .get(Number(serviceId), partner.id);
      if (!service) {
        const err = new Error('Layanan tidak tersedia pada mitra ini.');
        err.statusCode = 404;
        throw err;
      }

      // Kriteria Penerimaan #1: Cek kapasitas slot secara atomik
      const slot = db
        .prepare('SELECT * FROM schedule_slots WHERE id = ? AND partner_id = ? AND is_active = 1')
        .get(Number(slotId), partner.id);
      if (!slot) {
        const err = new Error('Slot jadwal tidak ditemukan.');
        err.statusCode = 404;
        throw err;
      }
      if (slot.booked_count >= slot.capacity) {
        const err = new Error(
          'Maaf, slot jadwal ini sudah penuh sesuai kapasitas mitra. Silakan pilih jam atau tanggal lain.'
        );
        err.statusCode = 409;
        throw err;
      }

      // Atomic conditional update to guarantee no race condition
      const slotUpd = db
        .prepare('UPDATE schedule_slots SET booked_count = booked_count + 1 WHERE id = ? AND booked_count < capacity')
        .run(slot.id);
      if (slotUpd.changes === 0) {
        const err = new Error('Maaf, kapasitas slot baru saja penuh. Silakan pilih slot lain.');
        err.statusCode = 409;
        throw err;
      }

      const bookingCode = generateCode('PC', 6);
      const bRes = db
        .prepare(`
          INSERT INTO bookings (
            booking_code, owner_id, pet_id, partner_id, service_id, slot_id,
            service_name_snapshot, price_snapshot, slot_date, slot_time, status, notes
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'diajukan', ?)
        `)
        .run(
          bookingCode,
          req.user.id,
          pet.id,
          partner.id,
          service.id,
          slot.id,
          service.name,
          service.price,
          slot.slot_date,
          `${slot.start_time} - ${slot.end_time}`,
          String(notes || '').trim()
        );

      const bookingId = bRes.lastInsertRowid;
      const breakdown = calculateReservationBreakdown(service.price);
      const midtransOrderId = `MID-${bookingCode}-${Date.now().toString().slice(-4)}`;

      db.prepare(`
        INSERT INTO transactions (
          booking_id, partner_id, owner_id, tx_type, midtrans_order_id,
          gross_amount, platform_commission, pg_fee, net_platform_margin, partner_net_amount, status
        ) VALUES (?, ?, ?, 'reservasi', ?, ?, ?, ?, ?, ?, 'pending')
      `).run(
        bookingId,
        partner.id,
        req.user.id,
        midtransOrderId,
        breakdown.grossAmount,
        breakdown.platformCommission,
        breakdown.pgFee,
        breakdown.netPlatformMargin,
        breakdown.partnerNetAmount
      );

      return {
        bookingId,
        bookingCode,
        midtransOrderId,
        service,
        partner,
        pet,
        slot,
        breakdown
      };
    });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message });
  }

  const snap = await createMidtransSnapSession({
    orderId: created.midtransOrderId,
    grossAmount: created.breakdown.grossAmount,
    customerName: req.user.name,
    customerEmail: req.user.email,
    itemName: `${created.service.name} (${created.partner.business_name})`
  });

  res.status(201).json({
    message: 'Reservasi berhasil diajukan. Selesaikan pembayaran untuk konfirmasi otomatis.',
    booking: {
      id: created.bookingId,
      booking_code: created.bookingCode,
      status: 'diajukan',
      service_name: created.service.name,
      partner_name: created.partner.business_name,
      pet_name: created.pet.name,
      slot_date: created.slot.slot_date,
      slot_time: `${created.slot.start_time} - ${created.slot.end_time}`,
      confirmation_url: `/konfirmasi/${created.bookingCode}`
    },
    payment: {
      orderId: created.midtransOrderId,
      ...created.breakdown,
      snap
    }
  });
});

// POST /api/bookings/:id/pay — Menyelesaikan pembayaran Midtrans -> konfirmasi otomatis (PRD Bagian 8 & 16)
router.post('/:id/pay', authRequired, requireRole('pemilik'), async (req, res) => {
  const bookingId = Number(req.params.id);
  const { paymentMethod = 'qris_simulasi', simulateResult = 'success' } = req.body || {};

  const booking = db
    .prepare(`
      SELECT b.*, p.name AS pet_name, pr.business_name, pr.whatsapp_encrypted AS partner_wa_enc
      FROM bookings b
      JOIN pets p ON p.id = b.pet_id
      JOIN partners pr ON pr.id = b.partner_id
      WHERE b.id = ? AND b.owner_id = ?
    `)
    .get(bookingId, req.user.id);

  if (!booking) {
    return res.status(404).json({ error: 'Reservasi tidak ditemukan.' });
  }
  if (booking.status === 'dibatalkan') {
    return res.status(400).json({ error: 'Reservasi sudah dibatalkan.' });
  }

  if (simulateResult === 'failed') {
    db.prepare("UPDATE transactions SET status = 'failed', payment_method = ? WHERE booking_id = ?").run(
      paymentMethod,
      bookingId
    );
    return res.status(402).json({
      error: 'Pembayaran gagal diproses oleh payment gateway. Anda dapat mencoba membayar ulang.'
    });
  }

  // Payment succeeded -> Konfirmasi otomatis
  runTransaction(() => {
    db.prepare(`
      UPDATE transactions
      SET status = 'paid', payment_method = ?, paid_at = datetime('now')
      WHERE booking_id = ?
    `).run(paymentMethod, bookingId);

    db.prepare(`
      UPDATE bookings
      SET status = 'dikonfirmasi', updated_at = datetime('now')
      WHERE id = ?
    `).run(bookingId);
  });

  const fallbackUrl = `/konfirmasi/${booking.booking_code}`;
  const notifResult = await dispatchNotification({
    userId: req.user.id,
    bookingId: booking.id,
    subject: `Konfirmasi Reservasi ${booking.booking_code}`,
    message: `Halo ${req.user.name}! Pembayaran berhasil & reservasi ${booking.service_name_snapshot} untuk ${booking.pet_name} di ${booking.business_name} pada ${booking.slot_date} (${booking.slot_time} WIB) telah DIKONFIRMASI otomatis.`,
    fallbackUrl
  });

  const partnerWa = decryptPII(booking.partner_wa_enc).replace(/\D/g, '');
  res.json({
    message: 'Pembayaran berhasil! Reservasi Anda telah dikonfirmasi secara otomatis.',
    status: 'dikonfirmasi',
    bookingCode: booking.booking_code,
    notification: notifResult,
    confirmationUrl: fallbackUrl,
    directWhatsappUrl: partnerWa
      ? `https://wa.me/${partnerWa}?text=${encodeURIComponent(`Halo ${booking.business_name}, reservasi saya ${booking.booking_code} untuk ${booking.pet_name} sudah dikonfirmasi.`)}`
      : ''
  });
});

// POST /api/bookings/:id/cancel — Batalkan reservasi + bebaskan slot + refund 1 hari kerja (PRD Bagian 16)
router.post('/:id/cancel', authRequired, async (req, res) => {
  const bookingId = Number(req.params.id);
  const { reason = 'Dibatalkan oleh pengguna' } = req.body || {};

  const booking = db
    .prepare(`
      SELECT b.*, pr.user_id AS partner_user_id, pr.business_name, p.name AS pet_name
      FROM bookings b
      JOIN partners pr ON pr.id = b.partner_id
      JOIN pets p ON p.id = b.pet_id
      WHERE b.id = ?
    `)
    .get(bookingId);

  if (!booking) {
    return res.status(404).json({ error: 'Reservasi tidak ditemukan.' });
  }

  const isOwner = req.user.role === 'pemilik' && booking.owner_id === req.user.id;
  const isPartner = req.user.role === 'mitra' && booking.partner_user_id === req.user.id;
  const isAdmin = req.user.role === 'admin';
  if (!isOwner && !isPartner && !isAdmin) {
    return res.status(403).json({ error: 'Anda tidak berhak membatalkan reservasi ini.' });
  }
  if (['selesai', 'dibatalkan'].includes(booking.status)) {
    return res.status(400).json({ error: `Reservasi dengan status "${booking.status}" tidak dapat dibatalkan.` });
  }

  const tx = db.prepare('SELECT * FROM transactions WHERE booking_id = ?').get(bookingId);
  const wasPaid = tx && tx.status === 'paid';

  runTransaction(() => {
    db.prepare(`
      UPDATE bookings
      SET status = 'dibatalkan',
          cancellation_reason = ?,
          refund_status = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `).run(String(reason).trim(), wasPaid ? 'diproses_1_hari' : 'tidak_ada', bookingId);

    // Release slot capacity
    db.prepare('UPDATE schedule_slots SET booked_count = MAX(0, booked_count - 1) WHERE id = ?').run(booking.slot_id);

    if (wasPaid) {
      db.prepare("UPDATE transactions SET status = 'refunded' WHERE booking_id = ?").run(bookingId);
    }
  });

  await dispatchNotification({
    userId: booking.owner_id,
    bookingId: booking.id,
    subject: `Reservasi ${booking.booking_code} Dibatalkan`,
    message: `Reservasi ${booking.booking_code} (${booking.service_name_snapshot} untuk ${booking.pet_name}) di ${booking.business_name} telah dibatalkan.${wasPaid ? ' Pengembalian dana Anda sedang diproses dan maksimal diterima dalam 1 hari kerja.' : ''}`,
    fallbackUrl: `/konfirmasi/${booking.booking_code}`
  });

  res.json({
    message: wasPaid
      ? 'Reservasi dibatalkan dan slot telah dilepaskan. Pengembalian dana diproses dalam 1 hari kerja.'
      : 'Reservasi berhasil dibatalkan dan slot telah dilepaskan.',
    refundStatus: wasPaid ? 'diproses_1_hari' : 'tidak_ada'
  });
});

export default router;
