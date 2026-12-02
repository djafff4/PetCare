import { Router } from 'express';
import { db, addDaysISO, generateCode, runTransaction, formatDateISO } from '../db.js';
import { hashPassword, verifyPassword, encryptPII, decryptPII, signToken } from '../crypto.js';
import { authRequired } from '../middleware.js';

const router = Router();

function formatUserResponse(userRow) {
  let partner = null;
  if (userRow.role === 'mitra') {
    const p = db
      .prepare(`
        SELECT p.*, s.status AS subscription_status, s.trial_ends_at, s.current_period_end, s.monthly_fee, s.bonus_months
        FROM partners p
        LEFT JOIN subscriptions s ON s.partner_id = p.id
        WHERE p.user_id = ?
      `)
      .get(userRow.id);
    if (p) {
      partner = {
        ...p,
        whatsapp: decryptPII(p.whatsapp_encrypted)
      };
      delete partner.whatsapp_encrypted;
    }
  }
  return {
    id: userRow.id,
    name: userRow.name,
    email: userRow.email,
    whatsapp: decryptPII(userRow.whatsapp_encrypted),
    role: userRow.role,
    privacyConsent: Boolean(userRow.privacy_consent),
    privacyConsentAt: userRow.privacy_consent_at,
    partner
  };
}

// POST /api/auth/register — F-01, F-02 (wajib persetujuan UU PDP), & pendaftaran mitra + kode rujukan (F-16)
router.post('/register', (req, res) => {
  const {
    name,
    email,
    password,
    whatsapp,
    role = 'pemilik',
    privacyConsent,
    // Optional partner fields
    businessName,
    category,
    area,
    address,
    description,
    operatingHours,
    kennelCapacity,
    licenseNumber,
    referralCode
  } = req.body || {};

  // F-02 & Kriteria Penerimaan #5: Data pribadi tidak boleh disimpan sebelum persetujuan eksplisit
  if (privacyConsent !== true) {
    return res.status(400).json({
      error:
        'Persetujuan kebijakan privasi & pemrosesan data pribadi (UU No. 27 Tahun 2022) wajib disetujui sebelum data Anda dapat disimpan.'
    });
  }

  if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
    return res.status(400).json({ error: 'Nama, email, dan kata sandi (min. 6 karakter) wajib diisi.' });
  }
  if (!whatsapp?.trim()) {
    return res.status(400).json({ error: 'Nomor WhatsApp aktif wajib diisi untuk konfirmasi dan pengingat.' });
  }
  if (!['pemilik', 'mitra'].includes(role)) {
    return res.status(400).json({ error: 'Peran akun hanya boleh pemilik atau mitra.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: 'Email tersebut sudah terdaftar. Silakan masuk atau gunakan email lain.' });
  }

  if (role === 'mitra') {
    if (!businessName?.trim() || !['klinik', 'grooming', 'penitipan'].includes(category) || !area?.trim() || !address?.trim()) {
      return res.status(400).json({
        error: 'Data usaha mitra (nama usaha, jenis layanan, wilayah Tegal, dan alamat) wajib dilengkapi.'
      });
    }
  }

  let referrerPartner = null;
  if (role === 'mitra' && referralCode?.trim()) {
    referrerPartner = db
      .prepare('SELECT id, business_name FROM partners WHERE UPPER(referral_code) = UPPER(?)')
      .get(referralCode.trim());
    if (!referrerPartner) {
      return res.status(400).json({ error: 'Kode rujukan mitra tidak ditemukan. Periksa kembali atau kosongkan.' });
    }
  }

  try {
    const userId = runTransaction(() => {
      const nowIso = new Date().toISOString();
      const uRes = db
        .prepare(`
          INSERT INTO users (name, email, password_hash, whatsapp_encrypted, role, privacy_consent, privacy_consent_at)
          VALUES (?, ?, ?, ?, ?, 1, ?)
        `)
        .run(
          name.trim(),
          normalizedEmail,
          hashPassword(password),
          encryptPII(whatsapp.trim()),
          role,
          nowIso
        );
      const newUserId = uRes.lastInsertRowid;

      if (role === 'mitra') {
        const myRefCode = generateCode('MITRA', 6);
        const pRes = db
          .prepare(`
            INSERT INTO partners (
              user_id, business_name, category, area, address, whatsapp_encrypted,
              description, operating_hours, kennel_capacity, license_number,
              verification_status, referral_code, referred_by_partner_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
          `)
          .run(
            newUserId,
            businessName.trim(),
            category,
            area.trim(),
            address.trim(),
            encryptPII(whatsapp.trim()),
            (description || '').trim(),
            (operatingHours || '08:00 - 18:00 WIB').trim(),
            category === 'penitipan' ? Math.max(1, Number(kennelCapacity) || 4) : 0,
            (licenseNumber || '').trim(),
            myRefCode,
            referrerPartner ? referrerPartner.id : null
          );
        const partnerId = pRes.lastInsertRowid;

        // F-13: Uji coba gratis 30 hari otomatis
        const trialEnd = addDaysISO(nowIso, 30);
        db.prepare(`
          INSERT INTO subscriptions (partner_id, plan_name, monthly_fee, status, trial_ends_at, current_period_end)
          VALUES (?, 'Paket Mitra Standar', 100000, 'trial', ?, ?)
        `).run(partnerId, trialEnd, trialEnd);

        // F-16: Catat rujukan jika ada (bonus 1 bulan gratis dicairkan saat mitra baru terverifikasi)
        if (referrerPartner) {
          db.prepare(`
            INSERT INTO referrals (referrer_partner_id, referred_partner_id, reward_months, status)
            VALUES (?, ?, 1, 'pending')
          `).run(referrerPartner.id, partnerId);
        }

        // Seed starter schedule slots for next 3 days to help onboarding
        const starterSlot = db.prepare(`
          INSERT OR IGNORE INTO schedule_slots (partner_id, slot_date, start_time, end_time, capacity)
          VALUES (?, ?, ?, ?, ?)
        `);
        const cap = category === 'penitipan' ? Math.max(1, Number(kennelCapacity) || 4) : 2;
        for (let d = 0; d < 3; d++) {
          starterSlot.run(partnerId, formatDateISO(d), '09:00', '11:00', cap);
          starterSlot.run(partnerId, formatDateISO(d), '13:00', '15:00', cap);
        }
      }

      return newUserId;
    });

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const token = signToken({ sub: userRow.id, role: userRow.role });
    res.status(201).json({
      message:
        role === 'mitra'
          ? 'Pendaftaran mitra berhasil! Unggah dokumen izin praktik Anda di Dashboard Mitra agar layanan dapat diverifikasi admin.'
          : 'Pendaftaran berhasil! Selamat datang di PetCare Connect.',
      token,
      user: formatUserResponse(userRow)
    });
  } catch (err) {
    res.status(500).json({ error: `Gagal mendaftar: ${err.message}` });
  }
});

// POST /api/auth/login — F-01
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password) {
    return res.status(400).json({ error: 'Email dan kata sandi wajib diisi.' });
  }
  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!userRow || userRow.is_deleted) {
    return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
  }
  if (!verifyPassword(password, userRow.password_hash)) {
    return res.status(401).json({ error: 'Email atau kata sandi tidak sesuai.' });
  }
  const token = signToken({ sub: userRow.id, role: userRow.role });
  res.json({
    token,
    user: formatUserResponse(userRow)
  });
});

