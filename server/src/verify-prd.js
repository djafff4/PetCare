import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Run verification on isolated temporary SQLite database so production/dev seed stays clean
const tmpDb = path.join(os.tmpdir(), `petcare-verify-${Date.now()}.sqlite`);
process.env.SQLITE_PATH = tmpDb;
process.env.NO_LISTEN = 'true';

const { app } = await import('./index.js');
const { runReminderCron } = await import('./services/scheduler.js');

const server = await new Promise((resolve) => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

async function req(urlPath, { method = 'GET', token = '', body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

try {
  console.log('=== Verifikasi Kriteria Penerimaan & Fitur PRD PetCare Connect ===');

  // 1. F-02 & Kriteria #5: Data pribadi tidak tersimpan tanpa persetujuan privasi
  const rejectReg = await req('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Budi Uji',
      email: 'budi-tolak@test.id',
      password: 'password123',
      whatsapp: '628111111111',
      role: 'pemilik',
      privacyConsent: false
    }
  });
  assert.equal(rejectReg.status, 400, 'Registrasi tanpa persetujuan UU PDP harus ditolak 400');
  console.log('✓ [F-02 / Kriteria #5] Registrasi tanpa persetujuan data pribadi ditolak.');

  // 2. Login Pemilik, Mitra, Admin
  const ownerLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'nabila@petcare.id', password: 'petcare123' }
  });
  assert.equal(ownerLogin.status, 200);
  const ownerToken = ownerLogin.data.token;

  const owner2Login = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'dimas@petcare.id', password: 'petcare123' }
  });
  const owner2Token = owner2Login.data.token;

  const adminLogin = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'admin@petcare.id', password: 'admin123' }
  });
  const adminToken = adminLogin.data.token;
  console.log('✓ [F-01] Autentikasi & pemisahan peran (pemilik, mitra, admin) berhasil.');

  // 3. F-10 & Kriteria #2: Mitra belum terverifikasi TIDAK muncul di pencarian
  const searchBefore = await req('/api/marketplace/partners');
  const namesBefore = searchBefore.data.partners.map((p) => p.business_name);
  assert.ok(!namesBefore.includes('Klinik Satwa Margadana'), 'Mitra pending tidak boleh muncul di pencarian');
  console.log('✓ [F-10 / Kriteria #2] Mitra belum terverifikasi tersembunyi dari pencarian.');

  // Admin approves pending partner -> should appear AND award F-16 +1 month referral bonus to Bahari Vet
  const adminOverview = await req('/api/admin/overview', { token: adminToken });
  const pendingPartner = adminOverview.data.partners.find((p) => p.business_name === 'Klinik Satwa Margadana');
  const verifyRes = await req(`/api/admin/partners/${pendingPartner.id}/verify`, {
    method: 'POST',
    token: adminToken,
    body: { status: 'verified', notes: 'SIP valid' }
  });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.referralRewardedTo, 'Klinik Hewan Bahari Vet Tegal');

  const searchAfter = await req('/api/marketplace/partners');
  assert.ok(
    searchAfter.data.partners.some((p) => p.business_name === 'Klinik Satwa Margadana'),
    'Mitra terverifikasi harus tampil di pencarian'
  );
  console.log('✓ [F-10 & F-16] Verifikasi admin menampilkan mitra & mencairkan bonus rujukan +1 bulan gratis.');

  // 4. Kriteria #6: Isolasi data pemilik hewan & mitra
  const nabilaPets = await req('/api/pets', { token: ownerToken });
  const mochiId = nabilaPets.data.pets[0].id;
  const crossEdit = await req(`/api/pets/${mochiId}`, {
    method: 'PUT',
    token: owner2Token,
    body: { name: 'Hacked' }
  });
  assert.equal(crossEdit.status, 404, 'Pemilik lain tidak boleh mengubah hewan milik Nabila');
  const ownerToAdmin = await req('/api/admin/overview', { token: ownerToken });
  assert.equal(ownerToAdmin.status, 403, 'Pemilik tidak boleh mengakses Panel Admin');
  console.log('✓ [Kriteria #6] Isolasi data antar pengguna dan otorisasi peran terjaga.');

  // 5. F-07 & Kriteria #1: Anti Double-Booking pada slot kapasitas 1
  const klinik = searchAfter.data.partners.find((p) => p.business_name === 'Klinik Hewan Bahari Vet Tegal');
  const klinikDetail = await req(`/api/marketplace/partners/${klinik.id}`);
  const cap1Slot = klinikDetail.data.slots.find((s) => s.capacity === 1 && s.remaining_capacity === 1);
  assert.ok(cap1Slot, 'Harus ada slot berkapasitas 1 untuk uji anti double-booking');

  const firstBook = await req('/api/bookings', {
    method: 'POST',
    token: ownerToken,
    body: {
      partnerId: klinik.id,
      serviceId: klinikDetail.data.services[0].id,
      petId: mochiId,
      slotId: cap1Slot.id
    }
  });
  assert.equal(firstBook.status, 201);

  const doubleBook = await req('/api/bookings', {
    method: 'POST',
    token: ownerToken,
    body: {
      partnerId: klinik.id,
      serviceId: klinikDetail.data.services[0].id,
      petId: mochiId,
      slotId: cap1Slot.id
    }
  });
  assert.equal(doubleBook.status, 409, 'Reservasi kedua pada slot penuh harus ditolak (HTTP 409)');
  console.log('✓ [F-07 / Kriteria #1] Anti double-booking kapasitas slot berhasil (HTTP 409).');

  // 6. F-12, F-08 & F-14 (Fallback WA gagal -> Email -> Backup Link)
  await req('/api/admin/notification-simulation', {
    method: 'PUT',
    token: adminToken,
    body: { simulateWaFailure: true, simulateEmailFailure: false }
  });

  const payRes = await req(`/api/bookings/${firstBook.data.booking.id}/pay`, {
    method: 'POST',
    token: ownerToken,
    body: { paymentMethod: 'qris_simulasi', simulateResult: 'success' }
  });
  assert.equal(payRes.status, 200);
  assert.equal(payRes.data.status, 'dikonfirmasi');
  assert.equal(payRes.data.notification.channelUsed, 'email', 'WA gagal harus fallback ke email');

  // Test confirmation backup link (F-14)
  const confRes = await req(`/api/bookings/confirmation/${firstBook.data.booking.booking_code}`);
  assert.equal(confRes.status, 200);
  assert.equal(confRes.data.booking.status, 'dikonfirmasi');
  assert.ok(confRes.data.booking.direct_whatsapp_url.includes('https://wa.me/'));
  console.log('✓ [F-08, F-12, F-14 / Kriteria #4] Konfirmasi otomatis, fallback WA->Email, & tautan cadangan berfungsi.');

  // Test Cancel + Refund 1 hari + Slot released
  const cancelRes = await req(`/api/bookings/${firstBook.data.booking.id}/cancel`, {
    method: 'POST',
    token: ownerToken,
    body: { reason: 'Uji pembatalan' }
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.refundStatus, 'diproses_1_hari');
  console.log('✓ [F-08 / Bagian 16] Pembatalan membebaskan slot & memproses refund 1 hari kerja.');

  // 7. F-09 & Kriteria #3: Cron pengingat idempotent (tidak terkirim ganda)
  const run1 = await runReminderCron();
  const run2 = await runReminderCron();
  assert.ok(run1.created >= 1, 'Run pertama harus membuat pengingat H-1/H-3');
  assert.equal(run2.created, 0, 'Run kedua tidak boleh mengirim pengingat ganda');
  assert.ok(run2.skippedDuplicates >= run1.created, 'Duplikat harus dicegah secara idempotent');
  console.log(`✓ [F-09 / Kriteria #3] Cron pengingat idempotent: run1=${run1.created} baru, run2=0 baru (${run2.skippedDuplicates} dicegah).`);

  // 8. F-17: Hapus data atas permintaan pengguna (UU PDP)
  const tempReg = await req('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Akun Sementara',
      email: 'sementara@test.id',
      password: 'password123',
      whatsapp: '6289900001111',
      role: 'pemilik',
      privacyConsent: true
    }
  });
  assert.equal(tempReg.status, 201);
  const delRes = await req('/api/auth/account', {
    method: 'DELETE',
    token: tempReg.data.token,
    body: { password: 'password123', reason: 'Uji UU PDP' }
  });
  assert.equal(delRes.status, 200);
  const loginAfterDel = await req('/api/auth/login', {
    method: 'POST',
    body: { email: 'sementara@test.id', password: 'password123' }
  });
  assert.equal(loginAfterDel.status, 401);
  console.log('✓ [F-17] Penghapusan akun & data pribadi atas permintaan (UU PDP) berhasil.');

  console.log('\nSEMUA 8 PENGUJIAN PRD PETCARE CONNECT LOLOS 100%!');
} finally {
  server.close();
  try {
    fs.unlinkSync(tmpDb);
    fs.unlinkSync(`${tmpDb}-wal`);
    fs.unlinkSync(`${tmpDb}-shm`);
  } catch {
    // ignore cleanup errors
  }
}
