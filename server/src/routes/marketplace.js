import { Router } from 'express';
import { db, formatDateISO } from '../db.js';
import { decryptPII } from '../crypto.js';

const router = Router();

export const TEGAL_AREAS = [
  'Tegal Barat',
  'Tegal Timur',
  'Tegal Selatan',
  'Margadana',
  'Slawi & Kab. Tegal'
];

// GET /api/marketplace/meta — daftar wilayah & kategori layanan Kota Tegal
router.get('/meta', (_req, res) => {
  res.json({
    areas: TEGAL_AREAS,
    categories: [
      { id: 'klinik', label: 'Dokter Hewan & Klinik' },
      { id: 'grooming', label: 'Jasa Grooming' },
      { id: 'penitipan', label: 'Penitipan Hewan' }
    ]
  });
});

// GET /api/marketplace/partners — F-06 Pencarian layanan (HANYA mitra terverifikasi!)
// Kriteria Penerimaan #2: Mitra yang belum terverifikasi tidak muncul di hasil pencarian.
router.get('/partners', (req, res) => {
  const { category = '', area = '', date = '', q = '' } = req.query;

  let sql = `
    SELECT p.id, p.business_name, p.category, p.area, p.address, p.description,
           p.operating_hours, p.kennel_capacity, p.license_number, p.verified_at,
           s.status AS subscription_status,
           (SELECT MIN(sv.price) FROM services sv WHERE sv.partner_id = p.id AND sv.is_active = 1) AS min_price,
           (SELECT COUNT(*) FROM services sv WHERE sv.partner_id = p.id AND sv.is_active = 1) AS service_count
    FROM partners p
    LEFT JOIN subscriptions s ON s.partner_id = p.id
    WHERE p.verification_status = 'verified'
      AND (s.status IN ('trial', 'active') OR s.status IS NULL)
  `;
  const params = [];

  if (category && ['klinik', 'grooming', 'penitipan'].includes(category)) {
    sql += ' AND p.category = ?';
    params.push(category);
  }
  if (area && area !== 'semua') {
    sql += ' AND p.area = ?';
    params.push(area);
  }
  if (q && q.trim()) {
    sql += ' AND (p.business_name LIKE ? OR p.description LIKE ? OR p.address LIKE ? OR EXISTS (SELECT 1 FROM services sv WHERE sv.partner_id = p.id AND sv.is_active = 1 AND sv.name LIKE ?))';
    const like = `%${q.trim()}%`;
    params.push(like, like, like, like);
  }
  if (date) {
    sql += ' AND EXISTS (SELECT 1 FROM schedule_slots sl WHERE sl.partner_id = p.id AND sl.slot_date = ? AND sl.is_active = 1 AND sl.booked_count < sl.capacity)';
    params.push(date);
  }

  sql += ' ORDER BY p.id ASC';

  const partners = db.prepare(sql).all(...params).map((p) => {
    const services = db
      .prepare('SELECT id, name, price, duration_minutes FROM services WHERE partner_id = ? AND is_active = 1 ORDER BY price ASC')
      .all(p.id);
    const targetDate = date || formatDateISO(0);
    const availableSlotsToday = db
      .prepare('SELECT COALESCE(SUM(capacity - booked_count), 0) AS rem FROM schedule_slots WHERE partner_id = ? AND slot_date >= ? AND is_active = 1 AND booked_count < capacity')
      .get(p.id, targetDate).rem;

    return {
      ...p,
      services,
      availableSlotsCount: availableSlotsToday
    };
  });

  res.json({ partners });
});

// GET /api/marketplace/partners/:id — Detail mitra terverifikasi + layanan + slot tersedia
router.get('/partners/:id', (req, res) => {
  const partnerId = Number(req.params.id);
  const partner = db
    .prepare(`
      SELECT p.id, p.business_name, p.category, p.area, p.address, p.whatsapp_encrypted,
             p.description, p.operating_hours, p.kennel_capacity, p.license_number,
             p.verification_status, p.verified_at
      FROM partners p
      WHERE p.id = ? AND p.verification_status = 'verified'
    `)
    .get(partnerId);

  if (!partner) {
    return res.status(404).json({ error: 'Mitra tidak ditemukan atau belum terverifikasi.' });
  }

  const services = db
    .prepare('SELECT id, name, description, price, duration_minutes FROM services WHERE partner_id = ? AND is_active = 1 ORDER BY price ASC')
    .all(partnerId);

  const fromDate = req.query.date || formatDateISO(0);
  const slots = db
    .prepare(`
      SELECT id, slot_date, start_time, end_time, capacity, booked_count,
             (capacity - booked_count) AS remaining_capacity
      FROM schedule_slots
      WHERE partner_id = ? AND slot_date >= ? AND is_active = 1
      ORDER BY slot_date ASC, start_time ASC
    `)
    .all(partnerId, fromDate);

  const whatsapp = decryptPII(partner.whatsapp_encrypted);
  delete partner.whatsapp_encrypted;

  res.json({
    partner: { ...partner, whatsapp },
    services,
    slots
  });
});

export default router;
