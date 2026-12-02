<template>
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <RouterLink to="/cari" class="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-teal-700 mb-5">
      <ArrowLeft class="h-4 w-4" /> Kembali ke Pencarian
    </RouterLink>

    <div v-if="loading" class="card-surface p-10 animate-pulse h-80 bg-stone-100"></div>

    <div v-else-if="loadError" class="card-surface p-8 text-center">
      <p class="text-base font-bold text-rose-700">{{ loadError }}</p>
      <RouterLink to="/cari" class="btn-secondary mt-4">Kembali ke Daftar Mitra</RouterLink>
    </div>

    <div v-else class="grid gap-8 lg:grid-cols-12 items-start">
      <!-- Left: Partner Info & Services -->
      <div class="lg:col-span-7 space-y-6">
        <div class="card-surface p-6">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="rounded-lg bg-teal-50 px-3 py-1 text-xs font-bold text-teal-700">
              {{ categoryLabel(partner.category) }}
            </span>
            <span class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <BadgeCheck class="h-4 w-4" /> Terverifikasi Admin · {{ partner.license_number }}
            </span>
          </div>

          <h1 class="mt-3 text-2xl font-extrabold text-stone-900">{{ partner.business_name }}</h1>
          <div class="mt-2 space-y-1 text-sm text-stone-600">
            <p class="flex items-center gap-2">
              <MapPin class="h-4 w-4 text-teal-600 shrink-0" />
              {{ partner.address }} ({{ partner.area }})
            </p>
            <p class="flex items-center gap-2">
              <Clock class="h-4 w-4 text-teal-600 shrink-0" />
              Jam Operasional: <strong>{{ partner.operating_hours }}</strong>
              <span v-if="partner.category === 'penitipan'" class="ml-2 text-teal-700 font-semibold">
                · Kapasitas {{ partner.kennel_capacity }} kandang
              </span>
            </p>
          </div>
          <p class="mt-4 text-sm text-stone-600 leading-relaxed">{{ partner.description }}</p>
        </div>

        <!-- Step 1: Select Service -->
        <div class="card-surface p-6">
          <h2 class="text-base font-bold text-stone-900 mb-3">1. Pilih Paket Layanan</h2>
          <div class="space-y-3">
            <label
              v-for="s in services"
              :key="s.id"
              class="flex items-start justify-between gap-4 rounded-xl border p-4 cursor-pointer transition"
              :class="selectedServiceId === s.id ? 'border-teal-600 bg-teal-50/50 ring-1 ring-teal-500/30' : 'border-stone-200 hover:border-stone-300'"
            >
              <div class="flex items-start gap-3">
                <input type="radio" :value="s.id" v-model="selectedServiceId" class="mt-1 accent-teal-600" />
                <div>
                  <p class="text-sm font-bold text-stone-900">{{ s.name }}</p>
                  <p class="mt-0.5 text-xs text-stone-600">{{ s.description }}</p>
                  <p class="mt-1 text-[11px] font-medium text-stone-400">
                    Estimasi durasi: {{ s.duration_minutes >= 1440 ? 'Per Hari (24 jam)' : `${s.duration_minutes} menit` }}
                  </p>
                </div>
              </div>
              <span class="text-sm font-extrabold text-teal-700 tabular-nums shrink-0">{{ formatRupiah(s.price) }}</span>
            </label>
          </div>
        </div>

        <!-- Step 2: Select Slot -->
        <div class="card-surface p-6">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 class="text-base font-bold text-stone-900">2. Pilih Tanggal &amp; Jam Kunjungan</h2>
            <span class="text-xs text-stone-500">Slot otomatis terkunci saat penuh</span>
          </div>

          <div class="flex gap-2 overflow-x-auto pb-2 mb-4">
            <button
              v-for="dateKey in availableDates"
              :key="dateKey"
              type="button"
              @click="selectedDate = dateKey; selectedSlotId = null"
              class="shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer"
              :class="selectedDate === dateKey ? 'border-teal-600 bg-teal-600 text-white' : 'border-stone-200 bg-white text-stone-700 hover:border-teal-400'"
            >
              {{ formatDateId(dateKey) }}
            </button>
          </div>

          <div v-if="slotsForSelectedDate.length === 0" class="rounded-xl bg-stone-50 p-4 text-sm text-stone-500">
            Belum ada slot jadwal tersedia untuk tanggal ini.
          </div>

          <div v-else class="grid gap-2.5 sm:grid-cols-2">
            <button
              v-for="slot in slotsForSelectedDate"
              :key="slot.id"
              type="button"
              :disabled="slot.remaining_capacity <= 0"
              @click="selectedSlotId = slot.id"
              class="flex items-center justify-between rounded-xl border px-4 py-3 text-left transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              :class="
                slot.remaining_capacity <= 0
                  ? 'border-stone-200 bg-stone-100 text-stone-400'
                  : selectedSlotId === slot.id
                    ? 'border-teal-600 bg-teal-50 ring-1 ring-teal-500/30'
                    : 'border-stone-200 bg-white hover:border-teal-400'
              "
            >
              <div>
                <p class="text-sm font-bold text-stone-900 tabular-nums">{{ slot.start_time }} - {{ slot.end_time }} WIB</p>
                <p class="text-xs text-stone-500">
                  {{ partner.category === 'penitipan' ? 'Kapasitas kandang' : 'Kuota layanan' }}: {{ slot.booked_count }}/{{ slot.capacity }}
                </p>
              </div>
              <span
                class="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                :class="slot.remaining_capacity > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'"
              >
                {{ slot.remaining_capacity > 0 ? `Sisa ${slot.remaining_capacity}` : 'Penuh' }}
              </span>
            </button>
          </div>
        </div>
      </div>

      <!-- Right: Booking Summary & Checkout -->
      <div class="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
        <div class="card-surface p-6 space-y-4">
          <h2 class="text-base font-bold text-stone-900">3. Ringkasan Reservasi</h2>

          <!-- Not logged in or not owner -->
          <div v-if="!authState.user" class="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900 space-y-2">
            <p class="font-semibold">Masuk sebagai Pemilik Hewan untuk melanjutkan reservasi.</p>
            <p class="text-xs text-amber-800">Anda bisa masuk cepat menggunakan tombol <strong>Akun Demo → Pemilik: Nabila</strong> di pojok kanan atas, atau daftar gratis.</p>
            <RouterLink :to="`/masuk?redirect=/mitra/${partner.id}`" class="btn-primary w-full mt-2">
              Masuk / Daftar Sekarang
            </RouterLink>
          </div>

          <div v-else-if="authState.user.role !== 'pemilik'" class="rounded-xl bg-stone-100 p-4 text-xs text-stone-600">
            Anda sedang masuk sebagai <strong>{{ authState.user.role }}</strong>. Untuk membuat reservasi layanan, silakan gunakan akun <strong>Pemilik Hewan</strong>.
          </div>

          <template v-else>
            <!-- Select Pet -->
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="text-xs font-semibold text-stone-600">Pilih Hewan Peliharaan</label>
                <RouterLink to="/dasbor-pemilik?tab=hewan" class="text-xs font-semibold text-teal-700 hover:underline">
                  + Tambah Hewan
                </RouterLink>
              </div>
              <select v-if="myPets.length > 0" v-model="selectedPetId" class="input-field">
                <option v-for="pet in myPets" :key="pet.id" :value="pet.id">
                  {{ pet.name }} ({{ pet.species }}{{ pet.breed ? ` · ${pet.breed}` : '' }})
                </option>
              </select>
              <div v-else class="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                Anda belum menambahkan profil hewan.
                <RouterLink to="/dasbor-pemilik?tab=hewan" class="font-bold underline">Tambah hewan dulu</RouterLink>.
              </div>
            </div>

            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Catatan Khusus untuk Mitra (Opsional)</label>
              <textarea
                v-model="bookingNotes"
                rows="2"
                placeholder="Misal: kucing agak takut suara keras, alergi sampo tertentu..."
                class="input-field"
              ></textarea>
            </div>

            <!-- Summary Box -->
            <div class="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-stone-500">Layanan</span>
                <span class="font-semibold text-stone-900 text-right">{{ selectedService?.name || '-' }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-stone-500">Jadwal</span>
                <span class="font-semibold text-stone-900">
                  {{ selectedSlot ? `${formatDateId(selectedSlot.slot_date)}, ${selectedSlot.start_time}` : 'Belum dipilih' }}
                </span>
              </div>
              <div class="flex justify-between border-t border-stone-200 pt-2 mt-2">
                <span class="font-bold text-stone-800">Total Bayar</span>
                <span class="text-lg font-extrabold text-teal-700 tabular-nums">
                  {{ formatRupiah(selectedService?.price || 0) }}
                </span>
              </div>
              <p class="text-[11px] text-stone-500">
                Pemilik hewan gratis biaya platform. Pembayaran diproses via Midtrans dengan konfirmasi otomatis.
              </p>
            </div>

            <p v-if="bookingError" class="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
              {{ bookingError }}
            </p>

            <button
              type="button"
              :disabled="submitting || !selectedServiceId || !selectedSlotId || !selectedPetId"
              @click="submitBooking"
              class="btn-primary w-full py-3"
            >
              <CalendarCheck class="h-4 w-4" />
              {{ submitting ? 'Membuat Reservasi...' : 'Ajukan & Lanjut Pembayaran' }}
            </button>
          </template>
        </div>

        <!-- Success Confirmation Banner (F-14 Fallback Ready) -->
        <div v-if="confirmedResult" class="card-surface border-emerald-300 bg-emerald-50/70 p-5 space-y-3">
          <div class="flex items-center gap-2 text-emerald-800">
            <CheckCircle2 class="h-5 w-5" />
            <h3 class="font-bold text-sm">Reservasi Dikonfirmasi Otomatis!</h3>
          </div>
          <p class="text-xs text-emerald-900">
            Kode Reservasi: <strong class="font-mono text-sm">{{ confirmedResult.bookingCode }}</strong>.
            Saluran notifikasi: <strong>{{ channelText(confirmedResult.notification?.channelUsed) }}</strong>.
          </p>
          <div class="flex flex-col gap-2">
            <RouterLink :to="confirmedResult.confirmationUrl" class="btn-primary !bg-emerald-700 hover:!bg-emerald-800 text-xs">
              Buka Tautan Konfirmasi Cadangan
            </RouterLink>
            <a
              v-if="confirmedResult.directWhatsappUrl"
              :href="confirmedResult.directWhatsappUrl"
              target="_blank"
              rel="noopener"
              class="btn-secondary text-xs"
            >
              Hubungi Mitra via WhatsApp Langsung
            </a>
          </div>
        </div>
      </div>
    </div>

    <!-- Midtrans Payment Modal -->
    <PaymentModal
      :open="paymentModal.open"
      title="Pembayaran Reservasi PetCare"
      :subtitle="paymentModal.subtitle"
      :order-id="paymentModal.orderId"
      :amount="paymentModal.amount"
      :processing="paymentModal.processing"
      :error-msg="paymentModal.error"
      @close="paymentModal.open = false"
      @confirm="handlePaymentConfirm"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute } from 'vue-router';
