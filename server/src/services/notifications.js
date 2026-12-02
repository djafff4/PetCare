import { db, maskPhone } from '../db.js';
import { decryptPII } from '../crypto.js';

export function getNotificationSimConfig() {
  const rows = db
    .prepare("SELECT key, value FROM system_settings WHERE key IN ('simulate_wa_failure', 'simulate_email_failure')")
    .all();
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value === 'true']));
  return {
    simulateWaFailure: Boolean(map.simulate_wa_failure),
    simulateEmailFailure: Boolean(map.simulate_email_failure)
  };
}

export function setNotificationSimConfig({ simulateWaFailure, simulateEmailFailure }) {
  const stmt = db.prepare('INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)');
  if (typeof simulateWaFailure === 'boolean') {
    stmt.run('simulate_wa_failure', simulateWaFailure ? 'true' : 'false');
  }
  if (typeof simulateEmailFailure === 'boolean') {
    stmt.run('simulate_email_failure', simulateEmailFailure ? 'true' : 'false');
  }
  return getNotificationSimConfig();
}

async function trySendWhatsApp({ phone, message, simFail }) {
  if (simFail) {
    return { ok: false, error: 'Simulasi gangguan WhatsApp Gateway API (timeout / tidak dapat dijangkau).' };
  }
  if (process.env.WA_GATEWAY_URL && process.env.WA_GATEWAY_TOKEN) {
    try {
      const resp = await fetch(process.env.WA_GATEWAY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.WA_GATEWAY_TOKEN}`
        },
        body: JSON.stringify({ target: phone, message })
      });
      if (!resp.ok) {
        return { ok: false, error: `HTTP ${resp.status} dari WhatsApp Gateway` };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message };
    }
  }
  // Simulation mode success
  return { ok: true };
}

async function trySendEmail({ email, subject, message, simFail }) {
  if (simFail) {
    return { ok: false, error: 'Simulasi gangguan server email cadangan (SMTP unreachable).' };
  }
  if (!email) {
    return { ok: false, error: 'Alamat email pengguna tidak tersedia.' };
  }
  // Production SMTP adapter hook can be added here via nodemailer when SMTP_HOST is configured
  return { ok: true };
}

/**
 * Dispatcher dengan rantai fallback sesuai PRD Bagian 9 & 15:
 * 1) WhatsApp Gateway -> 2) Email cadangan -> 3) Tautan konfirmasi langsung & kontak mitra
 */
export async function dispatchNotification({
  userId,
  bookingId = null,
  reminderId = null,
  subject,
  message,
  fallbackUrl = ''
}) {
  const user = db
    .prepare('SELECT id, name, email, whatsapp_encrypted FROM users WHERE id = ?')
    .get(userId);
  if (!user) return { channelUsed: 'none', status: 'failed' };

  const phone = decryptPII(user.whatsapp_encrypted);
  const maskedPhone = maskPhone(phone);
  const config = getNotificationSimConfig();

  const insertLog = db.prepare(`
    INSERT INTO notification_logs (user_id, booking_id, reminder_id, channel, recipient, subject, message, status, error_detail, fallback_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Step 1: WhatsApp Gateway
  const waRes = await trySendWhatsApp({ phone, message, simFail: config.simulateWaFailure });
  if (waRes.ok) {
    insertLog.run(userId, bookingId, reminderId, 'whatsapp', maskedPhone, subject, message, 'sent', '', fallbackUrl);
    return { channelUsed: 'whatsapp', reminderStatus: 'sent_wa', fallbackUrl };
  }
  insertLog.run(userId, bookingId, reminderId, 'whatsapp', maskedPhone, subject, message, 'failed', waRes.error, fallbackUrl);

  // Step 2: Email Fallback
  const emailRes = await trySendEmail({
    email: user.email,
    subject,
    message,
    simFail: config.simulateEmailFailure
  });
  if (emailRes.ok) {
    insertLog.run(userId, bookingId, reminderId, 'email', user.email, subject, message, 'sent', '', fallbackUrl);
    return { channelUsed: 'email', reminderStatus: 'sent_email_fallback', fallbackUrl };
  }
  insertLog.run(userId, bookingId, reminderId, 'email', user.email, subject, message, 'failed', emailRes.error, fallbackUrl);

  // Step 3: Backup confirmation link & direct partner contact (F-14)
  insertLog.run(
    userId,
    bookingId,
    reminderId,
    'backup_link',
    user.email || maskedPhone,
    `${subject} (Tautan Cadangan)`,
    `${message} — Notifikasi WA & Email gagal; pengguna tetap dapat memeriksa status via tautan konfirmasi langsung.`,
    'fallback_ready',
    'WA dan Email gagal; tautan cadangan aktif.',
    fallbackUrl
  );

  return { channelUsed: 'backup_link', reminderStatus: 'fallback_link_only', fallbackUrl };
}
