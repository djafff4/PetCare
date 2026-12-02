<template>
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <div v-if="loading" class="card-surface p-10 h-64 animate-pulse bg-stone-100"></div>

    <template v-else-if="partner">
      <!-- Header -->
      <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-5">
        <div>
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-xs font-bold uppercase tracking-wider text-teal-700">
              Dasbor Mitra · {{ categoryLabel(partner.category) }}
            </span>
            <StatusBadge :status="partner.verification_status" />
            <StatusBadge v-if="subscription" :status="subscription.status" />
          </div>
          <h1 class="mt-1 text-2xl font-extrabold text-stone-900">{{ partner.business_name }}</h1>
          <p class="text-sm text-stone-500">{{ partner.area }} · {{ partner.operating_hours }}</p>
        </div>
        <div class="text-left sm:text-right">
          <p class="text-xs text-stone-500">Kode Rujukan Mitra (Bonus +1 Bln Gratis)</p>
          <button
            type="button"
            @click="copyRefCode"
            class="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 font-mono text-sm font-bold text-teal-800 hover:bg-teal-100 cursor-pointer"
          >
            {{ partner.referral_code }} · Salin
          </button>
        </div>
      </div>

      <!-- Verification Warning Banner (F-10) -->
      <div
        v-if="partner.verification_status !== 'verified'"
        class="mb-6 rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        :class="partner.verification_status === 'rejected' ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-amber-300 bg-amber-50 text-amber-900'"
      >
        <div class="text-sm">
          <p class="font-bold">
            {{ partner.verification_status === 'rejected' ? 'Verifikasi Izin Ditolak Admin' : 'Layanan Belum Tampil di Hasil Pencarian' }}
          </p>
          <p class="text-xs mt-0.5">
            {{ partner.verification_notes || 'Unggah dokumen izin praktik (SIP / NIB) Anda di tab Verifikasi Izin agar Admin Platform dapat mengaktifkan profil layanan Anda.' }}
          </p>
        </div>
        <button type="button" @click="activeTab = 'verifikasi'" class="btn-secondary !py-1.5 text-xs shrink-0">
          Kelola Dokumen Izin
        </button>
      </div>

      <!-- Flash -->
      <div
        v-if="flashMsg"
        class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center justify-between"
      >
        <span>{{ flashMsg }}</span>
        <button type="button" @click="flashMsg = ''" class="text-xs font-bold underline cursor-pointer">Tutup</button>
      </div>

      <!-- Metrics -->
      <div class="grid gap-4 grid-cols-2 lg:grid-cols-4 mb-6">
        <div class="card-surface p-4">
          <p class="text-xs font-semibold text-stone-500">Reservasi Masuk</p>
          <p class="mt-1 text-2xl font-extrabold text-stone-900 tabular-nums">{{ bookings.length }}</p>
        </div>
        <div class="card-surface p-4">
          <p class="text-xs font-semibold text-stone-500">Pendapatan Kotor</p>
          <p class="mt-1 text-xl font-extrabold text-stone-900 tabular-nums">{{ formatRupiah(revenueStats.total_gross) }}</p>
        </div>
        <div class="card-surface p-4">
          <p class="text-xs font-semibold text-stone-500">Hak Bersih Mitra (90%)</p>
          <p class="mt-1 text-xl font-extrabold text-teal-700 tabular-nums">{{ formatRupiah(revenueStats.total_net) }}</p>
          <p class="text-[11px] text-stone-400">Komisi platform 10%: {{ formatRupiah(revenueStats.total_commission) }}</p>
        </div>
        <div class="card-surface p-4">
          <p class="text-xs font-semibold text-stone-500">Sisa Masa Aktif</p>
          <p class="mt-1 text-2xl font-extrabold text-amber-600 tabular-nums">{{ daysRemaining(subscription?.current_period_end) }} hari</p>
          <p class="text-[11px] text-stone-400">Hingga {{ formatDateId(subscription?.current_period_end) }}</p>
        </div>
      </div>

      <!-- Onboarding Helper Checklist -->
      <div v-if="services.length === 0 || !partner.license_doc_name" class="card-surface p-4 mb-6 bg-teal-50/40 border-teal-200">
        <p class="text-xs font-bold uppercase tracking-wider text-teal-800 mb-2">Panduan Pengisian Data Mitra Baru (Uji Coba 30 Hari)</p>
        <div class="grid gap-2 sm:grid-cols-3 text-xs">
          <div class="flex items-center gap-2">
            <span class="h-5 w-5 rounded-full flex items-center justify-center font-bold" :class="partner.license_doc_name ? 'bg-emerald-600 text-white' : 'bg-stone-200 text-stone-600'">1</span>
            <span>Unggah dokumen izin praktik</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="h-5 w-5 rounded-full flex items-center justify-center font-bold" :class="services.length > 0 ? 'bg-emerald-600 text-white' : 'bg-stone-200 text-stone-600'">2</span>
            <span>Tambahkan minimal 1 paket layanan</span>
          </div>
          <div class="flex items-center gap-2">
            <span class="h-5 w-5 rounded-full flex items-center justify-center font-bold" :class="slots.length > 0 ? 'bg-emerald-600 text-white' : 'bg-stone-200 text-stone-600'">3</span>
            <span>Atur slot jadwal / kapasitas kandang</span>
          </div>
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
          :class="activeTab === t.id ? 'bg-teal-600 text-white' : 'text-stone-600 hover:bg-stone-100'"
        >
          {{ t.label }}
        </button>
      </div>

      <!-- TAB 1: RESERVASI MASUK -->
      <div v-if="activeTab === 'reservasi'" class="space-y-4">
        <div v-if="bookings.length === 0" class="card-surface p-8 text-center text-sm text-stone-500">
          Belum ada reservasi masuk untuk mitra Anda.
        </div>

        <div v-for="b in bookings" :key="b.id" class="card-surface p-5 space-y-3">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-mono text-xs font-bold text-stone-500">{{ b.booking_code }}</span>
                <StatusBadge :status="b.status" />
                <StatusBadge v-if="b.payment_status" :status="b.payment_status" />
              </div>
              <h3 class="mt-1.5 text-base font-bold text-stone-900">{{ b.service_name_snapshot }}</h3>
              <p class="text-xs text-stone-600">
                Pelanggan: <strong>{{ b.owner_name }}</strong> · Hewan: <strong>{{ b.pet_name }}</strong> ({{ b.pet_species }} {{ b.pet_breed }})
              </p>
              <p class="text-xs text-stone-500">
                Jadwal: <strong>{{ formatDateId(b.slot_date) }}, {{ b.slot_time }} WIB</strong>
              </p>
              <p v-if="b.notes" class="mt-1 text-xs text-amber-800 bg-amber-50 rounded-lg px-2.5 py-1 inline-block">
                Catatan pemilik: {{ b.notes }}
              </p>
            </div>
            <div class="text-right text-xs">
              <p class="text-base font-extrabold text-stone-900 tabular-nums">{{ formatRupiah(b.price_snapshot) }}</p>
              <p class="text-teal-700 font-semibold">Hak Mitra: {{ formatRupiah(b.partner_net_amount || Math.round(b.price_snapshot * 0.9)) }}</p>
            </div>
          </div>

          <div v-if="completingId === b.id" class="rounded-xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
            <p class="text-xs font-bold text-teal-900">Catat Hasil Perawatan (otomatis memperbarui riwayat hewan pemilik)</p>
            <textarea v-model="completeForm.careSummary" rows="2" placeholder="Ringkasan pemeriksaan / grooming / catatan titip..." class="input-field"></textarea>
            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <label class="block text-xs font-semibold text-stone-600 mb-1">Jadwal Perawatan Berikutnya (Opsional · Auto Pengingat)</label>
                <input v-model="completeForm.nextDueDate" type="date" class="input-field" />
              </div>
              <div class="flex items-end gap-2">
                <button type="button" @click="submitComplete(b)" class="btn-primary flex-1 text-xs">Konfirmasi Selesai</button>
                <button type="button" @click="completingId = null" class="btn-secondary text-xs">Batal</button>
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
            <button
              v-if="b.status === 'dikonfirmasi' && completingId !== b.id"
              type="button"
              @click="completingId = b.id; completeForm = { careSummary: '', nextDueDate: '' }"
              class="btn-primary !py-1.5 !px-3 text-xs"
            >
              Tandai Selesai &amp; Isi Catatan
            </button>
            <a
              v-if="b.owner_whatsapp"
              :href="`https://wa.me/${b.owner_whatsapp}`"
              target="_blank"
              rel="noopener"
              class="btn-secondary !py-1.5 !px-3 text-xs"
            >
              Hubungi Pemilik (WA)
            </a>
            <button
              v-if="['diajukan', 'dikonfirmasi'].includes(b.status)"
              type="button"
              @click="cancelPartnerBooking(b)"
              class="btn-secondary !py-1.5 !px-3 text-xs !text-rose-600 ml-auto"
            >
              Batalkan
            </button>
          </div>
        </div>
      </div>

      <!-- TAB 2: LAYANAN & SLOT JADWAL (F-11) -->
      <div v-if="activeTab === 'layanan'" class="space-y-6">
        <!-- Services -->
        <div class="grid gap-6 lg:grid-cols-12 items-start">
          <div class="lg:col-span-7 space-y-3">
            <h2 class="text-base font-bold text-stone-900">Daftar Paket Layanan</h2>
            <div v-for="s in services" :key="s.id" class="card-surface p-4 flex items-center justify-between gap-3">
              <div>
                <p class="text-sm font-bold text-stone-900">
                  {{ s.name }}
                  <span v-if="!s.is_active" class="ml-1 rounded bg-stone-200 px-1.5 py-0.5 text-[10px] text-stone-600">Nonaktif</span>
                </p>
                <p class="text-xs text-stone-500">{{ s.description }}</p>
                <p class="text-xs font-bold text-teal-700 mt-1 tabular-nums">
                  {{ formatRupiah(s.price) }} · {{ s.duration_minutes }} menit
                </p>
              </div>
              <button type="button" @click="deleteService(s.id)" class="btn-secondary !py-1.5 !px-2.5 text-xs !text-rose-600">
                Hapus
              </button>
            </div>
          </div>

          <form @submit.prevent="addService" class="lg:col-span-5 card-surface p-5 space-y-3">
            <h3 class="text-sm font-bold text-stone-900">Tambah Paket Layanan Baru</h3>
            <input v-model="serviceForm.name" required placeholder="Nama layanan / paket" class="input-field" />
            <textarea v-model="serviceForm.description" rows="2" placeholder="Deskripsi singkat layanan" class="input-field"></textarea>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-stone-600 mb-1">Harga (Rp)</label>
                <input v-model.number="serviceForm.price" type="number" min="1000" step="1000" required class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-stone-600 mb-1">Durasi (menit)</label>
                <input v-model.number="serviceForm.durationMinutes" type="number" min="15" required class="input-field" />
              </div>
            </div>
            <button type="submit" class="btn-primary w-full">Tambah Layanan</button>
          </form>
        </div>

        <!-- Schedule Slots / Kennel Capacity -->
        <div class="grid gap-6 lg:grid-cols-12 items-start border-t border-stone-200 pt-6">
          <div class="lg:col-span-7 space-y-3">
            <h2 class="text-base font-bold text-stone-900">
              {{ partner.category === 'penitipan' ? 'Jadwal & Kapasitas Kandang' : 'Slot Jadwal Praktik / Grooming' }}
            </h2>
            <div class="grid gap-2.5 sm:grid-cols-2">
              <div v-for="sl in slots.slice(0, 14)" :key="sl.id" class="card-surface p-3.5 flex items-center justify-between">
                <div>
                  <p class="text-xs font-bold text-stone-900">{{ formatDateId(sl.slot_date) }}</p>
                  <p class="text-xs text-stone-600 tabular-nums">{{ sl.start_time }} - {{ sl.end_time }} WIB</p>
                  <p class="text-[11px] font-semibold" :class="sl.booked_count >= sl.capacity ? 'text-rose-600' : 'text-teal-700'">
                    Terisi {{ sl.booked_count }} / {{ sl.capacity }}
                  </p>
                </div>
                <button
                  v-if="sl.booked_count === 0"
                  type="button"
                  @click="deleteSlot(sl.id)"
                  class="text-xs text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            </div>
          </div>

          <form @submit.prevent="addSlot" class="lg:col-span-5 card-surface p-5 space-y-3">
            <h3 class="text-sm font-bold text-stone-900">Tambah Slot Jadwal Baru</h3>
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Tanggal</label>
              <input v-model="slotForm.slotDate" type="date" required class="input-field" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-semibold text-stone-600 mb-1">Jam Mulai</label>
                <input v-model="slotForm.startTime" type="time" required class="input-field" />
              </div>
              <div>
                <label class="block text-xs font-semibold text-stone-600 mb-1">Jam Selesai</label>
                <input v-model="slotForm.endTime" type="time" required class="input-field" />
              </div>
            </div>
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">
                {{ partner.category === 'penitipan' ? 'Kapasitas Kandang Tersedia' : 'Kapasitas Pasien/Hewan per Slot' }}
              </label>
              <input v-model.number="slotForm.capacity" type="number" min="1" required class="input-field" />
            </div>
            <button type="submit" class="btn-primary w-full">Simpan Slot Jadwal</button>
          </form>
        </div>

        <!-- Edit Business Profile -->
        <form @submit.prevent="savePartnerProfile" class="card-surface p-5 space-y-3">
          <h3 class="text-sm font-bold text-stone-900">Profil Usaha &amp; Jam Operasional</h3>
          <div class="grid gap-3 sm:grid-cols-3">
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Nama Usaha</label>
              <input v-model="profileForm.businessName" class="input-field" />
            </div>
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Jam Operasional</label>
              <input v-model="profileForm.operatingHours" class="input-field" />
            </div>
            <div v-if="partner.category === 'penitipan'">
              <label class="block text-xs font-semibold text-stone-600 mb-1">Total Kapasitas Kandang</label>
              <input v-model.number="profileForm.kennelCapacity" type="number" min="1" class="input-field" />
            </div>
            <div v-else>
              <label class="block text-xs font-semibold text-stone-600 mb-1">WhatsApp Usaha</label>
              <input v-model="profileForm.whatsapp" class="input-field" />
            </div>
          </div>
          <textarea v-model="profileForm.description" rows="2" class="input-field" placeholder="Deskripsi layanan usaha Anda"></textarea>
          <button type="submit" class="btn-secondary">Simpan Profil Usaha</button>
        </form>
      </div>

      <!-- TAB 3: VERIFIKASI IZIN (F-10) -->
      <div v-if="activeTab === 'verifikasi'" class="max-w-2xl">
        <form @submit.prevent="uploadLicense" class="card-surface p-6 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-bold text-stone-900">Dokumen Izin Praktik / Usaha (F-10)</h2>
            <StatusBadge :status="partner.verification_status" />
          </div>
          <p class="text-xs text-stone-600">
            Unggah SIP Dokter Hewan, NIB, atau Surat Izin Usaha. Layanan Anda akan tampil di hasil pencarian segera
            setelah dokumen disetujui oleh Admin Platform.
          </p>

          <div v-if="partner.license_doc_name" class="rounded-xl bg-stone-50 border border-stone-200 p-3.5 text-xs flex items-center justify-between">
            <div>
              <p class="font-bold text-stone-800">Berkas terunggah: {{ partner.license_doc_name }}</p>
              <p class="text-stone-500">Nomor izin: {{ partner.license_number || '-' }}</p>
            </div>
            <a v-if="partner.license_doc_url" :href="partner.license_doc_url" target="_blank" class="font-bold text-teal-700 underline">
              Lihat Berkas
            </a>
          </div>

          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Nomor SIP / NIB *</label>
            <input v-model="licenseNumber" required placeholder="Contoh: SIP-DRH/3376/2026/001" class="input-field" />
          </div>

          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Unggah Berkas Dokumen (PDF/JPG/PNG/TXT, maks 5MB)</label>
            <input type="file" @change="onFileChange" class="input-field" />
          </div>

          <button type="submit" class="btn-primary">Unggah &amp; Ajukan Verifikasi</button>
        </form>
      </div>

      <!-- TAB 4: LANGGANAN & RUJUKAN (F-13, F-16) -->
      <div v-if="activeTab === 'langganan'" class="grid gap-6 lg:grid-cols-2 items-start">
        <div class="card-surface p-6 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-base font-bold text-stone-900">Langganan Mitra (F-13)</h2>
            <StatusBadge v-if="subscription" :status="subscription.status" />
          </div>

          <div class="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-1.5 text-sm">
            <div class="flex justify-between">
              <span class="text-stone-500">Tarif Langganan</span>
              <span class="font-extrabold text-stone-900">Rp 100.000 / bulan</span>
            </div>
            <div class="flex justify-between">
              <span class="text-stone-500">Komisi Reservasi</span>
              <span class="font-bold text-stone-800">10% per reservasi berhasil</span>
            </div>
            <div class="flex justify-between">
              <span class="text-stone-500">Akhir Masa Aktif / Uji Coba</span>
              <span class="font-bold text-teal-700">{{ formatDateId(subscription?.current_period_end) }}</span>
            </div>
            <div class="flex justify-between">
              <span class="text-stone-500">Bonus Bulan Rujukan</span>
              <span class="font-bold text-emerald-700">+{{ subscription?.bonus_months || 0 }} bulan gratis</span>
            </div>
          </div>

          <div class="flex flex-wrap gap-2">
            <button type="button" @click="subPayModalOpen = true" class="btn-primary flex-1">
              Bayar / Perpanjang Rp 100.000 (30 Hari)
            </button>
            <button
              v-if="subscription?.status !== 'cancelled'"
              type="button"
              @click="cancelSubscription"
              class="btn-secondary !text-rose-600"
            >
              Berhenti
            </button>
          </div>
        </div>

        <!-- Program Rujukan (F-16) -->
        <div class="card-surface p-6 space-y-4">
          <h2 class="text-base font-bold text-stone-900">Program Rujukan Mitra (F-16)</h2>
          <p class="text-xs text-stone-600 leading-relaxed">
            Bagikan kode rujukan Anda ke klinik, jasa grooming, atau penitipan hewan lain di Tegal. Begitu mitra baru
            terverifikasi oleh Admin, Anda otomatis mendapatkan <strong>+1 bulan langganan gratis</strong>!
          </p>
          <div class="rounded-xl bg-teal-50 border border-teal-200 p-4 flex items-center justify-between">
            <div>
              <p class="text-[11px] font-semibold text-teal-700 uppercase">Kode Rujukan Anda</p>
              <p class="font-mono text-lg font-extrabold text-teal-900">{{ partner.referral_code }}</p>
            </div>
            <button type="button" @click="copyRefCode" class="btn-primary !py-2 text-xs">Salin Kode</button>
          </div>

          <div>
            <p class="text-xs font-bold text-stone-700 mb-2">Mitra yang Anda Ajak ({{ referrals.length }})</p>
            <div v-if="referrals.length === 0" class="text-xs text-stone-500">Belum ada mitra yang mendaftar dengan kode Anda.</div>
            <div v-else class="space-y-2">
              <div v-for="r in referrals" :key="r.id" class="rounded-xl border border-stone-200 p-3 flex items-center justify-between text-xs">
                <div>
                  <p class="font-bold text-stone-800">{{ r.referred_business_name }}</p>
                  <p class="text-stone-500">Status mitra: {{ r.verification_status }}</p>
                </div>
                <StatusBadge :status="r.status" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </template>

    <PaymentModal
      :open="subPayModalOpen"
      title="Pembayaran Langganan Mitra"
      subtitle="Paket Mitra Standar · Perpanjangan 30 Hari"
      order-id="MID-SUB-LANGGANAN"
      :amount="100000"
      :processing="subPaying"
      :allow-fail-test="false"
      @close="subPayModalOpen = false"
      @confirm="paySubscription"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { apiRequest, formatRupiah, formatDateId, categoryLabel, daysRemaining } from '../lib/api.js';