import { ArrowLeft, BadgeCheck, MapPin, Clock, CalendarCheck, CheckCircle2 } from 'lucide-vue-next';
import { apiRequest, formatRupiah, formatDateId, categoryLabel } from '../lib/api.js';
import { authState } from '../stores/auth.js';
import PaymentModal from '../components/PaymentModal.vue';

const route = useRoute();
const loading = ref(true);
const loadError = ref('');
const partner = ref(null);
const services = ref([]);
const slots = ref([]);
const myPets = ref([]);

const selectedServiceId = ref(null);
const selectedDate = ref('');
const selectedSlotId = ref(null);
const selectedPetId = ref(null);
const bookingNotes = ref('');
const bookingError = ref('');
const submitting = ref(false);
const confirmedResult = ref(null);

const paymentModal = ref({
  open: false,
  bookingId: null,
  orderId: '',
  amount: 0,
  subtitle: '',
  processing: false,
  error: ''
});

const availableDates = computed(() => [...new Set(slots.value.map((s) => s.slot_date))]);
const slotsForSelectedDate = computed(() => slots.value.filter((s) => s.slot_date === selectedDate.value));
const selectedService = computed(() => services.value.find((s) => s.id === selectedServiceId.value));
const selectedSlot = computed(() => slots.value.find((s) => s.id === selectedSlotId.value));

