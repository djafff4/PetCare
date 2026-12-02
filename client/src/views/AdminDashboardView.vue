<template>
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6">
      <div>
        <p class="text-xs font-bold uppercase tracking-wider text-rose-700">Panel Admin Platform · F-15</p>
        <h1 class="text-2xl font-extrabold text-stone-900">Kendali Verifikasi, Komisi &amp; Notifikasi</h1>
        <p class="text-sm text-stone-500">Verifikasi izin mitra sebelum tampil, pantau komisi 10%, titik impas, dan cron pengingat.</p>
      </div>
      <button type="button" @click="loadOverview" class="btn-secondary text-xs">Segarkan Data</button>
    </div>

    <div
      v-if="flashMsg"
      class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center justify-between"
    >
      <span>{{ flashMsg }}</span>
      <button type="button" @click="flashMsg = ''" class="text-xs font-bold underline cursor-pointer">Tutup</button>
    </div>

    <!-- KPI Grid -->
    <div v-if="metrics" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Status Mitra</p>
        <p class="mt-1 text-2xl font-extrabold text-stone-900 tabular-nums">
          {{ metrics.verifiedPartners }} <span class="text-sm font-semibold text-emerald-700">Aktif</span>
        </p>
        <p class="text-xs text-amber-700 font-semibold mt-0.5">{{ metrics.pendingPartners }} menunggu verifikasi</p>
      </div>

      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Komisi Reservasi (10%)</p>
        <p class="mt-1 text-xl font-extrabold text-teal-700 tabular-nums">{{ formatRupiah(metrics.total_commission) }}</p>
        <p class="text-[11px] text-stone-500 mt-0.5">
          PG 1,5%: {{ formatRupiah(metrics.total_pg_fee) }} · Net: {{ formatRupiah(metrics.net_reservation_margin) }}
        </p>
      </div>

      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Langganan Mitra Aktif</p>
        <p class="mt-1 text-xl font-extrabold text-stone-900 tabular-nums">
          {{ metrics.activeSubscribers }} Mitra
        </p>
        <p class="text-[11px] text-stone-500 mt-0.5">
          {{ metrics.trialPartners }} uji coba · Pendapatan: {{ formatRupiah(metrics.net_subscription_revenue) }}
        </p>
      </div>

      <div class="card-surface p-4">
        <div class="flex items-center justify-between text-xs font-semibold text-stone-500">
          <span>Target Titik Impas (BEP)</span>
          <span class="font-bold text-teal-700">{{ metrics.bepProgressPct }}%</span>
        </div>
        <p class="mt-1 text-xl font-extrabold text-stone-900 tabular-nums">{{ formatRupiah(metrics.totalNetRevenue) }}</p>
        <div class="mt-2 h-2 w-full rounded-full bg-stone-100 overflow-hidden">
          <div class="h-full bg-teal-600 rounded-full transition-all" :style="{ width: `${metrics.bepProgressPct}%` }"></div>
        </div>
        <p class="text-[11px] text-stone-400 mt-1">Target biaya tetap: {{ formatRupiah(metrics.monthlyFixedCost) }}/bln</p>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex gap-2 overflow-x-auto pb-2 mb-6 border-b border-stone-200">
      <button
        v-for="t in tabs"
        :key="t.id"
        type="button"
        @click="activeTab = t.id"
        class="shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer"
        :class="activeTab === t.id ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100'"
      >
        {{ t.label }}
      </button>
    </div>

    <!-- TAB 1: VERIFIKASI MITRA (F-10) -->
    <div v-if="activeTab === 'mitra'" class="space-y-4">
      <div v-for="p in partners" :key="p.id" class="card-surface p-5 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <StatusBadge :status="p.verification_status" />
              <span class="rounded-lg bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-700">
                {{ categoryLabel(p.category) }}
              </span>
              <StatusBadge v-if="p.subscription_status" :status="p.subscription_status" />
            </div>
            <h3 class="mt-1.5 text-base font-bold text-stone-900">{{ p.business_name }}</h3>
            <p class="text-xs text-stone-600">
              Pemilik akun: {{ p.owner_name }} ({{ p.owner_email }}) · WA: {{ p.whatsapp }}
            </p>
            <p class="text-xs text-stone-500">{{ p.address }} ({{ p.area }})</p>
          </div>
          <div class="text-xs text-right space-y-1">
            <p class="font-semibold text-stone-700">No. Izin: {{ p.license_number || 'Belum diisi' }}</p>
            <a
              v-if="p.license_doc_url"
              :href="p.license_doc_url"
              target="_blank"
              class="inline-block font-bold text-teal-700 underline"
            >
              Unduh / Periksa Dokumen ({{ p.license_doc_name }})
            </a>
            <p v-else class="text-amber-700">Belum unggah berkas dokumen</p>
          </div>
        </div>

        <p v-if="p.verification_notes" class="text-xs text-stone-500 bg-stone-50 rounded-lg px-3 py-2">
          Catatan verifikasi: {{ p.verification_notes }}
        </p>

        <div class="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <button
            v-if="p.verification_status !== 'verified'"
            type="button"
            @click="verifyPartner(p, 'verified')"
            class="btn-primary !py-1.5 !px-3.5 text-xs"
          >
            Setujui &amp; Verifikasi Mitra
          </button>
          <button
            v-if="p.verification_status !== 'rejected'"
            type="button"
            @click="verifyPartner(p, 'rejected')"
            class="btn-secondary !py-1.5 !px-3.5 text-xs !text-rose-600"
          >
            Tolak Verifikasi
          </button>
          <span class="ml-auto text-xs text-stone-400">
            {{ p.service_count }} layanan · {{ p.booking_count }} reservasi
          </span>
        </div>
      </div>
    </div>

    <!-- TAB 2: TRANSAKSI & KOMISI (F-12, F-15) -->
    <div v-if="activeTab === 'transaksi'" class="card-surface overflow-x-auto">
      <table class="min-w-full divide-y divide-stone-200 text-xs">
        <thead class="bg-stone-50 text-left font-bold text-stone-600">
          <tr>
            <th class="px-4 py-3">Order ID</th>
            <th class="px-4 py-3">Jenis</th>
            <th class="px-4 py-3">Mitra</th>
            <th class="px-4 py-3 text-right">Nilai Bruto</th>
            <th class="px-4 py-3 text-right">Komisi 10%</th>
            <th class="px-4 py-3 text-right">Biaya PG 1,5%</th>
            <th class="px-4 py-3 text-right">Margin Bersih</th>
            <th class="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-stone-100">
          <tr v-for="tx in transactions" :key="tx.id" class="hover:bg-stone-50/70">
            <td class="px-4 py-3 font-mono font-semibold text-stone-800">{{ tx.midtrans_order_id }}</td>
            <td class="px-4 py-3 uppercase font-semibold text-stone-600">{{ tx.tx_type }}</td>
            <td class="px-4 py-3 font-medium text-stone-800">{{ tx.business_name }}</td>
            <td class="px-4 py-3 text-right tabular-nums font-bold">{{ formatRupiah(tx.gross_amount) }}</td>
            <td class="px-4 py-3 text-right tabular-nums text-teal-700 font-semibold">{{ formatRupiah(tx.platform_commission) }}</td>
            <td class="px-4 py-3 text-right tabular-nums text-stone-500">{{ formatRupiah(tx.pg_fee) }}</td>
            <td class="px-4 py-3 text-right tabular-nums text-emerald-700 font-bold">{{ formatRupiah(tx.net_platform_margin) }}</td>
            <td class="px-4 py-3">
              <StatusBadge :status="tx.status" />
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- TAB 3: CRON PENGINGAT & UJI FALLBACK NOTIFIKASI (F-09, F-14) -->
    <div v-if="activeTab === 'notifikasi'" class="space-y-6">
      <div class="grid gap-6 lg:grid-cols-2">
        <!-- Fallback Simulation Control -->
        <div class="card-surface p-5 space-y-4">
          <div>
            <h2 class="text-base font-bold text-stone-900">Uji Rantai Fallback Notifikasi (F-14)</h2>
            <p class="text-xs text-stone-500 mt-0.5">
              Sesuai Kriteria Penerimaan #4: Jika WhatsApp gagal → sistem mengirim Email → jika keduanya gagal → pengguna tetap memiliki tautan konfirmasi langsung.
            </p>
          </div>
          <label class="flex items-center justify-between rounded-xl border border-stone-200 p-3 cursor-pointer">
            <div>
              <p class="text-sm font-semibold text-stone-800">Simulasikan Gangguan WhatsApp Gateway</p>
              <p class="text-xs text-stone-500">Memicu fallback otomatis ke Email</p>
            </div>
            <input
              type="checkbox"
              v-model="simConfig.simulateWaFailure"
              @change="saveSimConfig"
              class="h-4 w-4 accent-rose-600"
            />
          </label>
          <label class="flex items-center justify-between rounded-xl border border-stone-200 p-3 cursor-pointer">
            <div>
              <p class="text-sm font-semibold text-stone-800">Simulasikan Gangguan Email Cadangan</p>
              <p class="text-xs text-stone-500">Memicu status Tautan Konfirmasi Cadangan (F-14)</p>
            </div>
            <input
              type="checkbox"
              v-model="simConfig.simulateEmailFailure"
              @change="saveSimConfig"
              class="h-4 w-4 accent-rose-600"
            />
          </label>
        </div>

        <!-- Cron Runner -->
        <div class="card-surface p-5 space-y-4">
          <div>
            <h2 class="text-base font-bold text-stone-900">Penjadwalan Cron Pengingat Idempotent (F-09)</h2>
            <p class="text-xs text-stone-500 mt-0.5">
              Klik tombol di bawah berkali-kali untuk memverifikasi bahwa pengingat H-3 / H-1 tidak pernah terkirim ganda.
            </p>
          </div>
          <div v-if="scheduler" class="rounded-xl bg-stone-50 border border-stone-200 p-3.5 text-xs space-y-1">
            <p>Interval Cron: <strong>Setiap {{ scheduler.intervalSeconds }} detik</strong></p>
            <p>Terakhir dijalankan: <strong>{{ formatDateTimeId(scheduler.lastRunAt) }}</strong></p>
            <p>Hasil terakhir: <strong>{{ scheduler.created }} baru</strong> · <strong>{{ scheduler.skippedDuplicates }} duplikat dicegah</strong></p>
          </div>
          <button type="button" @click="runCronNow" class="btn-primary w-full">
            Jalankan Cron Pengingat Sekarang
          </button>
        </div>
      </div>

      <!-- Notification Logs -->
      <div class="card-surface p-5">
        <h3 class="text-sm font-bold text-stone-900 mb-3">Log Pengiriman Notifikasi Terbaru</h3>
        <div class="space-y-2">
          <div v-for="log in notificationLogs" :key="log.id" class="rounded-xl border border-stone-200 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-bold uppercase text-teal-700 mr-2">[{{ log.channel }}]</span>
              <span class="font-semibold text-stone-900">{{ log.subject }}</span>
              <p class="text-stone-500 mt-0.5">
                Penerima: {{ log.user_name || '-' }} ({{ log.recipient }})
                <span v-if="log.error_detail" class="text-rose-600"> · {{ log.error_detail }}</span>
              </p>
            </div>
            <div class="flex items-center gap-2">
              <RouterLink v-if="log.fallback_url" :to="log.fallback_url" class="text-teal-700 font-semibold underline">
                Buka Tautan
              </RouterLink>
              <StatusBadge :status="log.status" />
            </div>
          </div>
        </div>
      </div>

      <!-- UU PDP Deletion Audit Log -->
      <div v-if="deletionLogs.length > 0" class="card-surface p-5">
        <h3 class="text-sm font-bold text-stone-900 mb-2">Log Audit Penghapusan Data UU PDP (F-17)</h3>
        <div class="space-y-1.5 text-xs">
          <div v-for="d in deletionLogs" :key="d.id" class="flex justify-between rounded-lg bg-stone-50 px-3 py-2">
            <span>{{ d.user_email_masked }} · {{ d.reason || 'Permintaan pengguna' }}</span>
            <span class="text-stone-500">{{ formatDateTimeId(d.processed_at) }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { apiRequest, formatRupiah, formatDateTimeId, categoryLabel } from '../lib/api.js';
import StatusBadge from '../components/StatusBadge.vue';

const tabs = [
  { id: 'mitra', label: 'Verifikasi Mitra' },
  { id: 'transaksi', label: 'Transaksi & Komisi' },
  { id: 'notifikasi', label: 'Cron & Fallback Notifikasi' }
];

const activeTab = ref('mitra');
const flashMsg = ref('');
const partners = ref([]);
const transactions = ref([]);
const metrics = ref(null);
const notificationLogs = ref([]);
const deletionLogs = ref([]);
const scheduler = ref(null);
const simConfig = ref({ simulateWaFailure: false, simulateEmailFailure: false });

async function loadOverview() {
  const res = await apiRequest('/api/admin/overview');
  partners.value = res.partners;
  transactions.value = res.transactions;
  metrics.value = res.metrics;
  notificationLogs.value = res.notificationLogs;
  deletionLogs.value = res.deletionLogs;
  scheduler.value = res.scheduler;
  simConfig.value = res.notificationSimConfig;
}

async function verifyPartner(partner, status) {
  const defaultNote =
    status === 'verified'
      ? 'Dokumen izin praktik lengkap dan valid.'
      : 'Dokumen izin kurang jelas, mohon unggah ulang.';
  const notes = prompt(`Catatan verifikasi untuk ${partner.business_name}:`, defaultNote);
  if (notes === null) return;
  try {
    const res = await apiRequest(`/api/admin/partners/${partner.id}/verify`, {
      method: 'POST',
      body: { status, notes }
    });
    flashMsg.value = res.message;
    await loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

async function saveSimConfig() {
  const res = await apiRequest('/api/admin/notification-simulation', {
    method: 'PUT',
    body: simConfig.value
  });
  flashMsg.value = res.message;
}

async function runCronNow() {
  const res = await apiRequest('/api/admin/reminders/run', { method: 'POST' });
  flashMsg.value = res.message;
  await loadOverview();
}

onMounted(loadOverview);
</script>
