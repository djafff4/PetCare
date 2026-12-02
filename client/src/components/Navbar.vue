<template>
  <header class="sticky top-0 z-40 border-b border-stone-200/80 bg-white/90 backdrop-blur-md">
    <div class="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
      <!-- Brand -->
      <RouterLink to="/" class="flex items-center gap-2.5 group">
        <div
          class="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-xs transition group-hover:bg-teal-700"
        >
          <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="8.5" cy="7.5" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="15.5" cy="7.5" r="1.7" fill="currentColor" stroke="none" />
            <circle cx="5.5" cy="11.5" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="18.5" cy="11.5" r="1.6" fill="currentColor" stroke="none" />
            <path
              d="M12 19.5c-2.6 0-5.2-1.8-5.2-4.2 0-1.9 1.6-3.3 3.4-3.3.7 0 1.3.3 1.8.8.5-.5 1.1-.8 1.8-.8 1.8 0 3.4 1.4 3.4 3.3 0 2.4-2.6 4.2-5.2 4.2Z"
              fill="currentColor"
              stroke="none"
            />
          </svg>
        </div>
        <div class="leading-tight">
          <span class="block text-base font-extrabold tracking-tight text-stone-900">
            PetCare <span class="text-teal-600">Connect</span>
          </span>
          <span class="block text-[11px] font-medium text-stone-500">Kota Tegal &amp; Sekitarnya</span>
        </div>
      </RouterLink>

      <!-- Desktop Nav -->
      <nav class="hidden md:flex items-center gap-1">
        <RouterLink
          to="/"
          class="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition"
          active-class="!bg-teal-50 !text-teal-700"
        >
          Beranda
        </RouterLink>
        <RouterLink
          to="/cari"
          class="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition"
          active-class="!bg-teal-50 !text-teal-700"
        >
          Cari Layanan
        </RouterLink>
        <RouterLink
          v-if="authState.user"
          :to="dashboardPathForRole(authState.user.role)"
          class="rounded-lg px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100 hover:text-stone-900 transition"
          active-class="!bg-teal-50 !text-teal-700"
        >
          {{ dashboardLabel }}
        </RouterLink>
      </nav>

      <!-- Right Actions -->
      <div class="hidden md:flex items-center gap-2.5">
        <!-- Quick Demo Switcher for Uji Coba / Validasi -->
        <div class="relative">
          <button
            type="button"
            @click="demoOpen = !demoOpen"
            class="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition cursor-pointer"
          >
            <Sparkles class="h-3.5 w-3.5" />
            Akun Demo
            <ChevronDown class="h-3.5 w-3.5" />
          </button>
          <div
            v-if="demoOpen"
            class="absolute right-0 mt-2 w-64 rounded-2xl border border-stone-200 bg-white p-2 shadow-xl z-50"
          >
            <p class="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
              Masuk Cepat (Uji Coba PRD)
            </p>
            <button
              v-for="acc in demoAccounts"
              :key="acc.email"
              type="button"
              @click="quickLogin(acc)"
              class="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-stone-50 transition cursor-pointer"
            >
              <span
                class="mt-0.5 inline-block h-2 w-2 rounded-full shrink-0"
                :class="acc.dot"
              ></span>
              <div class="min-w-0">
                <p class="text-xs font-semibold text-stone-800 truncate">{{ acc.label }}</p>
                <p class="text-[11px] text-stone-500 truncate">{{ acc.sub }}</p>
              </div>
            </button>
          </div>
        </div>

        <template v-if="authState.user">
          <div class="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/80 pl-3 pr-1.5 py-1">
            <div class="text-right leading-tight">
              <p class="text-xs font-semibold text-stone-800 max-w-[140px] truncate">{{ authState.user.name }}</p>
              <p class="text-[10px] font-medium uppercase tracking-wide text-teal-700">{{ roleLabel(authState.user.role) }}</p>
            </div>
            <button
              type="button"
              @click="handleLogout"
              title="Keluar"
              class="rounded-lg p-1.5 text-stone-500 hover:bg-white hover:text-rose-600 transition cursor-pointer"
            >
              <LogOut class="h-4 w-4" />
            </button>
          </div>
        </template>
        <template v-else>
          <RouterLink to="/masuk" class="btn-secondary !py-2 !px-3.5">Masuk</RouterLink>
          <RouterLink to="/daftar" class="btn-primary !py-2 !px-3.5">Daftar Gratis</RouterLink>
        </template>
      </div>

      <!-- Mobile menu toggle -->
      <button
        type="button"
        @click="mobileOpen = !mobileOpen"
        class="md:hidden rounded-xl p-2 text-stone-600 hover:bg-stone-100"
        aria-label="Buka menu"
      >
        <Menu v-if="!mobileOpen" class="h-6 w-6" />
        <X v-else class="h-6 w-6" />
      </button>
    </div>

    <!-- Mobile Drawer -->
    <div v-if="mobileOpen" class="md:hidden border-t border-stone-200 bg-white px-4 py-4 space-y-3">
      <div class="flex flex-col gap-1">
        <RouterLink to="/" @click="mobileOpen = false" class="rounded-xl px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100">
          Beranda
        </RouterLink>
        <RouterLink to="/cari" @click="mobileOpen = false" class="rounded-xl px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100">
          Cari Layanan
        </RouterLink>
        <RouterLink
          v-if="authState.user"
          :to="dashboardPathForRole(authState.user.role)"
          @click="mobileOpen = false"
          class="rounded-xl px-3 py-2 text-sm font-semibold text-teal-700 bg-teal-50"
        >
          {{ dashboardLabel }}
        </RouterLink>
      </div>

      <div class="border-t border-stone-100 pt-3">
        <p class="text-[11px] font-semibold uppercase tracking-wide text-stone-400 mb-1.5">Masuk Cepat Akun Demo</p>
        <div class="grid grid-cols-2 gap-1.5">
          <button
            v-for="acc in demoAccounts"
            :key="acc.email"
            type="button"
            @click="quickLogin(acc)"
            class="rounded-xl border border-stone-200 bg-stone-50 px-2.5 py-2 text-left text-xs font-semibold text-stone-700 hover:border-teal-400"
          >
            {{ acc.label }}
          </button>
        </div>
      </div>

      <div class="border-t border-stone-100 pt-3 flex gap-2">
        <template v-if="authState.user">
          <button type="button" @click="handleLogout" class="btn-secondary w-full">
            <LogOut class="h-4 w-4" /> Keluar ({{ authState.user.name }})
          </button>
        </template>
        <template v-else>
          <RouterLink to="/masuk" @click="mobileOpen = false" class="btn-secondary flex-1">Masuk</RouterLink>
          <RouterLink to="/daftar" @click="mobileOpen = false" class="btn-primary flex-1">Daftar</RouterLink>
        </template>
      </div>
    </div>
  </header>
