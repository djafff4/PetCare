<template>
  <div class="mx-auto max-w-2xl px-4 py-10 sm:px-6">
    <div v-if="loading" class="card-surface p-10 h-64 animate-pulse bg-stone-100"></div>

    <div v-else-if="errorMsg" class="card-surface p-8 text-center">
      <p class="text-base font-bold text-rose-700">{{ errorMsg }}</p>
      <RouterLink to="/" class="btn-secondary mt-4">Kembali ke Beranda</RouterLink>
    </div>

    <div v-else class="card-surface overflow-hidden">
      <div class="bg-teal-700 px-6 py-5 text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-teal-200">
            Tautan Konfirmasi Cadangan · F-14
          </p>
          <h1 class="text-xl font-extrabold font-mono mt-0.5">{{ booking.booking_code }}</h1>
        </div>
        <StatusBadge :status="booking.status" />
      </div>

      <div class="p-6 space-y-5">
        <div class="rounded-xl bg-teal-50/70 border border-teal-200 p-3.5 text-xs text-teal-900">
          Halaman ini dapat diakses langsung kapan saja untuk memastikan status reservasi Anda meskipun layanan
          notifikasi WhatsApp atau Email sedang mengalami gangguan.
        </div>

        <div class="grid gap-4 sm:grid-cols-2 text-sm">
          <div class="rounded-xl border border-stone-200 p-4 space-y-1">
            <p class="text-xs font-semibold uppercase tracking-wide text-stone-400">Layanan &amp; Mitra</p>
            <p class="font-bold text-stone-900">{{ booking.service_name_snapshot }}</p>
            <p class="text-stone-700">{{ booking.business_name }}</p>
            <p class="text-xs text-stone-500">{{ booking.partner_address }} ({{ booking.partner_area }})</p>
          </div>
          <div class="rounded-xl border border-stone-200 p-4 space-y-1">
            <p class="text-xs font-semibold uppercase tracking-wide text-stone-400">Jadwal &amp; Hewan</p>
            <p class="font-bold text-stone-900">{{ formatDateId(booking.slot_date) }} · {{ booking.slot_time }} WIB</p>
            <p class="text-stone-700">{{ booking.pet_name }} ({{ booking.pet_species }})</p>
            <p class="text-xs text-stone-500">Pemilik: {{ booking.owner_name }}</p>
          </div>
        </div>

        <div class="rounded-xl bg-stone-50 border border-stone-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-xs text-stone-500">Total Pembayaran ({{ booking.midtrans_order_id || '-' }})</p>
            <p class="text-lg font-extrabold text-stone-900 tabular-nums">{{ formatRupiah(booking.price_snapshot) }}</p>
          </div>
          <div class="flex items-center gap-2">
            <StatusBadge v-if="booking.payment_status" :status="booking.payment_status" />
            <StatusBadge v-if="booking.refund_status && booking.refund_status !== 'tidak_ada'" :status="booking.refund_status" />
          </div>
        </div>

        <div v-if="booking.care_summary" class="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <p class="text-xs font-bold uppercase tracking-wide text-emerald-800">Catatan Hasil Perawatan</p>
          <p class="mt-1 text-sm text-emerald-950">{{ booking.care_summary }}</p>
        </div>

        <div class="flex flex-wrap gap-3 pt-2">
          <a
            v-if="booking.direct_whatsapp_url"
            :href="booking.direct_whatsapp_url"
            target="_blank"
            rel="noopener"
            class="btn-primary flex-1"
          >
            <MessageCircle class="h-4 w-4" />
            Hubungi Mitra via WhatsApp Langsung
          </a>
          <button type="button" @click="printPage" class="btn-secondary">
            Cetak Bukti
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { MessageCircle } from 'lucide-vue-next';
import { apiRequest, formatRupiah, formatDateId } from '../lib/api.js';
import StatusBadge from '../components/StatusBadge.vue';

const route = useRoute();
const loading = ref(true);
const errorMsg = ref('');
const booking = ref(null);

function printPage() {
  window.print();
}

onMounted(async () => {
  try {
    const res = await apiRequest(`/api/bookings/confirmation/${encodeURIComponent(route.params.code)}`);
    booking.value = res.booking;
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    loading.value = false;
  }
});
</script>
