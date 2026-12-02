<template>
  <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
    <div class="w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden border border-stone-200">
      <!-- Header -->
      <div class="bg-stone-900 px-5 py-4 text-white flex items-center justify-between">
        <div>
          <p class="text-[11px] font-semibold uppercase tracking-wider text-teal-400">Midtrans Snap · Mode Simulasi</p>
          <h3 class="text-base font-bold">{{ title }}</h3>
        </div>
        <button type="button" @click="$emit('close')" class="rounded-lg p-1 text-stone-400 hover:text-white cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>

      <div class="p-5 space-y-4">
        <div class="rounded-xl bg-stone-50 border border-stone-200 p-3.5">
          <div class="flex items-center justify-between text-xs text-stone-500">
            <span>ID Pesanan</span>
            <span class="font-mono font-semibold text-stone-700">{{ orderId }}</span>
          </div>
          <div class="mt-2 flex items-baseline justify-between">
            <span class="text-sm font-medium text-stone-700">Total Pembayaran</span>
            <span class="text-xl font-extrabold text-teal-700 tabular-nums">{{ formatRupiah(amount) }}</span>
          </div>
          <p v-if="subtitle" class="mt-1 text-xs text-stone-500">{{ subtitle }}</p>
        </div>

        <div>
          <label class="block text-xs font-semibold uppercase tracking-wide text-stone-500 mb-2">
            Pilih Metode Pembayaran
          </label>
          <div class="space-y-2">
            <label
              v-for="m in methods"
              :key="m.id"
              class="flex items-center justify-between rounded-xl border p-3 cursor-pointer transition"
              :class="selectedMethod === m.id ? 'border-teal-600 bg-teal-50/60' : 'border-stone-200 hover:border-stone-300'"
            >
              <div class="flex items-center gap-2.5">
                <input type="radio" :value="m.id" v-model="selectedMethod" class="accent-teal-600" />
                <span class="text-sm font-semibold text-stone-800">{{ m.label }}</span>
              </div>
              <span class="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">{{ m.badge }}</span>
            </label>
          </div>
        </div>

        <p v-if="errorMsg" class="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">
          {{ errorMsg }}
        </p>

        <div class="rounded-xl bg-teal-50/70 border border-teal-200/70 p-3 text-xs text-teal-900">
          Pembayaran yang berhasil akan <strong>mengonfirmasi reservasi secara otomatis</strong>. Jika dibatalkan,
          pengembalian dana diproses maksimal 1 hari kerja.
        </div>

        <div class="flex flex-col gap-2 pt-1">
          <button
            type="button"
            :disabled="processing"
            @click="$emit('confirm', { paymentMethod: selectedMethod, simulateResult: 'success' })"
            class="btn-primary w-full py-3"
          >
            <ShieldCheck class="h-4 w-4" />
            {{ processing ? 'Memproses Pembayaran...' : `Bayar Sekarang ${formatRupiah(amount)}` }}
          </button>
          <button
            v-if="allowFailTest"
            type="button"
            :disabled="processing"
            @click="$emit('confirm', { paymentMethod: selectedMethod, simulateResult: 'failed' })"
            class="text-xs font-medium text-stone-500 hover:text-rose-600 py-1 cursor-pointer"
          >
            Simulasikan Pembayaran Gagal (Uji Kasus Negatif)
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { X, ShieldCheck } from 'lucide-vue-next';
import { formatRupiah } from '../lib/api.js';

defineProps({
  open: Boolean,
  title: { type: String, default: 'Pembayaran Reservasi' },
  subtitle: { type: String, default: '' },
  orderId: { type: String, default: '' },
  amount: { type: Number, default: 0 },
  processing: Boolean,
  errorMsg: { type: String, default: '' },
  allowFailTest: { type: Boolean, default: true }
});

defineEmits(['close', 'confirm']);

const selectedMethod = ref('qris_simulasi');
const methods = [
  { id: 'qris_simulasi', label: 'QRIS (Midtrans Simulasi)', badge: 'Instan' },
  { id: 'va_bca_simulasi', label: 'BCA Virtual Account', badge: 'Otomatis' },
  { id: 'va_mandiri_simulasi', label: 'Mandiri Virtual Account', badge: 'Otomatis' },
  { id: 'gopay_simulasi', label: 'GoPay / E-Wallet', badge: 'Instan' }
];
</script>
