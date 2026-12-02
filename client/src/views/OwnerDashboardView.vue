<template>
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <!-- Header -->
    <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-6">
      <div>
        <p class="text-xs font-bold uppercase tracking-wider text-teal-700">Dasbor Pemilik Hewan</p>
        <h1 class="text-2xl font-extrabold text-stone-900">Halo, {{ authState.user?.name }}</h1>
        <p class="text-sm text-stone-500">Kelola profil hewan, catatan vaksin, reservasi, dan pengingat otomatis Anda.</p>
      </div>
      <RouterLink to="/cari" class="btn-primary">
        <Search class="h-4 w-4" /> Cari &amp; Pesan Layanan
      </RouterLink>
    </div>

    <!-- Quick Stats -->
    <div class="grid gap-4 grid-cols-2 lg:grid-cols-4 mb-6">
      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Hewan Terdaftar</p>
        <p class="mt-1 text-2xl font-extrabold text-stone-900 tabular-nums">{{ pets.length }}</p>
      </div>
      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Reservasi Aktif</p>
        <p class="mt-1 text-2xl font-extrabold text-teal-700 tabular-nums">{{ activeBookingsCount }}</p>
      </div>
      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Catatan Kesehatan</p>
        <p class="mt-1 text-2xl font-extrabold text-stone-900 tabular-nums">{{ healthRecords.length }}</p>
      </div>
      <div class="card-surface p-4">
        <p class="text-xs font-semibold text-stone-500">Pengingat Terkirim</p>
        <p class="mt-1 text-2xl font-extrabold text-amber-600 tabular-nums">{{ reminders.length }}</p>
      </div>
    </div>

    <!-- Banner Notification -->
    <div
      v-if="flashMsg"
      class="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 flex items-center justify-between"
    >
      <span>{{ flashMsg }}</span>
      <button type="button" @click="flashMsg = ''" class="text-xs font-bold underline cursor-pointer">Tutup</button>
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

    <!-- TAB 1: HEWAN SAYA (F-03) -->
    <div v-if="activeTab === 'hewan'" class="grid gap-6 lg:grid-cols-12 items-start">
      <div class="lg:col-span-7 space-y-4">
        <div v-if="pets.length === 0" class="card-surface p-8 text-center text-sm text-stone-500">
          Belum ada profil hewan. Tambahkan hewan peliharaan pertama Anda di formulir sebelah kanan.
        </div>
        <div v-for="pet in pets" :key="pet.id" class="card-surface p-5">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <div class="h-12 w-12 rounded-2xl bg-teal-100 text-teal-800 flex items-center justify-center text-lg font-extrabold">
                {{ pet.name.charAt(0).toUpperCase() }}
              </div>
              <div>
                <h3 class="text-base font-bold text-stone-900">{{ pet.name }}</h3>
                <p class="text-xs text-stone-500">
                  {{ pet.species }} {{ pet.breed ? `· ${pet.breed}` : '' }} · {{ pet.gender }}
                  <span v-if="pet.weight_kg"> · {{ pet.weight_kg }} kg</span>
                </p>
                <p class="text-xs text-stone-400 mt-0.5">
                  Lahir: {{ pet.birth_date ? formatDateId(pet.birth_date) : 'Belum diisi' }}
                </p>
              </div>
            </div>
            <div class="flex gap-1.5">
              <button type="button" @click="startEditPet(pet)" class="btn-secondary !py-1.5 !px-2.5 text-xs">Edit</button>
              <button type="button" @click="deletePet(pet)" class="btn-secondary !py-1.5 !px-2.5 text-xs !text-rose-600">
                Hapus
              </button>
            </div>
          </div>
          <p v-if="pet.notes" class="mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
            <strong>Catatan:</strong> {{ pet.notes }}
          </p>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 border-t border-stone-100 pt-3">
            <span>{{ pet.health_record_count || 0 }} catatan kesehatan</span>
            <span v-if="pet.next_upcoming_due" class="font-semibold text-amber-700">
              Jadwal berikutnya: {{ formatDateId(pet.next_upcoming_due) }}
            </span>
          </div>
        </div>
      </div>

      <!-- Add / Edit Pet Form -->
      <form @submit.prevent="savePet" class="lg:col-span-5 card-surface p-5 space-y-3.5">
        <h2 class="text-base font-bold text-stone-900">
          {{ editingPetId ? 'Edit Profil Hewan' : 'Tambah Hewan Peliharaan' }}
        </h2>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Nama Hewan *</label>
            <input v-model="petForm.name" required placeholder="Misal: Mochi" class="input-field" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Jenis *</label>
            <select v-model="petForm.species" class="input-field">
              <option>Kucing</option>
              <option>Anjing</option>
              <option>Kelinci</option>
              <option>Burung</option>
              <option>Lainnya</option>
            </select>
          </div>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Ras</label>
            <input v-model="petForm.breed" placeholder="Scottish Fold, Persia, dll" class="input-field" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Tanggal Lahir</label>
            <input v-model="petForm.birthDate" type="date" class="input-field" />
          </div>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Jenis Kelamin</label>
            <select v-model="petForm.gender" class="input-field">
              <option>Betina</option>
              <option>Jantan</option>
              <option>Tidak diketahui</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Berat (kg)</label>
            <input v-model="petForm.weightKg" type="number" step="0.1" min="0" placeholder="3.5" class="input-field" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Catatan Khusus / Alergi</label>
          <textarea v-model="petForm.notes" rows="2" placeholder="Riwayat alergi, karakter hewan..." class="input-field"></textarea>
        </div>
        <div class="flex gap-2">
          <button type="submit" class="btn-primary flex-1">{{ editingPetId ? 'Simpan Perubahan' : 'Simpan Profil Hewan' }}</button>
          <button v-if="editingPetId" type="button" @click="resetPetForm" class="btn-secondary">Batal</button>
        </div>
      </form>
    </div>

    <!-- TAB 2: VAKSIN & PEMERIKSAAN (F-04) -->
    <div v-if="activeTab === 'kesehatan'" class="grid gap-6 lg:grid-cols-12 items-start">
      <div class="lg:col-span-7 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="text-base font-bold text-stone-900">Catatan Vaksin &amp; Pemeriksaan</h2>
          <select v-model="filterPetId" class="input-field !w-auto text-xs py-1.5">
            <option value="">Semua Hewan</option>
            <option v-for="p in pets" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
          </select>
        </div>

        <div v-if="filteredHealthRecords.length === 0" class="card-surface p-8 text-center text-sm text-stone-500">
          Belum ada catatan vaksin atau pemeriksaan.
        </div>

        <div v-for="rec in filteredHealthRecords" :key="rec.id" class="card-surface p-4 flex items-start justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="rounded-lg bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-700 uppercase">
                {{ categoryLabel(rec.record_type) }}
              </span>
              <span class="text-xs font-bold text-stone-700">{{ rec.pet_name }} ({{ rec.pet_species }})</span>
            </div>
            <h3 class="mt-1.5 text-sm font-bold text-stone-900">{{ rec.title }}</h3>
            <p class="mt-0.5 text-xs text-stone-500">
              Tanggal: <strong>{{ formatDateId(rec.performed_date) }}</strong>
              <span v-if="rec.provider_name"> · {{ rec.provider_name }}</span>
            </p>
            <p v-if="rec.next_due_date" class="mt-1 inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
              <BellRing class="h-3.5 w-3.5" /> Jadwal berikutnya: {{ formatDateId(rec.next_due_date) }} (Pengingat otomatis H-3 &amp; H-1)
            </p>
            <p v-if="rec.notes" class="mt-1.5 text-xs text-stone-600">{{ rec.notes }}</p>
          </div>
          <button type="button" @click="deleteHealthRecord(rec.id)" class="text-xs font-semibold text-stone-400 hover:text-rose-600 cursor-pointer">
            Hapus
          </button>
        </div>
      </div>

      <form @submit.prevent="addHealthRecord" class="lg:col-span-5 card-surface p-5 space-y-3.5">
        <h2 class="text-base font-bold text-stone-900">Catat Vaksin / Pemeriksaan Baru</h2>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Pilih Hewan *</label>
          <select v-model="healthForm.petId" required class="input-field">
            <option v-for="p in pets" :key="p.id" :value="p.id">{{ p.name }} ({{ p.species }})</option>
          </select>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Kategori *</label>
            <select v-model="healthForm.recordType" class="input-field">
              <option value="vaksin">Vaksinasi</option>
              <option value="pemeriksaan">Pemeriksaan Rutin</option>
              <option value="grooming">Grooming Berkala</option>
            </select>
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Tanggal Pelaksanaan *</label>
            <input v-model="healthForm.performedDate" type="date" required class="input-field" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Nama Vaksin / Pemeriksaan *</label>
          <input v-model="healthForm.title" required placeholder="Misal: Vaksin F4, Obat Cacing, Cek Kulit" class="input-field" />
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Jadwal Berikutnya (Auto-Pengingat)</label>
            <input v-model="healthForm.nextDueDate" type="date" class="input-field" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Klinik / Penyedia</label>
            <input v-model="healthForm.providerName" placeholder="Nama klinik / dokter" class="input-field" />
          </div>
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Catatan Dokter / Perawatan</label>
          <textarea v-model="healthForm.notes" rows="2" placeholder="Hasil pemeriksaan, dosis, dll." class="input-field"></textarea>
        </div>
        <button type="submit" :disabled="pets.length === 0" class="btn-primary w-full">
          Simpan Catatan &amp; Jadwalkan Pengingat
        </button>
      </form>
    </div>

    <!-- TAB 3: RESERVASI SAYA (F-08, F-12, F-14) -->
    <div v-if="activeTab === 'reservasi'" class="space-y-4">
      <div v-if="bookings.length === 0" class="card-surface p-8 text-center">
        <p class="text-sm text-stone-500">Anda belum memiliki reservasi layanan.</p>
        <RouterLink to="/cari" class="btn-primary mt-3">Cari Layanan Sekarang</RouterLink>
      </div>

      <div v-for="b in bookings" :key="b.id" class="card-surface p-5 space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-xs font-bold text-stone-500">{{ b.booking_code }}</span>
              <StatusBadge :status="b.status" />
              <StatusBadge v-if="b.payment_status" :status="b.payment_status" />
              <StatusBadge v-if="b.refund_status && b.refund_status !== 'tidak_ada'" :status="b.refund_status" />
            </div>
            <h3 class="mt-1.5 text-base font-bold text-stone-900">{{ b.service_name_snapshot }}</h3>
            <p class="text-xs text-stone-600">
              <strong>{{ b.business_name }}</strong> ({{ b.partner_area }}) · Hewan: <strong>{{ b.pet_name }}</strong>
            </p>
            <p class="text-xs text-stone-500 mt-0.5">
              Jadwal: <strong>{{ formatDateId(b.slot_date) }}, {{ b.slot_time }} WIB</strong>
            </p>
          </div>
          <div class="text-right">
            <p class="text-lg font-extrabold text-teal-700 tabular-nums">{{ formatRupiah(b.price_snapshot) }}</p>
            <p class="text-[11px] text-stone-400">{{ b.midtrans_order_id }}</p>
          </div>
        </div>

        <p v-if="b.care_summary" class="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-900">
          <strong>Hasil Perawatan:</strong> {{ b.care_summary }}
        </p>

        <div class="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-3">
          <button
            v-if="b.status === 'diajukan'"
            type="button"
            @click="openPayModal(b)"
            class="btn-primary !py-1.5 !px-3 text-xs"
          >
            Bayar Sekarang (Midtrans)
          </button>
          <RouterLink :to="b.confirmation_url" class="btn-secondary !py-1.5 !px-3 text-xs">
            Tautan Konfirmasi (F-14)
          </RouterLink>
          <a
            v-if="b.direct_whatsapp_url"
            :href="b.direct_whatsapp_url"
            target="_blank"
            rel="noopener"
            class="btn-secondary !py-1.5 !px-3 text-xs"
          >
            WhatsApp Mitra
          </a>
          <button
            v-if="['diajukan', 'dikonfirmasi'].includes(b.status)"
            type="button"
            @click="cancelBooking(b)"
            class="btn-secondary !py-1.5 !px-3 text-xs !text-rose-600 ml-auto"
          >
            Batalkan Reservasi
          </button>
        </div>
      </div>
    </div>

    <!-- TAB 4: RIWAYAT PERAWATAN (F-05) -->
    <div v-if="activeTab === 'riwayat'" class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-base font-bold text-stone-900">Riwayat Perawatan Terpadu</h2>
          <p class="text-xs text-stone-500">Gabungan reservasi selesai dan catatan vaksin/pemeriksaan agar mudah dibagikan ke klinik lain.</p>
        </div>
        <div class="flex items-center gap-2">
          <select v-model="filterPetId" class="input-field !w-auto text-xs py-1.5">
            <option value="">Semua Hewan</option>
            <option v-for="p in pets" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
          </select>
          <button type="button" @click="copyHistorySummary" class="btn-secondary !py-1.5 text-xs">
            Salin Ringkasan Riwayat
          </button>
        </div>
      </div>

      <div v-if="filteredHistory.length === 0" class="card-surface p-8 text-center text-sm text-stone-500">
        Belum ada riwayat perawatan tercatat.
      </div>

      <div v-else class="space-y-3">
        <div v-for="(item, idx) in filteredHistory" :key="idx" class="card-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div class="flex items-center gap-2">
              <span class="rounded-lg bg-stone-100 px-2 py-0.5 text-[11px] font-bold text-stone-700">
                {{ formatDateId(item.date) }}
              </span>
              <span class="text-xs font-bold text-teal-700">{{ item.pet_name }}</span>
              <span class="text-[11px] text-stone-400">· {{ item.source === 'reservasi' ? 'Reservasi Selesai' : 'Catatan Kesehatan' }}</span>
            </div>
            <h3 class="mt-1 text-sm font-bold text-stone-900">{{ item.title }}</h3>
            <p class="text-xs text-stone-500">{{ item.provider_name || 'Catat Mandiri' }}</p>
            <p v-if="item.notes" class="mt-1 text-xs text-stone-600">{{ item.notes }}</p>
          </div>
          <span v-if="item.price" class="text-sm font-bold text-stone-800 tabular-nums shrink-0">{{ formatRupiah(item.price) }}</span>
        </div>
      </div>
    </div>

    <!-- TAB 5: PENGINGAT JADWAL (F-09) -->
    <div v-if="activeTab === 'pengingat'" class="space-y-5">
      <div class="card-surface p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 class="text-base font-bold text-stone-900">Pengingat Otomatis (H-3 &amp; H-1)</h2>
          <p class="text-xs text-stone-500">
            Cron job berjalan otomatis dan bersifat <strong>idempotent</strong> (pengingat tidak pernah terkirim ganda).
            Saluran utama: WhatsApp → Cadangan Email → Tautan Konfirmasi.
          </p>
        </div>
        <button type="button" @click="triggerManualCron" class="btn-secondary text-xs">
          Jalankan Cek Cron Sekarang
        </button>
      </div>

      <div v-if="reminders.length === 0" class="card-surface p-8 text-center text-sm text-stone-500">
        Belum ada pengingat yang jatuh tempo dalam 3 hari ke depan.
      </div>

      <div v-else class="space-y-3">
        <div v-for="rem in reminders" :key="rem.id" class="card-surface p-4 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">{{ rem.offset_label }}</span>
              <span class="text-sm font-bold text-stone-900">{{ rem.title }}</span>
            </div>
            <StatusBadge :status="rem.status" />
          </div>
          <p class="text-xs text-stone-600">{{ rem.message }}</p>
          <p class="text-[11px] text-stone-400">
            Target jadwal: {{ formatDateId(rem.target_date) }} · Key idempotensi: <code class="font-mono">{{ rem.reminder_key }}</code>
          </p>
        </div>
      </div>

      <!-- Notification Log -->
      <div v-if="notifLogs.length > 0" class="card-surface p-5">
        <h3 class="text-sm font-bold text-stone-900 mb-3">Riwayat Pengiriman Notifikasi (WA / Email / Cadangan)</h3>
        <div class="space-y-2">
          <div v-for="log in notifLogs" :key="log.id" class="rounded-xl border border-stone-200 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
            <div>
              <span class="font-bold uppercase text-teal-700 mr-2">[{{ log.channel }}]</span>
              <span class="font-semibold text-stone-800">{{ log.subject }}</span>
              <p class="text-stone-500 mt-0.5">Tujuan: {{ log.recipient }} <span v-if="log.error_detail" class="text-rose-600">· {{ log.error_detail }}</span></p>
            </div>
            <StatusBadge :status="log.status" />
          </div>
        </div>
      </div>
    </div>

    <!-- TAB 6: PRIVASI & HAPUS DATA (F-02, F-17) -->
    <div v-if="activeTab === 'privasi'" class="grid gap-6 lg:grid-cols-2 items-start">
      <form @submit.prevent="updateProfile" class="card-surface p-6 space-y-4">
        <h2 class="text-base font-bold text-stone-900">Profil &amp; Status Persetujuan UU PDP</h2>
        <div class="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900">
          Persetujuan Data Pribadi (UU No. 27 Tahun 2022) tercatat aktif pada
          <strong>{{ formatDateTimeId(authState.user?.privacyConsentAt) }}</strong>. Nomor WhatsApp Anda disimpan terenkripsi.
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Nama Lengkap</label>
          <input v-model="profileForm.name" required class="input-field" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Nomor WhatsApp</label>
          <input v-model="profileForm.whatsapp" required class="input-field" />
        </div>
        <button type="submit" class="btn-primary">Simpan Profil</button>
      </form>

      <!-- F-17: Hapus Data Atas Permintaan -->
      <form @submit.prevent="deleteAccount" class="card-surface border-rose-200 p-6 space-y-4">
        <div>
          <h2 class="text-base font-bold text-rose-700">Hapus Akun &amp; Data Pribadi (F-17 · UU PDP)</h2>
          <p class="mt-1 text-xs text-stone-600 leading-relaxed">
            Sesuai hak subjek data pada UU No. 27 Tahun 2022, Anda dapat menghapus akun beserta seluruh profil hewan,
            catatan kesehatan, dan informasi kontak Anda secara permanen.
          </p>
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Alasan Penghapusan (Opsional)</label>
          <input v-model="deleteForm.reason" placeholder="Misal: sudah tidak menggunakan layanan" class="input-field" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Konfirmasi Kata Sandi *</label>
          <input v-model="deleteForm.password" type="password" required placeholder="Masukkan kata sandi Anda" class="input-field" />
        </div>
        <button type="submit" class="btn-danger w-full">Hapus Akun &amp; Semua Data Saya</button>
      </form>
    </div>

    <PaymentModal
      :open="payModal.open"
      title="Selesaikan Pembayaran Reservasi"
      :subtitle="payModal.subtitle"
      :order-id="payModal.orderId"
      :amount="payModal.amount"
      :processing="payModal.processing"
      :error-msg="payModal.error"
      @close="payModal.open = false"
      @confirm="confirmPendingPayment"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { Search, BellRing } from 'lucide-vue-next';