// GET /api/auth/me
router.get('/me', authRequired, (req, res) => {
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: formatUserResponse(userRow) });
});

// PUT /api/auth/profile — Update nama / nomor WhatsApp (encrypted)
router.put('/profile', authRequired, (req, res) => {
  const { name, whatsapp } = req.body || {};
  if (!name?.trim()) {
    return res.status(400).json({ error: 'Nama tidak boleh kosong.' });
  }
  db.prepare('UPDATE users SET name = ?, whatsapp_encrypted = ? WHERE id = ?').run(
    name.trim(),
    encryptPII((whatsapp || '').trim()),
    req.user.id
  );
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ message: 'Profil berhasil diperbarui.', user: formatUserResponse(userRow) });
});

// DELETE /api/auth/account — F-17 Hapus data atas permintaan pengguna (UU PDP No. 27 Tahun 2022)
router.delete('/account', authRequired, (req, res) => {
  const { password, reason = '' } = req.body || {};
  if (req.user.role === 'admin') {
    return res.status(400).json({ error: 'Akun Admin utama tidak dapat dihapus lewat fitur ini.' });
  }
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!password || !verifyPassword(password, userRow.password_hash)) {
    return res.status(400).json({ error: 'Konfirmasi kata sandi tidak sesuai.' });
  }

  const emailMasked = userRow.email.replace(/(^.).+(@.*$)/, '$1***$2');
  runTransaction(() => {
    // Delete personal pet & reminder data, anonymize user record to preserve financial audit integrity
    db.prepare('DELETE FROM reminders WHERE owner_id = ?').run(req.user.id);
    db.prepare('DELETE FROM health_records WHERE owner_id = ?').run(req.user.id);
    db.prepare('DELETE FROM pets WHERE owner_id = ?').run(req.user.id);
    if (userRow.role === 'mitra') {
      db.prepare("UPDATE partners SET verification_status = 'rejected', whatsapp_encrypted = '', address = '[Dihapus atas permintaan UU PDP]' WHERE user_id = ?").run(req.user.id);
    }
    db.prepare(`
      UPDATE users
      SET name = 'Pengguna Dihapus (UU PDP)',
          email = ?,
          whatsapp_encrypted = '',
          is_deleted = 1,
          deleted_at = datetime('now')
      WHERE id = ?
    `).run(`deleted_${req.user.id}_${Date.now()}@anon.petcare.id`, req.user.id);

    db.prepare(`
      INSERT INTO data_deletion_requests (user_id, user_email_masked, reason, status)
      VALUES (?, ?, ?, 'selesai')
    `).run(req.user.id, emailMasked, String(reason).slice(0, 300));
  });

  res.json({
    message:
      'Permintaan penghapusan data pribadi Anda telah diproses sesuai UU No. 27 Tahun 2022. Seluruh data profil hewan dan informasi kontak Anda telah dihapus.'
  });
});

export default router;
