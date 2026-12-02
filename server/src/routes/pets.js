import { Router } from 'express';
import { db } from '../db.js';
import { authRequired, requireRole } from '../middleware.js';
import { runReminderCron } from '../services/scheduler.js';

const router = Router();
router.use(authRequired, requireRole('pemilik'));

// GET /api/pets — F-03 daftar hewan milik pengguna sendiri (isolasi data)
router.get('/', (req, res) => {
  const pets = db
    .prepare(`
      SELECT p.*,
        (SELECT COUNT(*) FROM health_records hr WHERE hr.pet_id = p.id) AS health_record_count,
        (SELECT MIN(hr.next_due_date) FROM health_records hr WHERE hr.pet_id = p.id AND hr.next_due_date >= date('now')) AS next_upcoming_due
      FROM pets p
      WHERE p.owner_id = ?
      ORDER BY p.created_at DESC
    `)
    .all(req.user.id);
  res.json({ pets });
});

// POST /api/pets — F-03 tambah hewan baru
router.post('/', (req, res) => {
  const { name, species, breed = '', birthDate = '', gender = 'Tidak diketahui', weightKg = null, notes = '' } = req.body || {};
  if (!name?.trim() || !species?.trim()) {
    return res.status(400).json({ error: 'Nama hewan dan jenis hewan wajib diisi.' });
  }
  const result = db
    .prepare(`
      INSERT INTO pets (owner_id, name, species, breed, birth_date, gender, weight_kg, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      req.user.id,
      name.trim(),
      species.trim(),
      breed.trim(),
      birthDate || null,
      gender,
      weightKg !== null && weightKg !== '' ? Number(weightKg) : null,
      notes.trim()
    );
  const pet = db.prepare('SELECT * FROM pets WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ message: `Profil ${pet.name} berhasil disimpan.`, pet });
});

// PUT /api/pets/:id — edit profil hewan (hanya milik sendiri)
router.put('/:id', (req, res) => {
  const petId = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM pets WHERE id = ? AND owner_id = ?').get(petId, req.user.id);
  if (!existing) {
    return res.status(404).json({ error: 'Data hewan tidak ditemukan.' });
  }
  const { name, species, breed, birthDate, gender, weightKg, notes } = req.body || {};
  db.prepare(`
    UPDATE pets
    SET name = ?, species = ?, breed = ?, birth_date = ?, gender = ?, weight_kg = ?, notes = ?
    WHERE id = ? AND owner_id = ?
  `).run(
    (name ?? existing.name).trim(),
    (species ?? existing.species).trim(),
    (breed ?? existing.breed).trim(),
    birthDate !== undefined ? birthDate || null : existing.birth_date,
    gender ?? existing.gender,
    weightKg !== undefined ? (weightKg === '' || weightKg === null ? null : Number(weightKg)) : existing.weight_kg,
    (notes ?? existing.notes).trim(),
    petId,
    req.user.id
  );
  const pet = db.prepare('SELECT * FROM pets WHERE id = ?').get(petId);
  res.json({ message: 'Profil hewan berhasil diperbarui.', pet });
});

// DELETE /api/pets/:id — hapus profil hewan
router.delete('/:id', (req, res) => {
  const petId = Number(req.params.id);
  const bookingCount = db
    .prepare("SELECT COUNT(*) AS c FROM bookings WHERE pet_id = ? AND owner_id = ? AND status IN ('diajukan', 'dikonfirmasi')")
    .get(petId, req.user.id).c;
  if (bookingCount > 0) {
    return res.status(400).json({ error: 'Hewan masih memiliki reservasi aktif. Selesaikan atau batalkan reservasi terlebih dahulu.' });
  }
  const info = db.prepare('DELETE FROM pets WHERE id = ? AND owner_id = ?').run(petId, req.user.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Data hewan tidak ditemukan.' });
  }
  res.json({ message: 'Profil hewan berhasil dihapus.' });
});

// GET /api/pets/health-records — F-04 catatan vaksin & pemeriksaan milik pengguna
router.get('/health-records', (req, res) => {
  const petId = req.query.petId ? Number(req.query.petId) : null;
  let query = `
    SELECT hr.*, p.name AS pet_name, p.species AS pet_species
    FROM health_records hr
    JOIN pets p ON p.id = hr.pet_id
    WHERE hr.owner_id = ?
  `;
  const params = [req.user.id];
  if (petId) {
    query += ' AND hr.pet_id = ?';
    params.push(petId);
  }
  query += ' ORDER BY hr.performed_date DESC, hr.id DESC';
  const records = db.prepare(query).all(...params);
  res.json({ records });
});

// POST /api/pets/health-records — F-04 tambah catatan vaksin/pemeriksaan/grooming + picu cron pengingat
router.post('/health-records', async (req, res) => {
  const { petId, recordType = 'vaksin', title, performedDate, nextDueDate = '', providerName = '', notes = '' } = req.body || {};
  const pet = db.prepare('SELECT id, name FROM pets WHERE id = ? AND owner_id = ?').get(Number(petId), req.user.id);
  if (!pet) {
    return res.status(404).json({ error: 'Hewan tidak ditemukan atau bukan milik akun Anda.' });
  }
  if (!['vaksin', 'pemeriksaan', 'grooming'].includes(recordType)) {
    return res.status(400).json({ error: 'Jenis catatan tidak valid.' });
  }
  if (!title?.trim() || !performedDate) {
    return res.status(400).json({ error: 'Judul catatan dan tanggal pelaksanaan wajib diisi.' });
  }

  const info = db
    .prepare(`
      INSERT INTO health_records (pet_id, owner_id, record_type, title, performed_date, next_due_date, provider_name, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      pet.id,
      req.user.id,
      recordType,
      title.trim(),
      performedDate,
      nextDueDate || null,
      providerName.trim(),
      notes.trim()
    );

  // Immediately evaluate H-3 / H-1 reminders idempotently
  await runReminderCron();

  const record = db
    .prepare(`
      SELECT hr.*, p.name AS pet_name, p.species AS pet_species
      FROM health_records hr JOIN pets p ON p.id = hr.pet_id
      WHERE hr.id = ?
    `)
    .get(info.lastInsertRowid);

  res.status(201).json({
    message: 'Catatan kesehatan berhasil disimpan dan jadwal pengingat telah diperbarui.',
    record
  });
});

// DELETE /api/pets/health-records/:id
router.delete('/health-records/:id', (req, res) => {
  const info = db
    .prepare('DELETE FROM health_records WHERE id = ? AND owner_id = ?')
    .run(Number(req.params.id), req.user.id);
  if (info.changes === 0) {
    return res.status(404).json({ error: 'Catatan kesehatan tidak ditemukan.' });
  }
  res.json({ message: 'Catatan kesehatan dihapus.' });
});

// GET /api/pets/history — F-05 Riwayat perawatan lengkap (gabungan booking selesai + catatan kesehatan)
router.get('/history', (req, res) => {
  const petId = req.query.petId ? Number(req.query.petId) : null;

  let bookingSql = `
    SELECT b.id, b.booking_code, b.pet_id, p.name AS pet_name, p.species AS pet_species,
           pr.business_name AS provider_name, pr.category AS provider_category,
           b.service_name_snapshot AS title, b.slot_date AS date, b.slot_time,
           b.care_summary AS notes, b.price_snapshot AS price, b.status
    FROM bookings b
    JOIN pets p ON p.id = b.pet_id
    JOIN partners pr ON pr.id = b.partner_id
    WHERE b.owner_id = ? AND b.status = 'selesai'
  `;
  const bParams = [req.user.id];
  if (petId) {
    bookingSql += ' AND b.pet_id = ?';
    bParams.push(petId);
  }
  const completedBookings = db.prepare(bookingSql).all(...bParams).map((row) => ({
    ...row,
    source: 'reservasi'
  }));

  let hrSql = `
    SELECT hr.id, hr.pet_id, p.name AS pet_name, p.species AS pet_species,
           hr.provider_name, hr.record_type AS provider_category,
           hr.title, hr.performed_date AS date, hr.next_due_date, hr.notes
    FROM health_records hr
    JOIN pets p ON p.id = hr.pet_id
    WHERE hr.owner_id = ?
  `;
  const hParams = [req.user.id];
  if (petId) {
    hrSql += ' AND hr.pet_id = ?';
    hParams.push(petId);
  }
  const healthItems = db.prepare(hrSql).all(...hParams).map((row) => ({
    ...row,
    source: 'catatan_kesehatan'
  }));

  const timeline = [...completedBookings, ...healthItems].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  res.json({ history: timeline });
});

export default router;