import { apiRequest, formatRupiah, formatDateId, formatDateTimeId, categoryLabel } from '../lib/api.js';
import { authState, logoutAccount } from '../stores/auth.js';
import StatusBadge from '../components/StatusBadge.vue';
import PaymentModal from '../components/PaymentModal.vue';

const route = useRoute();
const router = useRouter();

const tabs = [
  { id: 'hewan', label: 'Hewan Saya' },
  { id: 'kesehatan', label: 'Vaksin & Pemeriksaan' },
  { id: 'reservasi', label: 'Reservasi Saya' },
  { id: 'riwayat', label: 'Riwayat Perawatan' },
  { id: 'pengingat', label: 'Pengingat Jadwal' },
  { id: 'privasi', label: 'Privasi & Akun' }
];

const activeTab = ref(typeof route.query.tab === 'string' ? route.query.tab : 'hewan');
const flashMsg = ref('');
const filterPetId = ref('');

const pets = ref([]);
const healthRecords = ref([]);
const bookings = ref([]);
const history = ref([]);
const reminders = ref([]);
const notifLogs = ref([]);

const editingPetId = ref(null);
const petForm = ref({ name: '', species: 'Kucing', breed: '', birthDate: '', gender: 'Betina', weightKg: '', notes: '' });

const healthForm = ref({
  petId: '',
  recordType: 'vaksin',
  title: '',
  performedDate: new Date().toISOString().slice(0, 10),
  nextDueDate: '',
  providerName: '',
  notes: ''
});