function channelText(ch) {
  if (ch === 'whatsapp') return 'WhatsApp Gateway';
  if (ch === 'email') return 'Email Cadangan (WA gangguan)';
  return 'Tautan Konfirmasi Langsung (WA & Email gangguan)';
}

async function loadPartner() {
  loading.value = true;
  loadError.value = '';
  try {
    const res = await apiRequest(`/api/marketplace/partners/${route.params.id}`);
    partner.value = res.partner;
    services.value = res.services;
    slots.value = res.slots;
    if (services.value.length > 0 && !selectedServiceId.value) {
      selectedServiceId.value = services.value[0].id;
    }
    if (availableDates.value.length > 0 && !selectedDate.value) {
      selectedDate.value = availableDates.value[0];
    }
  } catch (err) {
    loadError.value = err.message;
  } finally {
    loading.value = false;
  }
}

async function loadOwnerPets() {
  if (authState.user?.role !== 'pemilik') {
    myPets.value = [];
    return;
  }
  try {
    const res = await apiRequest('/api/pets');
    myPets.value = res.pets;
    if (myPets.value.length > 0) {
      selectedPetId.value = myPets.value[0].id;
    }
  } catch {
    myPets.value = [];
  }
}

async function submitBooking() {
  bookingError.value = '';
  confirmedResult.value = null;
  submitting.value = true;
  try {
    const res = await apiRequest('/api/bookings', {
      method: 'POST',
      body: {
        partnerId: partner.value.id,
        serviceId: selectedServiceId.value,
        petId: selectedPetId.value,
        slotId: selectedSlotId.value,
        notes: bookingNotes.value
      }
    });
    // Refresh slots to show updated booked_count immediately
    await loadPartner();
    paymentModal.value = {
      open: true,
      bookingId: res.booking.id,
      orderId: res.payment.orderId,
      amount: res.payment.grossAmount,
      subtitle: `${res.booking.service_name} · ${res.booking.pet_name} · ${res.booking.slot_date}`,
      processing: false,
      error: ''
    };
  } catch (err) {
    bookingError.value = err.message;
  } finally {
    submitting.value = false;
  }
}

async function handlePaymentConfirm({ paymentMethod, simulateResult }) {
  paymentModal.value.processing = true;
  paymentModal.value.error = '';
  try {
    const res = await apiRequest(`/api/bookings/${paymentModal.value.bookingId}/pay`, {
      method: 'POST',
      body: { paymentMethod, simulateResult }
    });
    paymentModal.value.open = false;
    confirmedResult.value = res;
    selectedSlotId.value = null;
    bookingNotes.value = '';
  } catch (err) {
    paymentModal.value.error = err.message;
  } finally {
    paymentModal.value.processing = false;
  }
}

onMounted(async () => {
  await Promise.all([loadPartner(), loadOwnerPets()]);
});

watch(() => authState.user, loadOwnerPets);
</script>