import StatusBadge from '../components/StatusBadge.vue';
import PaymentModal from '../components/PaymentModal.vue';

const tabs = [
  { id: 'reservasi', label: 'Reservasi Masuk' },
  { id: 'layanan', label: 'Layanan & Slot Jadwal' },
  { id: 'verifikasi', label: 'Verifikasi Izin' },
  { id: 'langganan', label: 'Langganan & Rujukan' }
];

const activeTab = ref('reservasi');
const loading = ref(true);
const flashMsg = ref('');

const partner = ref(null);
const services = ref([]);
const slots = ref([]);
const bookings = ref([]);
const subscription = ref(null);
const referrals = ref([]);
const revenueStats = ref({ total_gross: 0, total_commission: 0, total_net: 0 });

const completingId = ref(null);
const completeForm = ref({ careSummary: '', nextDueDate: '' });

const serviceForm = ref({ name: '', description: '', price: 100000, durationMinutes: 60 });
const slotForm = ref({
  slotDate: new Date().toISOString().slice(0, 10),
  startTime: '10:00',
  endTime: '11:30',
  capacity: 2
});
const profileForm = ref({ businessName: '', operatingHours: '', kennelCapacity: 0, whatsapp: '', description: '' });

const licenseNumber = ref('');
const selectedFile = ref(null);
const subPayModalOpen = ref(false);
const subPaying = ref(false);

