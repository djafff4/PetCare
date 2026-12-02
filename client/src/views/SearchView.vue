<template>
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <div class="mb-6">
      <h1 class="text-2xl font-extrabold text-stone-900 sm:text-3xl">Cari Layanan Hewan Peliharaan</h1>
      <p class="mt-1 text-sm text-stone-600">
        Menampilkan hanya mitra dokter hewan, grooming, dan penitipan yang telah lolos verifikasi izin praktik di Kota Tegal.
      </p>
    </div>

    <!-- Filter Bar (F-06) -->
    <div class="card-surface p-4 mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 items-end">
      <div>
        <label class="block text-xs font-semibold text-stone-500 mb-1">Kata Kunci</label>
        <input
          v-model="filters.q"
          type="text"
          placeholder="Vaksin, grooming, klinik..."
          class="input-field"
          @keyup.enter="fetchPartners"
        />
      </div>
      <div>
        <label class="block text-xs font-semibold text-stone-500 mb-1">Jenis Layanan</label>
        <select v-model="filters.category" class="input-field" @change="fetchPartners">
          <option value="">Semua Jenis</option>
          <option value="klinik">Dokter Hewan &amp; Klinik</option>
          <option value="grooming">Jasa Grooming</option>
          <option value="penitipan">Penitipan Hewan</option>
        </select>
      </div>
      <div>
        <label class="block text-xs font-semibold text-stone-500 mb-1">Wilayah Tegal</label>
        <select v-model="filters.area" class="input-field" @change="fetchPartners">
          <option value="">Semua Wilayah</option>
          <option v-for="a in areas" :key="a" :value="a">{{ a }}</option>
        </select>
      </div>
      <div>
        <label class="block text-xs font-semibold text-stone-500 mb-1">Tanggal Kunjungan</label>
        <input v-model="filters.date" type="date" class="input-field" @change="fetchPartners" />
      </div>
      <div class="flex gap-2">
        <button type="button" @click="fetchPartners" class="btn-primary flex-1">
          <Search class="h-4 w-4" /> Filter
        </button>
        <button type="button" @click="resetFilters" class="btn-secondary px-3" title="Reset filter">
          Reset
        </button>
      </div>
    </div>

    <!-- Results -->
    <div v-if="loading" class="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
      <div v-for="n in 3" :key="n" class="card-surface h-64 animate-pulse bg-stone-100"></div>
    </div>

    <div v-else-if="partners.length === 0" class="card-surface p-10 text-center">
      <SearchX class="mx-auto h-10 w-10 text-stone-400" />
      <h3 class="mt-3 text-base font-bold text-stone-800">Tidak ada mitra yang cocok</h3>
      <p class="mt-1 text-sm text-stone-500">
        Coba ubah wilayah, jenis layanan, atau tanggal kunjungan Anda. Mitra yang belum terverifikasi otomatis tidak ditampilkan.
      </p>
      <button type="button" @click="resetFilters" class="btn-secondary mt-4">Tampilkan Semua Mitra</button>
    </div>

    <div v-else class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      <div
        v-for="p in partners"
        :key="p.id"
        class="card-surface p-5 flex flex-col justify-between hover:border-teal-400 transition"
      >
        <div>
          <div class="flex items-center justify-between gap-2">
            <span class="rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-700">
              {{ categoryLabel(p.category) }}
            </span>
            <span class="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <BadgeCheck class="h-4 w-4" /> Izin Terverifikasi
            </span>
          </div>

          <h2 class="mt-3 text-lg font-bold text-stone-900">{{ p.business_name }}</h2>
          <p class="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
            <MapPin class="h-3.5 w-3.5 shrink-0 text-teal-600" />
            {{ p.area }} · {{ p.address }}
          </p>
          <p class="mt-1 flex items-center gap-1.5 text-xs text-stone-500">
            <Clock class="h-3.5 w-3.5 shrink-0" />
            {{ p.operating_hours }}
            <span v-if="p.category === 'penitipan'" class="ml-1 font-semibold text-teal-700">
              · Kapasitas {{ p.kennel_capacity }} kandang
            </span>
          </p>

          <p class="mt-3 text-sm text-stone-600 line-clamp-2">{{ p.description }}</p>

          <!-- Top 2 services preview -->
          <div class="mt-4 space-y-1.5 border-t border-stone-100 pt-3">
            <div
              v-for="s in p.services.slice(0, 2)"
              :key="s.id"
              class="flex items-center justify-between text-xs"
            >
              <span class="text-stone-700 font-medium truncate pr-2">{{ s.name }}</span>
              <span class="font-bold text-stone-900 tabular-nums shrink-0">{{ formatRupiah(s.price) }}</span>
            </div>
            <p v-if="p.services.length > 2" class="text-[11px] text-stone-400">
              +{{ p.services.length - 2 }} layanan lainnya
            </p>
          </div>
        </div>

        <div class="mt-5 border-t border-stone-100 pt-4 flex items-center justify-between gap-3">
          <div>
            <p class="text-[11px] text-stone-500">Kuota slot tersedia</p>
            <p class="text-sm font-bold text-teal-700">{{ p.availableSlotsCount }} slot</p>
          </div>
          <RouterLink :to="`/mitra/${p.id}`" class="btn-primary">
            Reservasi Sekarang
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { Search, SearchX, MapPin, Clock, BadgeCheck } from 'lucide-vue-next';
import { apiRequest, formatRupiah, categoryLabel } from '../lib/api.js';

const route = useRoute();
const areas = ['Tegal Barat', 'Tegal Timur', 'Tegal Selatan', 'Margadana', 'Slawi & Kab. Tegal'];
const filters = ref({
  q: route.query.q || '',
  category: route.query.category || '',
  area: route.query.area || '',
  date: route.query.date || ''
});

const partners = ref([]);
const loading = ref(true);

async function fetchPartners() {
  loading.value = true;
  try {
    const params = new URLSearchParams();
    if (filters.value.q) params.set('q', filters.value.q);
    if (filters.value.category) params.set('category', filters.value.category);
    if (filters.value.area) params.set('area', filters.value.area);
    if (filters.value.date) params.set('date', filters.value.date);
    const res = await apiRequest(`/api/marketplace/partners?${params.toString()}`);
    partners.value = res.partners;
  } catch (err) {
    console.error(err);
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  filters.value = { q: '', category: '', area: '', date: '' };
  fetchPartners();
}

onMounted(fetchPartners);
</script>