const profileForm = ref({
  name: authState.user?.name || '',
  whatsapp: authState.user?.whatsapp || ''
});

const deleteForm = ref({ password: '', reason: '' });

const payModal = ref({ open: false, bookingId: null, orderId: '', amount: 0, subtitle: '', processing: false, error: '' });

const activeBookingsCount = computed(() => bookings.value.filter((b) => ['diajukan', 'dikonfirmasi'].includes(b.status)).length);
const filteredHealthRecords = computed(() =>
  filterPetId.value ? healthRecords.value.filter((r) => String(r.pet_id) === filterPetId.value) : healthRecords.value
);
const filteredHistory = computed(() =>
  filterPetId.value ? history.value.filter((h) => String(h.pet_id) === filterPetId.value) : history.value
);

async function loadAll() {
  const [pRes, hrRes, bRes, histRes, remRes] = await Promise.all([
    apiRequest('/api/pets'),
    apiRequest('/api/pets/health-records'),
    apiRequest('/api/bookings/mine'),
    apiRequest('/api/pets/history'),
    apiRequest('/api/reminders')
  ]);
  pets.value = pRes.pets;
  healthRecords.value = hrRes.records;
  bookings.value = bRes.bookings;
  history.value = histRes.history;
  reminders.value = remRes.reminders;
  notifLogs.value = remRes.logs;
  if (pets.value.length > 0 && !healthForm.value.petId) {
    healthForm.value.petId = pets.value[0].id;
  }
}

