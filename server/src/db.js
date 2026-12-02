import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword, encryptPII, generateCode } from './crypto.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isVercel = Boolean(process.env.VERCEL);
const dataDir = isVercel ? path.join(os.tmpdir(), 'petcare-data') : path.resolve(__dirname, '../data');
const uploadsDir = isVercel ? path.join(os.tmpdir(), 'petcare-uploads') : path.resolve(__dirname, '../uploads');

fs.mkdirSync(dataDir, { recursive: true });
fs.mkdirSync(uploadsDir, { recursive: true });

export const DB_PATH = process.env.SQLITE_PATH || path.join(dataDir, 'petcare.sqlite');
export const UPLOADS_DIR = uploadsDir;

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function runTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback failure
    }
    throw err;
  }
}

export function formatDateISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(baseIso, days) {
  const d = baseIso ? new Date(baseIso) : new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      whatsapp_encrypted TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK(role IN ('pemilik', 'mitra', 'admin')),
      privacy_consent INTEGER NOT NULL DEFAULT 0,
      privacy_consent_at TEXT,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      species TEXT NOT NULL,
      breed TEXT NOT NULL DEFAULT '',
      birth_date TEXT,
      gender TEXT DEFAULT 'Tidak diketahui',
      weight_kg REAL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS health_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pet_id INTEGER NOT NULL REFERENCES pets(id) ON DELETE CASCADE,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      record_type TEXT NOT NULL CHECK(record_type IN ('vaksin', 'pemeriksaan', 'grooming')),
      title TEXT NOT NULL,
      performed_date TEXT NOT NULL,
      next_due_date TEXT,
      provider_name TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS partners (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      business_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('klinik', 'grooming', 'penitipan')),
      area TEXT NOT NULL,
      address TEXT NOT NULL,
      whatsapp_encrypted TEXT NOT NULL DEFAULT '',
      description TEXT DEFAULT '',
      operating_hours TEXT DEFAULT '08:00 - 20:00',
      kennel_capacity INTEGER DEFAULT 0,
      license_number TEXT DEFAULT '',
      license_doc_name TEXT DEFAULT '',
      license_doc_url TEXT DEFAULT '',
      verification_status TEXT NOT NULL DEFAULT 'pending' CHECK(verification_status IN ('pending', 'verified', 'rejected')),
      verification_notes TEXT DEFAULT '',
      verified_at TEXT,
      referral_code TEXT UNIQUE,
      referred_by_partner_id INTEGER REFERENCES partners(id),
      onboarding_assisted INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      price INTEGER NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 45,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS schedule_slots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
      slot_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      capacity INTEGER NOT NULL DEFAULT 1,
      booked_count INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(partner_id, slot_date, start_time)
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT NOT NULL UNIQUE,
      owner_id INTEGER NOT NULL REFERENCES users(id),
      pet_id INTEGER NOT NULL REFERENCES pets(id),
      partner_id INTEGER NOT NULL REFERENCES partners(id),
      service_id INTEGER NOT NULL REFERENCES services(id),
      slot_id INTEGER NOT NULL REFERENCES schedule_slots(id),
      service_name_snapshot TEXT NOT NULL,
      price_snapshot INTEGER NOT NULL,
      slot_date TEXT NOT NULL,
      slot_time TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'diajukan' CHECK(status IN ('diajukan', 'dikonfirmasi', 'selesai', 'dibatalkan')),
      notes TEXT DEFAULT '',
      care_summary TEXT DEFAULT '',
      cancellation_reason TEXT DEFAULT '',
      refund_status TEXT NOT NULL DEFAULT 'tidak_ada' CHECK(refund_status IN ('tidak_ada', 'diproses_1_hari', 'selesai')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER REFERENCES bookings(id),
      partner_id INTEGER NOT NULL REFERENCES partners(id),
      owner_id INTEGER REFERENCES users(id),
      tx_type TEXT NOT NULL DEFAULT 'reservasi' CHECK(tx_type IN ('reservasi', 'langganan')),
      midtrans_order_id TEXT NOT NULL UNIQUE,
      payment_method TEXT DEFAULT 'midtrans_simulasi',
      gross_amount INTEGER NOT NULL,
      platform_commission INTEGER NOT NULL DEFAULT 0,
      pg_fee INTEGER NOT NULL DEFAULT 0,
      net_platform_margin INTEGER NOT NULL DEFAULT 0,
      partner_net_amount INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'paid', 'failed', 'refunded')),
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      partner_id INTEGER NOT NULL UNIQUE REFERENCES partners(id) ON DELETE CASCADE,
      plan_name TEXT NOT NULL DEFAULT 'Paket Mitra Standar',
      monthly_fee INTEGER NOT NULL DEFAULT 100000,
      status TEXT NOT NULL DEFAULT 'trial' CHECK(status IN ('trial', 'active', 'expired', 'cancelled')),
      trial_ends_at TEXT NOT NULL,
      current_period_end TEXT NOT NULL,
      bonus_months INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS referrals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      referrer_partner_id INTEGER NOT NULL REFERENCES partners(id),
      referred_partner_id INTEGER NOT NULL UNIQUE REFERENCES partners(id),
      reward_months INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'awarded')),
      awarded_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reminder_key TEXT NOT NULL UNIQUE,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pet_id INTEGER REFERENCES pets(id) ON DELETE CASCADE,
      health_record_id INTEGER REFERENCES health_records(id) ON DELETE CASCADE,
      booking_id INTEGER REFERENCES bookings(id) ON DELETE CASCADE,
      reminder_type TEXT NOT NULL CHECK(reminder_type IN ('vaksin', 'pemeriksaan', 'grooming', 'reservasi')),
      offset_label TEXT NOT NULL,
      target_date TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'sent_wa', 'sent_email_fallback', 'fallback_link_only')),
      channel_used TEXT DEFAULT '',
      sent_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      reminder_id INTEGER REFERENCES reminders(id) ON DELETE SET NULL,
      channel TEXT NOT NULL CHECK(channel IN ('whatsapp', 'email', 'backup_link')),
      recipient TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('sent', 'failed', 'fallback_ready')),
      error_detail TEXT DEFAULT '',
      fallback_url TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS data_deletion_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      user_email_masked TEXT NOT NULL,
      reason TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'selesai',
      processed_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Default notification simulation toggles (allows live testing of F-14 fallback chain!)
  const upsertSetting = db.prepare('INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)');
  upsertSetting.run('simulate_wa_failure', 'false');
  upsertSetting.run('simulate_email_failure', 'false');
}