</template>

<script setup>
import { ref, computed } from 'vue';
import { useRouter } from 'vue-router';
import { Menu, X, LogOut, Sparkles, ChevronDown } from 'lucide-vue-next';
import { authState, loginAccount, logoutAccount, dashboardPathForRole } from '../stores/auth.js';

const router = useRouter();
const mobileOpen = ref(false);
const demoOpen = ref(false);

const demoAccounts = [
  { label: 'Pemilik: Nabila', sub: '2 hewan · vaksin H-1 & H-3', email: 'nabila@petcare.id', pass: 'petcare123', dot: 'bg-teal-500' },
  { label: 'Mitra: Bahari Vet', sub: 'Klinik Terverifikasi · Tegal Timur', email: 'klinik@petcare.id', pass: 'petcare123', dot: 'bg-emerald-500' },
  { label: 'Mitra: Paws & Bubbles', sub: 'Grooming · Tegal Barat', email: 'grooming@petcare.id', pass: 'petcare123', dot: 'bg-sky-500' },
  { label: 'Mitra: Paw Hotel Slawi', sub: 'Penitipan · 6 Kandang', email: 'hotel@petcare.id', pass: 'petcare123', dot: 'bg-indigo-500' },
  { label: 'Mitra: Satwa Margadana', sub: 'Status Menunggu Verifikasi', email: 'pending@petcare.id', pass: 'petcare123', dot: 'bg-amber-500' },
  { label: 'Admin Platform', sub: 'Verifikasi, Komisi & Cron', email: 'admin@petcare.id', pass: 'admin123', dot: 'bg-rose-500' }
];

const dashboardLabel = computed(() => {
  if (!authState.user) return 'Dasbor';
  if (authState.user.role === 'admin') return 'Panel Admin';
  if (authState.user.role === 'mitra') return 'Dasbor Mitra';
  return 'Dasbor Pemilik';
});

function roleLabel(role) {
  if (role === 'admin') return 'Admin Platform';
  if (role === 'mitra') return 'Mitra Layanan';
  return 'Pemilik Hewan';
}

async function quickLogin(acc) {
  demoOpen.value = false;
  mobileOpen.value = false;
  try {
    const user = await loginAccount(acc.email, acc.pass);
    router.push(dashboardPathForRole(user.role));
  } catch (err) {
    alert(err.message);
  }
}

function handleLogout() {
  logoutAccount();
  mobileOpen.value = false;
  router.push('/');
}
</script>