function startEditPet(pet) {
  editingPetId.value = pet.id;
  petForm.value = {
    name: pet.name,
    species: pet.species,
    breed: pet.breed || '',
    birthDate: pet.birth_date || '',
    gender: pet.gender || 'Tidak diketahui',
    weightKg: pet.weight_kg ?? '',
    notes: pet.notes || ''
  };
}

function resetPetForm() {
  editingPetId.value = null;
  petForm.value = { name: '', species: 'Kucing', breed: '', birthDate: '', gender: 'Betina', weightKg: '', notes: '' };
}

async function savePet() {
  try {
    if (editingPetId.value) {
      const res = await apiRequest(`/api/pets/${editingPetId.value}`, { method: 'PUT', body: petForm.value });
      flashMsg.value = res.message;
    } else {
      const res = await apiRequest('/api/pets', { method: 'POST', body: petForm.value });
      flashMsg.value = res.message;
    }
    resetPetForm();
    await loadAll();
  } catch (err) {
    alert(err.message);
  }
}

async function deletePet(pet) {
  if (!confirm(`Hapus profil hewan ${pet.name}?`)) return;
  try {
    const res = await apiRequest(`/api/pets/${pet.id}`, { method: 'DELETE' });
    flashMsg.value = res.message;
    await loadAll();
  } catch (err) {
    alert(err.message);
  }
}