export function seedIfEmpty(forceReset = false) {
  if (forceReset) {
    db.exec(`
      DELETE FROM notification_logs;
      DELETE FROM reminders;
      DELETE FROM referrals;
      DELETE FROM transactions;
      DELETE FROM bookings;
      DELETE FROM schedule_slots;
      DELETE FROM services;
      DELETE FROM subscriptions;
      DELETE FROM partners;
      DELETE FROM health_records;
      DELETE FROM pets;
      DELETE FROM data_deletion_requests;
      DELETE FROM users;
    `);
  }

  const count = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  if (count > 0) return;

  const nowIso = new Date().toISOString();

  // 1. Seed Users
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, whatsapp_encrypted, role, privacy_consent, privacy_consent_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  const adminId = insertUser.run(
    'Admin PetCare Connect',
    'admin@petcare.id',
    hashPassword('admin123'),
    encryptPII('6281200000001'),
    'admin',
    nowIso
  ).lastInsertRowid;

  const ownerId = insertUser.run(
    'Nabila Rahma',
    'nabila@petcare.id',
    hashPassword('petcare123'),
    encryptPII('6285711223344'),
    'pemilik',
    nowIso
  ).lastInsertRowid;

  const owner2Id = insertUser.run(
    'Dimas Pratama',
    'dimas@petcare.id',
    hashPassword('petcare123'),
    encryptPII('6285799887766'),
    'pemilik',
    nowIso
  ).lastInsertRowid;

  const klinikUserId = insertUser.run(
    'drh. Ratna Kusuma',
    'klinik@petcare.id',
    hashPassword('petcare123'),
    encryptPII('6281326101122'),
    'mitra',
    nowIso
  ).lastInsertRowid;

  const groomingUserId = insertUser.run(
    'Salsa Wulandari',
    'grooming@petcare.id',
    hashPassword('petcare123'),
    encryptPII('6285640223344'),
    'mitra',
    nowIso
  ).lastInsertRowid;

  const hotelUserId = insertUser.run(
    'Budi Santoso',
    'hotel@petcare.id',
    hashPassword('petcare123'),
    encryptPII('6281911556677'),
    'mitra',
    nowIso
  ).lastInsertRowid;

  const pendingUserId = insertUser.run(
    'drh. Hendra Wijaya',
    'pending@petcare.id',
    hashPassword('petcare123'),
    encryptPII('6282133445566'),
    'mitra',
    nowIso
  ).lastInsertRowid;

  // 2. Seed Pets for Nabila & Dimas
  const insertPet = db.prepare(`
    INSERT INTO pets (owner_id, name, species, breed, birth_date, gender, weight_kg, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const mochiId = insertPet.run(
    ownerId,
    'Mochi',
    'Kucing',
    'Scottish Fold',
    '2024-03-14',
    'Betina',
    3.8,
    'Agak pemalu dengan hairdryer kencang, alergi ikan tongkol.'
  ).lastInsertRowid;

  const bobaId = insertPet.run(
    ownerId,
    'Boba',
    'Anjing',
    'Pomeranian',
    '2023-08-22',
    'Jantan',
    4.2,
    'Aktif dan ramah. Perlu sisir bulu rutin agar tidak kusut.'
  ).lastInsertRowid;

  const miloId = insertPet.run(
    owner2Id,
    'Milo',
    'Kucing',
    'Domestik Short Hair',
    '2024-06-05',
    'Jantan',
    4.5,
    'Sangat tenang saat diperiksa.'
  ).lastInsertRowid;

  // 3. Seed Health Records (including upcoming due dates in +1 and +3 days so H-1 and H-3 reminders trigger!)
  const insertHealth = db.prepare(`
    INSERT INTO health_records (pet_id, owner_id, record_type, title, performed_date, next_due_date, provider_name, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertHealth.run(
    mochiId,
    ownerId,
    'vaksin',
    'Vaksin F3 (Tricat) Tahap 1',
    formatDateISO(-30),
    formatDateISO(1),
    'Klinik Hewan Bahari Vet Tegal',
    'Kondisi fit, suhu normal 38.4°C. Lanjut booster F4 besok.'
  );

  insertHealth.run(
    bobaId,
    ownerId,
    'vaksin',
    'Vaksin Rabies & Pemeriksaan Gigi',
    formatDateISO(-60),
    formatDateISO(3),
    'Klinik Hewan Bahari Vet Tegal',
    'Jadwal booster tahunan & pembersihan karang gigi ringan.'
  );

  insertHealth.run(
    mochiId,
    ownerId,
    'grooming',
    'Grooming Anti Jamur & Potong Kuku',
    formatDateISO(-21),
    formatDateISO(3),
    'Paws & Bubbles Grooming Tegal',
    'Bulu bersih, bebas kutu. Jadwal grooming rutin tiap 3 minggu.'
  );

  insertHealth.run(
    miloId,
    owner2Id,
    'pemeriksaan',
    'Cek Kesehatan Umum & Obat Cacing',
    formatDateISO(-45),
    formatDateISO(2),
    'Klinik Hewan Bahari Vet Tegal',
    'Berat badan ideal.'
  );

  // 4. Seed Partners (3 verified + 1 pending verification for F-10 testing)
  const insertPartner = db.prepare(`
    INSERT INTO partners (
      user_id, business_name, category, area, address, whatsapp_encrypted,
      description, operating_hours, kennel_capacity, license_number, license_doc_name,
      license_doc_url, verification_status, verification_notes, verified_at, referral_code, referred_by_partner_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const klinikId = insertPartner.run(
    klinikUserId,
    'Klinik Hewan Bahari Vet Tegal',
    'klinik',
    'Tegal Timur',
    'Jl. Kolonel Sugiono No. 48, Kemandungan, Tegal Timur, Kota Tegal',
    encryptPII('6281326101122'),
    'Klinik dokter hewan berizin resmi di pusat Kota Tegal. Melayani pemeriksaan umum, vaksinasi lengkap kucing & anjing, sterilisasi, dan rawat jalan dengan rekam medis digital.',
    '08:00 - 20:00 WIB',
    0,
    'SIP-DRH/3376/2025/014',
    'SIP_drh_Ratna_Kusuma_2025.pdf',
    '/uploads/sample-sip-bahari-vet.txt',
    'verified',
    'Dokumen SIP Dokter Hewan dan NIB telah diverifikasi sesuai data Dinas Pertanian & Pangan Kota Tegal.',
    nowIso,
    'BAHARI-VET01',
    null
  ).lastInsertRowid;

  const groomingId = insertPartner.run(
    groomingUserId,
    'Paws & Bubbles Grooming Tegal',
    'grooming',
    'Tegal Barat',
    'Jl. Kapten Sudibyo No. 112, Pekauman, Tegal Barat, Kota Tegal',
    encryptPII('6285640223344'),
    'Salon grooming higienis khusus kucing dan anjing kecil dengan air hangat, sampo hypoallergenic, serta ruang tunggu nyaman bebas stres.',
    '09:00 - 18:00 WIB',
    0,
    'NIB-3376021908841',
    'NIB_Paws_Bubbles_Tegal.pdf',
    '/uploads/sample-nib-paws-bubbles.txt',
    'verified',
    'NIB dan sertifikat pelatihan groomer terverifikasi.',
    nowIso,
    'PAWS-TEGAL02',
    klinikId
  ).lastInsertRowid;

  const hotelId = insertPartner.run(
    hotelUserId,
    'Rumah Meong & Paw Hotel Slawi',
    'penitipan',
    'Slawi & Kab. Tegal',
    'Jl. Ahmad Yani No. 27, Procot, Slawi, Kab. Tegal',
    encryptPII('6281911556677'),
    'Penitipan hewan ber-AC dengan pengawasan 24 jam, kandang individual steril, laporan foto/video harian via WhatsApp, dan pencatatan pola makan.',
    '07:30 - 21:00 WIB',
    6,
    'NIB-3328051109923',
    'Izin_Usaha_PawHotel_Slawi.pdf',
    '/uploads/sample-izin-paw-hotel.txt',
    'verified',
    'Kapasitas kandang (6 unit) dan surat izin operasional terverifikasi.',
    nowIso,
    'PAWHOTEL-03',
    null
  ).lastInsertRowid;

  const pendingPartnerId = insertPartner.run(
    pendingUserId,
    'Klinik Satwa Margadana',
    'klinik',
    'Margadana',
    'Jl. Dr. Cipto Mangunkusumo No. 89, Kaligangsa, Margadana, Kota Tegal',
    encryptPII('6282133445566'),
    'Klinik hewan keluarga di wilayah Margadana dengan fokus vaksinasi, USG kehamilan hewan, dan tindakan bedah minor.',
    '09:00 - 19:00 WIB',
    0,
    'SIP-DRH/3376/2026/088',
    'SIP_drh_Hendra_Margadana.pdf',
    '/uploads/sample-sip-margadana.txt',
    'pending',
    'Menunggu pemeriksaan dokumen SIP oleh Admin Platform.',
    null,
    'MARGADANA-04',
    klinikId
  ).lastInsertRowid;

  // Create sample license files so Admin can preview/download them
  fs.writeFileSync(
    path.join(uploadsDir, 'sample-sip-bahari-vet.txt'),
    'DOKUMEN IZIN PRAKTIK DOKTER HEWAN (SIP)\nNama: drh. Ratna Kusuma\nKlinik: Klinik Hewan Bahari Vet Tegal\nNo. SIP: SIP-DRH/3376/2025/014\nWilayah: Kota Tegal\nStatus: Berlaku hingga Desember 2028\n'
  );
  fs.writeFileSync(
    path.join(uploadsDir, 'sample-nib-paws-bubbles.txt'),
    'NOMOR INDUK BERUSAHA (NIB)\nUsaha: Paws & Bubbles Grooming Tegal\nPemilik: Salsa Wulandari\nNo. NIB: NIB-3376021908841\nKategori: Jasa Perawatan Hewan Peliharaan\n'
  );
  fs.writeFileSync(
    path.join(uploadsDir, 'sample-izin-paw-hotel.txt'),
    'SURAT IZIN USAHA PENITIPAN HEWAN\nUsaha: Rumah Meong & Paw Hotel Slawi\nNo. NIB: NIB-3328051109923\nKapasitas Kandang Terdaftar: 6 Kandang Individual\n'
  );
  fs.writeFileSync(
    path.join(uploadsDir, 'sample-sip-margadana.txt'),
    'DOKUMEN PENGAJUAN SIP DOKTER HEWAN\nNama: drh. Hendra Wijaya\nKlinik: Klinik Satwa Margadana\nNo. SIP: SIP-DRH/3376/2026/088\nWilayah: Margadana, Kota Tegal\n'
  );

  // 5. Seed Subscriptions (30-day free trial & active paid subscription)
  const insertSub = db.prepare(`
    INSERT INTO subscriptions (partner_id, plan_name, monthly_fee, status, trial_ends_at, current_period_end, bonus_months)
    VALUES (?, 'Paket Mitra Standar', 100000, ?, ?, ?, ?)
  `);

  // Klinik got +1 bonus month from referring Paws & Bubbles
  insertSub.run(klinikId, 'active', addDaysISO(nowIso, -5), addDaysISO(nowIso, 55), 1);
  insertSub.run(groomingId, 'active', addDaysISO(nowIso, -2), addDaysISO(nowIso, 28), 0);
  insertSub.run(hotelId, 'trial', addDaysISO(nowIso, 24), addDaysISO(nowIso, 24), 0);
  insertSub.run(pendingPartnerId, 'trial', addDaysISO(nowIso, 30), addDaysISO(nowIso, 30), 0);

  // Seed Referral records (1 awarded, 1 pending until pendingPartnerId verified)
  const insertRef = db.prepare(`
    INSERT INTO referrals (referrer_partner_id, referred_partner_id, reward_months, status, awarded_at)
    VALUES (?, ?, 1, ?, ?)
  `);
  insertRef.run(klinikId, groomingId, 'awarded', nowIso);
  insertRef.run(klinikId, pendingPartnerId, 'pending', null);

  // 6. Seed Services
  const insertService = db.prepare(`
    INSERT INTO services (partner_id, name, description, price, duration_minutes)
    VALUES (?, ?, ?, ?, ?)
  `);

  const srvKlinikCheck = insertService.run(
    klinikId,
    'Pemeriksaan Kesehatan Umum',
    'Pemeriksaan fisik menyeluruh, suhu tubuh, telinga, kulit, dan konsultasi nutrisi bersama dokter hewan.',
    95000,
    30
  ).lastInsertRowid;

  const srvKlinikVaksin = insertService.run(
    klinikId,
    'Vaksinasi F3 / F4 Kucing Lengkap',
    'Sudah termasuk pemeriksaan pra-vaksin, vaksin impor tersertifikasi, dan pembaruan buku vaksin digital.',
    165000,
    30
  ).lastInsertRowid;

  insertService.run(
    klinikId,
    'Vaksinasi Rabies & Obat Cacing',
    'Perlindungan rabies tahunan plus pemberian obat cacing sesuai berat badan hewan.',
    130000,
    30
  );

  insertService.run(
    klinikId,
    'Sterilisasi Kucing Jantan (All-in)',
    'Tindakan steril aman dengan pembiusan terpantau, antibiotik, dan kontrol jahitan.',
    350000,
    90
  );

  const srvGroomBasic = insertService.run(
    groomingId,
    'Grooming Basic Kucing & Anjing Kecil',
    'Mandi air hangat, sampo lembut, blow dry halus, potong kuku, dan pembersihan telinga.',
    85000,
    60
  ).lastInsertRowid;

  const srvGroomAntiKutu = insertService.run(
    groomingId,
    'Grooming Anti Kutu & Jamur (Medicated)',
    'Perawatan khusus dengan sampo medicated anti kutu & jamur, conditioning, potong kuku, dan parfum aman.',
    145000,
    75
  ).lastInsertRowid;

  insertService.run(
    groomingId,
    'Spa Full Styling & Trim Bulu',
    'Mandi spa aromaterapi hewan, detangling bulu kusut, dan perapian model bulu.',
    175000,
    90
  );

  const srvHotelReg = insertService.run(
    hotelId,
    'Penitipan Kucing Reguler (Per Hari)',
    'Kandang individual steril ber-AC, pasir wangi, tempat makan minum bersih, dan update foto harian.',
    70000,
    1440
  ).lastInsertRowid;

  insertService.run(
    hotelId,
    'Suite VIP Kucing + Playtime (Per Hari)',
    'Ruang luas 2 tingkat, jam bermain terjadwal, laporan video 2x sehari via WhatsApp.',
    125000,
    1440
  );

  insertService.run(
    hotelId,
    'Penitipan Anjing Kecil (Per Hari)',
    'Area khusus anjing ras kecil, jalan santai pagi & sore, pengawasan penuh.',
    150000,
    1440
  );

  // Service for pending partner (must NOT show up in public search until verified!)
  insertService.run(
    pendingPartnerId,
    'Pemeriksaan & USG Kehamilan Hewan',
    'Pemeriksaan dokter hewan dan USG abdominal untuk kucing atau anjing.',
    150000,
    45
  );

  // 7. Seed Schedule Slots for the next 7 days (offset 0 to 6)
  const insertSlot = db.prepare(`
    INSERT INTO schedule_slots (partner_id, slot_date, start_time, end_time, capacity, booked_count)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const klinikTimes = [
    ['09:00', '10:00', 2],
    ['10:30', '11:30', 2],
    ['13:30', '14:30', 2],
    ['16:00', '17:00', 1]
  ];
  const groomingTimes = [
    ['09:30', '11:00', 2],
    ['11:30', '13:00', 1],
    ['14:00', '15:30', 2],
    ['16:00', '17:30', 2]
  ];
  const hotelTimes = [
    ['08:00', '12:00', 6],
    ['13:00', '18:00', 6]
  ];

  let confirmedSlotId = null;
  let pastSlotId = null;

  // Create one past slot for completed history
  pastSlotId = insertSlot.run(groomingId, formatDateISO(-5), '10:00', '11:30', 2, 1).lastInsertRowid;

  for (let d = 0; d < 7; d++) {
    const dateStr = formatDateISO(d);
    for (const [st, et, cap] of klinikTimes) {
      const id = insertSlot.run(klinikId, dateStr, st, et, cap, d === 1 && st === '09:00' ? 1 : 0).lastInsertRowid;
      if (d === 1 && st === '09:00') confirmedSlotId = id;
    }
    for (const [st, et, cap] of groomingTimes) {
      insertSlot.run(groomingId, dateStr, st, et, cap, 0);
    }
    for (const [st, et, cap] of hotelTimes) {
      insertSlot.run(hotelId, dateStr, st, et, cap, d === 0 && st === '08:00' ? 2 : 0);
    }
    insertSlot.run(pendingPartnerId, dateStr, '10:00', '11:00', 2, 0);
  }

  // 8. Seed Sample Bookings & Transactions (1 completed, 1 upcoming confirmed)
  const insertBooking = db.prepare(`
    INSERT INTO bookings (
      booking_code, owner_id, pet_id, partner_id, service_id, slot_id,
      service_name_snapshot, price_snapshot, slot_date, slot_time, status, notes, care_summary
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const pastBookingId = insertBooking.run(
    'PC-TGL001',
    ownerId,
    mochiId,
    groomingId,
    srvGroomAntiKutu,
    pastSlotId,
    'Grooming Anti Kutu & Jamur (Medicated)',
    145000,
    formatDateISO(-5),
    '10:00 - 11:30',
    'selesai',
    'Mohon gunakan mode angin pelan saat mengeringkan.',
    'Grooming selesai dengan baik. Bulu Mochi sudah bersih, kuku dipotong rapi, tidak ditemukan kutu aktif.'
  ).lastInsertRowid;

  const upcomingBookingId = insertBooking.run(
    'PC-TGL002',
    ownerId,
    mochiId,
    klinikId,
    srvKlinikVaksin,
    confirmedSlotId,
    'Vaksinasi F3 / F4 Kucing Lengkap',
    165000,
    formatDateISO(1),
    '09:00 - 10:00',
    'dikonfirmasi',
    'Booster vaksin F4 untuk Mochi.',
    ''
  ).lastInsertRowid;

  // Seed transactions with exact PRD formula: 10% commission, 1.5% PG fee
  const insertTx = db.prepare(`
    INSERT INTO transactions (
      booking_id, partner_id, owner_id, tx_type, midtrans_order_id, payment_method,
      gross_amount, platform_commission, pg_fee, net_platform_margin, partner_net_amount, status, paid_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?)
  `);

  const calc = (gross) => {
    const comm = Math.round(gross * 0.1);
    const pg = Math.round(gross * 0.015);
    return { comm, pg, margin: comm - pg, partnerNet: gross - comm };
  };

  const c1 = calc(145000);
  insertTx.run(
    pastBookingId, groomingId, ownerId, 'reservasi', 'MID-PC-TGL001', 'qris_simulasi',
    145000, c1.comm, c1.pg, c1.margin, c1.partnerNet, addDaysISO(nowIso, -5)
  );

  const c2 = calc(165000);
  insertTx.run(
    upcomingBookingId, klinikId, ownerId, 'reservasi', 'MID-PC-TGL002', 'va_bca_simulasi',
    165000, c2.comm, c2.pg, c2.margin, c2.partnerNet, nowIso
  );

  // Subscription payments for Klinik & Grooming (Rp 100.000/month)
  insertTx.run(
    null, klinikId, klinikUserId, 'langganan', 'MID-SUB-KLINIK01', 'va_mandiri_simulasi',
    100000, 100000, 1500, 98500, 0, addDaysISO(nowIso, -5)
  );
  insertTx.run(
    null, groomingId, groomingUserId, 'langganan', 'MID-SUB-GROOM02', 'gopay_simulasi',
    100000, 100000, 1500, 98500, 0, addDaysISO(nowIso, -2)
  );

  // Seed initial notification log for the confirmed booking
  db.prepare(`
    INSERT INTO notification_logs (user_id, booking_id, channel, recipient, subject, message, status, fallback_url)
    VALUES (?, ?, 'whatsapp', '62857****3344', 'Konfirmasi Reservasi PC-TGL002',
    'Halo Nabila Rahma! Reservasi Vaksinasi F3 / F4 Kucing Lengkap untuk Mochi di Klinik Hewan Bahari Vet Tegal telah DIKONFIRMASI otomatis.',
    'sent', '/konfirmasi/PC-TGL002')
  `).run(ownerId, upcomingBookingId);

  console.log(`[PetCare DB] Seeded successfully (Admin: ${adminId}, Owner: ${ownerId}, Verified Partners: 3, Pending Partners: 1)`);
}

// Helper to mask phone number in logs for privacy
export function maskPhone(phone) {
  const s = String(phone || '').replace(/\D/g, '');
  if (s.length <= 6) return '***';
  return `${s.slice(0, 4)}****${s.slice(-4)}`;
}

// Re-export code helper
export { generateCode };
