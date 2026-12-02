<template>
  <span class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold" :class="badgeClass">
    <span class="h-1.5 w-1.5 rounded-full" :class="dotClass"></span>
    {{ displayLabel }}
  </span>
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  status: { type: String, required: true },
  label: { type: String, default: '' }
});

const styles = {
  // Booking statuses
  diajukan: { text: 'Diajukan', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', dot: 'bg-amber-500' },
  dikonfirmasi: { text: 'Dikonfirmasi', cls: 'bg-teal-50 text-teal-800 ring-1 ring-teal-200', dot: 'bg-teal-500' },
  selesai: { text: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  dibatalkan: { text: 'Dibatalkan', cls: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200', dot: 'bg-rose-500' },
  // Partner verification
  verified: { text: 'Terverifikasi', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  pending: { text: 'Menunggu Verifikasi', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', dot: 'bg-amber-500' },
  rejected: { text: 'Ditolak', cls: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200', dot: 'bg-rose-500' },
  // Subscriptions
  trial: { text: 'Uji Coba 30 Hari', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', dot: 'bg-amber-500' },
  active: { text: 'Langganan Aktif', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  cancelled: { text: 'Berhenti', cls: 'bg-stone-100 text-stone-600 ring-1 ring-stone-200', dot: 'bg-stone-400' },
  // Payments
  paid: { text: 'Lunas', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  failed: { text: 'Gagal', cls: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200', dot: 'bg-rose-500' },
  refunded: { text: 'Dana Dikembalikan', cls: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200', dot: 'bg-sky-500' },
  // Reminders & Notifications
  sent_wa: { text: 'Terkirim via WhatsApp', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  sent_email_fallback: { text: 'Cadangan Email', cls: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200', dot: 'bg-sky-500' },
  fallback_link_only: { text: 'Tautan Cadangan Aktif', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', dot: 'bg-amber-500' },
  sent: { text: 'Terkirim', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  fallback_ready: { text: 'Tautan Siap', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', dot: 'bg-amber-500' },
  awarded: { text: 'Bonus +1 Bulan Diberikan', cls: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200', dot: 'bg-emerald-500' },
  diproses_1_hari: { text: 'Refund Diproses (≤1 Hari)', cls: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200', dot: 'bg-sky-500' }
};

const resolved = computed(
  () => styles[props.status] || { text: props.status, cls: 'bg-stone-100 text-stone-700', dot: 'bg-stone-400' }
);
const displayLabel = computed(() => props.label || resolved.value.text);
const badgeClass = computed(() => resolved.value.cls);
const dotClass = computed(() => resolved.value.dot);
</script>