async function addHealthRecord() {
  try {
    const res = await apiRequest('/api/pets/health-records', { method: 'POST', body: healthForm.value });
    flashMsg.value = res.message;
    healthForm.value.title = '';
    healthForm.value.nextDueDate = '';
    healthForm.value.notes = '';
    await loadAll();
  } catch (err) {
    alert(err.message);
  }
}

async function deleteHealthRecord(id) {
  if (!confirm('Hapus catatan kesehatan ini?')) return;
  await apiRequest(`/api/pets/health-records/${id}`, { method: 'DELETE' });
  await loadAll();
}

function openPayModal(b) {
  payModal.value = {
    open: true,
    bookingId: b.id,
    orderId: b.midtrans_order_id,
    amount: b.price_snapshot,
    subtitle: `${b.service_name_snapshot} · ${b.business_name}`,
    processing: false,
    error: ''
  };
}

async function confirmPendingPayment({ paymentMethod, simulateResult }) {
  payModal.value.processing = true;
  payModal.value.error = '';
  try {
    const res = await apiRequest(`/api/bookings/${payModal.value.bookingId}/pay`, {
      method: 'POST',
      body: { paymentMethod, simulateResult }
    });
    payModal.value.open = false;
    flashMsg.value = res.message;
    await loadAll();
  } catch (err) {
    payModal.value.error = err.message;
  } finally {
    payModal.value.processing = false;
  }
}