async function loadOverview() {
  loading.value = true;
  try {
    const res = await apiRequest('/api/partner/overview');
    partner.value = res.partner;
    services.value = res.services;
    slots.value = res.slots;
    bookings.value = res.bookings;
    subscription.value = res.subscription;
    referrals.value = res.referrals;
    revenueStats.value = res.revenueStats;
    licenseNumber.value = res.partner.license_number || '';
    profileForm.value = {
      businessName: res.partner.business_name,
      operatingHours: res.partner.operating_hours,
      kennelCapacity: res.partner.kennel_capacity || 1,
      whatsapp: res.partner.whatsapp || '',
      description: res.partner.description || ''
    };
  } finally {
    loading.value = false;
  }
}

function copyRefCode() {
  navigator.clipboard?.writeText(partner.value?.referral_code || '');
  flashMsg.value = `Kode rujukan ${partner.value?.referral_code} disalin!`;
}

async function submitComplete(b) {
  try {
    const res = await apiRequest(`/api/partner/bookings/${b.id}/complete`, {
      method: 'POST',
      body: completeForm.value
    });
    completingId.value = null;
    flashMsg.value = res.message;
    await loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

async function cancelPartnerBooking(b) {
  const reason = prompt(`Alasan membatalkan reservasi ${b.booking_code}:`, 'Jadwal mitra berubah');
  if (reason === null) return;
  const res = await apiRequest(`/api/bookings/${b.id}/cancel`, { method: 'POST', body: { reason } });
  flashMsg.value = res.message;
  await loadOverview();
}

async function addService() {
  try {
    const res = await apiRequest('/api/partner/services', { method: 'POST', body: serviceForm.value });
    flashMsg.value = res.message;
    serviceForm.value = { name: '', description: '', price: 100000, durationMinutes: 60 };
    await loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

async function deleteService(id) {
  if (!confirm('Hapus layanan ini?')) return;
  const res = await apiRequest(`/api/partner/services/${id}`, { method: 'DELETE' });
  flashMsg.value = res.message;
  await loadOverview();
}

async function addSlot() {
  try {
    const res = await apiRequest('/api/partner/slots', { method: 'POST', body: slotForm.value });
    flashMsg.value = res.message;
    await loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

async function deleteSlot(id) {
  const res = await apiRequest(`/api/partner/slots/${id}`, { method: 'DELETE' });
  flashMsg.value = res.message;
  await loadOverview();
}

async function savePartnerProfile() {
  const res = await apiRequest('/api/partner/profile', { method: 'PUT', body: profileForm.value });
  flashMsg.value = res.message;
  await loadOverview();
}

function onFileChange(e) {
  selectedFile.value = e.target.files?.[0] || null;
}

async function uploadLicense() {
  try {
    const fd = new FormData();
    fd.append('licenseNumber', licenseNumber.value);
    if (selectedFile.value) fd.append('document', selectedFile.value);
    const res = await apiRequest('/api/partner/license', { method: 'POST', body: fd });
    flashMsg.value = res.message;
    selectedFile.value = null;
    await loadOverview();
  } catch (err) {
    alert(err.message);
  }
}

async function paySubscription({ paymentMethod }) {
  subPaying.value = true;
  try {
    const res = await apiRequest('/api/partner/subscription/pay', {
      method: 'POST',
      body: { paymentMethod }
    });
    subPayModalOpen.value = false;
    flashMsg.value = res.message;
    await loadOverview();
  } catch (err) {
    alert(err.message);
  } finally {
    subPaying.value = false;
  }
}

async function cancelSubscription() {
  if (!confirm('Yakin menghentikan langganan? Profil usaha Anda tidak akan tampil di pencarian.')) return;
  const res = await apiRequest('/api/partner/subscription/cancel', { method: 'POST' });
  flashMsg.value = res.message;
  await loadOverview();
}

onMounted(loadOverview);
</script>
