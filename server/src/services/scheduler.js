import { db, formatDateISO } from '../db.js';
import { dispatchNotification } from './notifications.js';

let cronTimer = null;
let lastRunAt = null;
let lastRunSummary = { scanned: 0, created: 0, skippedDuplicates: 0 };

function daysBetween(fromDateStr, toDateStr) {
  const a = new Date(`${fromDateStr}T00:00:00`);
  const b = new Date(`${toDateStr}T00:00:00`);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

/**
 * Menjalankan cron pengingat jadwal secara idempotent (PRD F-09 & Kriteria Penerimaan #3).
 * Mengirim pengingat H-3 dan H-1 untuk jadwal vaksin, pemeriksaan, grooming, dan reservasi dikonfirmasi.
 * Unique constraint pada `reminder_key` menjamin pengingat tidak pernah terkirim ganda.
 */
export async function runReminderCron() {
  const today = formatDateISO(0);
  const candidates = [];

  // 1. Scan health records with upcoming next_due_date (H-3 and H-1, plus H-0 if not yet sent)
  const healthRows = db
    .prepare(`
      SELECT hr.id, hr.owner_id, hr.pet_id, hr.record_type, hr.title, hr.next_due_date, hr.provider_name,
             p.name AS pet_name, u.name AS owner_name
      FROM health_records hr
      JOIN pets p ON p.id = hr.pet_id
      JOIN users u ON u.id = hr.owner_id
      WHERE hr.next_due_date IS NOT NULL AND hr.next_due_date != '' AND u.is_deleted = 0
    `)
    .all();

  for (const row of healthRows) {
    const diff = daysBetween(today, row.next_due_date);
    let offsetLabel = null;
    if (diff === 3) offsetLabel = 'H-3';
    else if (diff === 1) offsetLabel = 'H-1';
    else if (diff === 0) offsetLabel = 'Hari H';
    else if (diff === 2) offsetLabel = 'H-2'; // ensure demo records 2 days ahead also visible

    if (offsetLabel) {
      const labelType =
        row.record_type === 'vaksin'
          ? 'Jadwal Vaksin'
          : row.record_type === 'grooming'
            ? 'Jadwal Grooming'
            : 'Pemeriksaan Rutin';
      candidates.push({
        reminderKey: `health:${row.id}:${row.next_due_date}:${offsetLabel}`,
        ownerId: row.owner_id,
        petId: row.pet_id,
        healthRecordId: row.id,
        bookingId: null,
        reminderType: row.record_type,
        offsetLabel,
        targetDate: row.next_due_date,
        title: `Pengingat ${offsetLabel}: ${labelType} ${row.pet_name}`,
        message: `Halo ${row.owner_name}, ini pengingat ${offsetLabel} untuk ${row.title} bagi ${row.pet_name} pada tanggal ${row.next_due_date}${row.provider_name ? ` (${row.provider_name})` : ''}. Segera lakukan reservasi di PetCare Connect agar tidak terlewat!`,
        fallbackUrl: '/dasbor-pemilik?tab=pengingat'
      });
    }
  }

  // 2. Scan confirmed bookings upcoming H-3 and H-1
  const bookingRows = db
    .prepare(`
      SELECT b.id, b.booking_code, b.owner_id, b.pet_id, b.service_name_snapshot, b.slot_date, b.slot_time,
             p.name AS pet_name, u.name AS owner_name, pr.business_name
      FROM bookings b
      JOIN pets p ON p.id = b.pet_id
      JOIN users u ON u.id = b.owner_id
      JOIN partners pr ON pr.id = b.partner_id
      WHERE b.status = 'dikonfirmasi' AND u.is_deleted = 0
    `)
    .all();

  for (const b of bookingRows) {
    const diff = daysBetween(today, b.slot_date);
    let offsetLabel = null;
    if (diff === 3) offsetLabel = 'H-3';
    else if (diff === 1) offsetLabel = 'H-1';
    else if (diff === 0) offsetLabel = 'Hari H';

    if (offsetLabel) {
      candidates.push({
        reminderKey: `booking:${b.id}:${b.slot_date}:${offsetLabel}`,
        ownerId: b.owner_id,
        petId: b.pet_id,
        healthRecordId: null,
        bookingId: b.id,
        reminderType: 'reservasi',
        offsetLabel,
        targetDate: b.slot_date,
        title: `Pengingat ${offsetLabel}: Kunjungan ${b.pet_name} ke ${b.business_name}`,
        message: `Halo ${b.owner_name}, pengingat ${offsetLabel} reservasi ${b.booking_code} (${b.service_name_snapshot}) untuk ${b.pet_name} di ${b.business_name} pada ${b.slot_date} pukul ${b.slot_time} WIB.`,
        fallbackUrl: `/konfirmasi/${b.booking_code}`
      });
    }
  }

  const insertReminder = db.prepare(`
    INSERT OR IGNORE INTO reminders (
      reminder_key, owner_id, pet_id, health_record_id, booking_id,
      reminder_type, offset_label, target_date, title, message, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
  `);

  const updateReminderStatus = db.prepare(`
    UPDATE reminders SET status = ?, channel_used = ?, sent_at = datetime('now') WHERE id = ?
  `);

  let created = 0;
  let skippedDuplicates = 0;

  for (const c of candidates) {
    const res = insertReminder.run(
      c.reminderKey,
      c.ownerId,
      c.petId,
      c.healthRecordId,
      c.bookingId,
      c.reminderType,
      c.offsetLabel,
      c.targetDate,
      c.title,
      c.message
    );

    if (res.changes === 0) {
      // Idempotency enforced: reminder already exists & dispatched
      skippedDuplicates += 1;
      continue;
    }

    created += 1;
    const reminderId = res.lastInsertRowid;
    const delivery = await dispatchNotification({
      userId: c.ownerId,
      bookingId: c.bookingId,
      reminderId,
      subject: c.title,
      message: c.message,
      fallbackUrl: c.fallbackUrl
    });

    updateReminderStatus.run(delivery.reminderStatus || 'fallback_link_only', delivery.channelUsed || 'backup_link', reminderId);
  }

  lastRunAt = new Date().toISOString();
  lastRunSummary = {
    scanned: candidates.length,
    created,
    skippedDuplicates,
    lastRunAt
  };
  return lastRunSummary;
}

export function startReminderScheduler() {
  const intervalSec = Math.max(15, Number(process.env.REMINDER_CRON_INTERVAL_SEC || 60));
  // Run once on startup so seeded H-1/H-3 reminders are ready immediately
  runReminderCron().catch((err) => console.error('[Scheduler] Initial run error:', err));
  if (cronTimer) clearInterval(cronTimer);
  cronTimer = setInterval(() => {
    runReminderCron().catch((err) => console.error('[Scheduler] Interval error:', err));
  }, intervalSec * 1000);
}

export function getSchedulerStatus() {
  return {
    active: Boolean(cronTimer),
    intervalSeconds: Math.max(15, Number(process.env.REMINDER_CRON_INTERVAL_SEC || 60)),
    ...lastRunSummary
  };
}