async function cancelBooking(b) {
  const reason = prompt(`Alasan membatalkan reservasi ${b.booking_code}:`, 'Berhalangan hadir');
  if (reason === null) return;
  try {
    const res = await apiRequest(`/api/bookings/${b.id}/cancel`, { method: 'POST', body: { reason } });
    flashMsg.value = res.message;
    await loadAll();
  } catch (err) {
    alert(err.message);
  }
}

async function triggerManualCron() {
  const res = await apiRequest('/api/reminders/run', { method: 'POST' });
  flashMsg.value = res.message;
  await loadAll();
}

function copyHistorySummary() {
  const lines = filteredHistory.value.map(
    (h) => `- [${h.date}] ${h.pet_name}: ${h.title} (${h.provider_name || 'Mandiri'})${h.notes ? ` — ${h.notes}` : ''}`
  );
  const text = `Ringkasan Riwayat Perawatan Hewan (${authState.user?.name}):\n${lines.join('\n')}`;
  navigator.clipboard?.writeText(text);
  flashMsg.value = 'Ringkasan riwayat perawatan disalin ke clipboard untuk dibagikan ke klinik/grooming lain.';
}

async function updateProfile() {
  try {
    const res = await apiRequest('/api/auth/profile', { method: 'PUT', body: profileForm.value });
    authState.user = res.user;
    flashMsg.value = res.message;
  } catch (err) {
    alert(err.message);
  }
}

async function deleteAccount() {
  if (!confirm('Yakin menghapus akun dan seluruh data hewan Anda secara permanen sesuai UU PDP?')) return;
  try {
    const res = await apiRequest('/api/auth/account', { method: 'DELETE', body: deleteForm.value });
    alert(res.message);
    logoutAccount();
    router.push('/');
  } catch (err) {
    alert(err.message);
  }
}

onMounted(loadAll);
</script>
