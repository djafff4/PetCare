<template>
  <div>
    <!-- Hero Section -->
    <section class="relative overflow-hidden border-b border-stone-200/80 bg-gradient-to-b from-teal-50/70 via-[#FAF9F6] to-[#FAF9F6]">
      <div class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div class="grid items-center gap-10 lg:grid-cols-12">
          <div class="lg:col-span-7 space-y-6">
            <div class="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-teal-800 shadow-2xs">
              <MapPin class="h-3.5 w-3.5 text-teal-600" />
              Hadir untuk Pemilik Hewan di Kota Tegal &amp; Sekitarnya
            </div>

            <h1 class="text-3xl font-extrabold tracking-tight text-stone-900 sm:text-5xl leading-[1.12]">
              Reservasi klinik, grooming, &amp; penitipan hewan
              <span class="text-teal-600">tanpa chat berulang.</span>
            </h1>

            <p class="max-w-2xl text-base text-stone-600 sm:text-lg leading-relaxed">
              Temukan mitra terverifikasi di Tegal, simpan profil dan catatan vaksin setiap hewan peliharaan Anda,
              dan terima pengingat otomatis sebelum jadwal perawatan terlewat.
            </p>

            <!-- Instant Search Bar (F-06) -->
            <form
              @submit.prevent="goSearch"
              class="card-surface p-3 sm:p-4 grid gap-3 sm:grid-cols-12 items-end"
            >
              <div class="sm:col-span-4">
                <label class="block text-xs font-semibold text-stone-500 mb-1">Jenis Layanan</label>
                <select v-model="searchForm.category" class="input-field">
                  <option value="">Semua Layanan</option>
                  <option value="klinik">Dokter Hewan &amp; Klinik</option>
                  <option value="grooming">Jasa Grooming</option>
                  <option value="penitipan">Penitipan Hewan</option>
                </select>
              </div>
              <div class="sm:col-span-4">
                <label class="block text-xs font-semibold text-stone-500 mb-1">Wilayah Tegal</label>
                <select v-model="searchForm.area" class="input-field">
                  <option value="">Semua Wilayah Tegal</option>
                  <option v-for="a in areas" :key="a" :value="a">{{ a }}</option>
                </select>
              </div>
              <div class="sm:col-span-4">
                <button type="submit" class="btn-primary w-full py-2.5">
                  <Search class="h-4 w-4" />
                  Cari Mitra Terverifikasi
                </button>
              </div>
            </form>

            <div class="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-stone-600">
              <span class="inline-flex items-center gap-1.5"><CheckCircle2 class="h-4 w-4 text-teal-600" /> Gratis untuk pemilik hewan</span>
              <span class="inline-flex items-center gap-1.5"><CheckCircle2 class="h-4 w-4 text-teal-600" /> Konfirmasi reservasi otomatis</span>
              <span class="inline-flex items-center gap-1.5"><CheckCircle2 class="h-4 w-4 text-teal-600" /> Pengingat vaksin H-3 &amp; H-1</span>
            </div>
          </div>

          <!-- Right Highlights Card -->
          <div class="lg:col-span-5">
            <div class="card-surface p-6 space-y-5 relative">
              <div class="flex items-center justify-between">
                <div>
                  <p class="text-xs font-semibold uppercase tracking-wider text-teal-700">Kartu Perawatan Digital</p>
                  <h3 class="text-lg font-bold text-stone-900">Semua riwayat dalam satu tempat</h3>
                </div>
                <div class="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <BellRing class="h-5 w-5" />
                </div>
              </div>

              <div class="space-y-3">
                <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <div class="h-10 w-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-sm">
                      M
                    </div>
                    <div>
                      <p class="text-sm font-bold text-stone-900">Mochi · Scottish Fold</p>
                      <p class="text-xs text-stone-500">Vaksin F4 Booster · Bahari Vet Tegal</p>
                    </div>
                  </div>
                  <span class="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">H-1</span>
                </div>

                <div class="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5 flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <div class="h-10 w-10 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center font-bold text-sm">
                      B
                    </div>
                    <div>
                      <p class="text-sm font-bold text-stone-900">Boba · Pomeranian</p>
                      <p class="text-xs text-stone-500">Grooming Anti Kutu · Paws &amp; Bubbles</p>
                    </div>
                  </div>
                  <span class="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">Terjadwal</span>
                </div>
              </div>

              <div class="rounded-xl bg-teal-600 p-4 text-white">
                <div class="flex items-center justify-between text-xs text-teal-100">
                  <span>Verifikasi Izin Praktik Admin</span>
                  <ShieldCheck class="h-4 w-4 text-teal-200" />
                </div>
                <p class="mt-1 text-sm font-semibold">
                  Hanya klinik, grooming, dan penitipan yang dokumen izinnya lolos verifikasi yang muncul di pencarian.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Verified Partners Preview -->
    <section class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-8">
        <div>
          <p class="text-xs font-bold uppercase tracking-wider text-teal-700">Mitra Terverifikasi Kota Tegal</p>
          <h2 class="mt-1 text-2xl font-extrabold text-stone-900">Layanan pilihan siap dipesan hari ini</h2>
        </div>
        <RouterLink to="/cari" class="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800">
          Lihat semua layanan <ArrowRight class="h-4 w-4" />
        </RouterLink>
      </div>

      <div v-if="loadingPartners" class="grid gap-6 md:grid-cols-3">
        <div v-for="i in 3" :key="i" class="card-surface p-6 h-56 animate-pulse bg-stone-100"></div>
      </div>

      <div v-else class="grid gap-6 md:grid-cols-3">
        <RouterLink
          v-for="p in partners"
          :key="p.id"
          :to="`/mitra/${p.id}`"
          class="card-surface p-5 flex flex-col justify-between transition hover:border-teal-400 hover:shadow-md group"
        >
          <div>
            <div class="flex items-center justify-between gap-2">
              <span class="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">
                {{ categoryLabel(p.category) }}
              </span>
              <span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <BadgeCheck class="h-4 w-4" /> Terverifikasi
              </span>
            </div>
            <h3 class="mt-3 text-lg font-bold text-stone-900 group-hover:text-teal-700 transition">
              {{ p.business_name }}
            </h3>
            <p class="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
              <MapPin class="h-3.5 w-3.5 shrink-0" /> {{ p.area }} · {{ p.operating_hours }}
            </p>
            <p class="mt-2.5 text-sm text-stone-600 line-clamp-2">{{ p.description }}</p>
          </div>

          <div class="mt-5 border-t border-stone-100 pt-4 flex items-center justify-between">
            <div>
              <p class="text-[11px] text-stone-400 font-medium">Mulai dari</p>
              <p class="text-base font-extrabold text-stone-900 tabular-nums">{{ formatRupiah(p.min_price) }}</p>
            </div>
            <span class="rounded-xl bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700 group-hover:bg-teal-600 group-hover:text-white transition">
              Pilih Slot →
            </span>
          </div>
        </RouterLink>
      </div>
    </section>

    <!-- 3 Key Pillars -->
    <section class="border-y border-stone-200/80 bg-white py-14">
      <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div class="max-w-2xl">
          <p class="text-xs font-bold uppercase tracking-wider text-teal-700">Mengapa PetCare Connect?</p>
          <h2 class="mt-1 text-2xl font-extrabold text-stone-900">Dirancang agar jadwal tidak bentrok &amp; riwayat tidak tercecer</h2>
        </div>

        <div class="mt-8 grid gap-6 md:grid-cols-3">
          <div class="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-6">
            <div class="h-11 w-11 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center mb-4">
              <CalendarCheck class="h-5 w-5" />
            </div>
            <h3 class="text-base font-bold text-stone-900">Slot Real-Time &amp; Anti Bentrok</h3>
            <p class="mt-2 text-sm text-stone-600 leading-relaxed">
              Sistem otomatis menghitung sisa slot kunjungan dan kapasitas kandang penitipan sehingga tidak ada dua
              reservasi yang melebihi daya tampung mitra.
            </p>
          </div>

          <div class="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-6">
            <div class="h-11 w-11 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center mb-4">
              <HeartPulse class="h-5 w-5" />
            </div>
            <h3 class="text-base font-bold text-stone-900">Profil &amp; Riwayat Multi-Hewan</h3>
            <p class="mt-2 text-sm text-stone-600 leading-relaxed">
              Simpan semua kucing atau anjing Anda dalam satu akun lengkap dengan catatan vaksin, pemeriksaan dokter,
              dan riwayat grooming yang rapi.
            </p>
          </div>

          <div class="rounded-2xl border border-stone-200 bg-[#FAF9F6] p-6">
            <div class="h-11 w-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center mb-4">
              <BellRing class="h-5 w-5" />
            </div>
            <h3 class="text-base font-bold text-stone-900">Pengingat Otomatis + Cadangan</h3>
            <p class="mt-2 text-sm text-stone-600 leading-relaxed">
              Pengingat H-3 dan H-1 dikirim lewat WhatsApp dengan cadangan Email serta tautan konfirmasi langsung agar
              tidak terlewat dan tidak terkirim ganda.
            </p>
          </div>
        </div>
      </div>
    </section>

    <!-- Partner CTA -->
    <section class="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div class="rounded-3xl bg-stone-900 px-6 py-10 text-white sm:px-12 sm:py-12 grid gap-8 lg:grid-cols-12 items-center">
        <div class="lg:col-span-8 space-y-3">
          <span class="inline-block rounded-full bg-teal-500/20 px-3 py-1 text-xs font-bold text-teal-300">
            Khusus Klinik Hewan, Grooming, &amp; Penitipan di Tegal
          </span>
          <h2 class="text-2xl font-extrabold sm:text-3xl">
            Kelola jadwal pelanggan lebih rapi dengan Uji Coba Gratis 30 Hari
          </h2>
          <p class="text-sm sm:text-base text-stone-300 max-w-2xl">
            Dapatkan bantuan pengisian data layanan, atur jam praktik &amp; kapasitas kandang sendiri, dan jangkau
            pemilik hewan baru. Setelah masa uji coba hanya <strong>Rp 100.000/bulan</strong> + komisi 10% per
            reservasi selesai. Ajak mitra lain untuk bonus <strong>1 bulan gratis!</strong>
          </p>
        </div>
        <div class="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col gap-3">
          <RouterLink
            to="/daftar?role=mitra"
            class="btn-primary !bg-teal-500 hover:!bg-teal-400 !text-stone-950 font-bold py-3"
          >
            Daftar Jadi Mitra (Gratis 30 Hari)
          </RouterLink>
          <RouterLink
            to="/cari"
            class="inline-flex items-center justify-center rounded-xl border border-stone-700 px-4 py-3 text-sm font-semibold text-stone-200 hover:bg-stone-800 transition"
          >
            Jelajahi Layanan Dulu
          </RouterLink>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import {
  MapPin,
  Search,
  CheckCircle2,
  BellRing,
  ShieldCheck,
  ArrowRight,
  BadgeCheck,
  CalendarCheck,
  HeartPulse
} from 'lucide-vue-next';
import { apiRequest, formatRupiah, categoryLabel } from '../lib/api.js';

const router = useRouter();
const areas = ['Tegal Barat', 'Tegal Timur', 'Tegal Selatan', 'Margadana', 'Slawi & Kab. Tegal'];
const searchForm = ref({ category: '', area: '' });
const partners = ref([]);
const loadingPartners = ref(true);

function goSearch() {
  router.push({
    path: '/cari',
    query: {
      ...(searchForm.value.category ? { category: searchForm.value.category } : {}),
      ...(searchForm.value.area ? { area: searchForm.value.area } : {})
    }
  });
}

onMounted(async () => {
  try {
    const res = await apiRequest('/api/marketplace/partners');
    partners.value = res.partners.slice(0, 3);
  } catch (err) {
    console.error(err);
  } finally {
    loadingPartners.value = false;
  }
});
</script>
