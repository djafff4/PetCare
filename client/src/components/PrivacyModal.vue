<template>
  <div v-if="open" class="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/60 p-4 backdrop-blur-xs">
    <div class="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-stone-200 overflow-hidden">
      <div class="flex items-center justify-between border-b border-stone-200 px-5 py-4">
        <div class="flex items-center gap-2">
          <ShieldCheck class="h-5 w-5 text-teal-600" />
          <h3 class="text-base font-bold text-stone-900">Kebijakan Privasi &amp; Persetujuan Data Pribadi</h3>
        </div>
        <button type="button" @click="$emit('close')" class="rounded-lg p-1 text-stone-400 hover:text-stone-700 cursor-pointer">
          <X class="h-5 w-5" />
        </button>
      </div>
      <div class="max-h-[65vh] overflow-y-auto p-5 space-y-3 text-sm text-stone-600 leading-relaxed">
        <p class="font-semibold text-stone-800">Mengacu pada UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP):</p>
        <ul class="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Data yang dikumpulkan:</strong> Nama lengkap, alamat email, nomor WhatsApp aktif, serta data profil
            dan riwayat perawatan hewan peliharaan Anda.
          </li>
          <li>
            <strong>Tujuan pemrosesan:</strong> Memproses reservasi layanan ke mitra terverifikasi, menyimpan riwayat
            kesehatan hewan, dan mengirimkan pengingat jadwal vaksin/grooming (H-3 dan H-1).
          </li>
          <li>
            <strong>Keamanan &amp; Isolasi Data:</strong> Kata sandi disimpan dalam bentuk hash aman, nomor WhatsApp
            dienkripsi (AES-256-GCM), dan setiap pemilik hanya dapat melihat data hewan miliknya sendiri.
          </li>
          <li>
            <strong>Hak Penghapusan Data (F-17):</strong> Anda berhak meminta penghapusan akun beserta seluruh data hewan
            kapan saja melalui menu <em>Privasi &amp; Akun</em> di dasbor Anda.
          </li>
        </ul>
      </div>
      <div class="flex justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3">
        <button type="button" @click="$emit('close')" class="btn-primary">Saya Mengerti</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { X, ShieldCheck } from 'lucide-vue-next';
defineProps({ open: Boolean });
defineEmits(['close']);
</script>
