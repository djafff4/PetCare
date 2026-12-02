<template>
  <div class="mx-auto max-w-xl px-4 py-10 sm:px-6">
    <div class="card-surface p-6 sm:p-8">
      <!-- Mode Switcher -->
      <div class="grid grid-cols-2 rounded-xl bg-stone-100 p-1 mb-6">
        <button
          type="button"
          @click="mode = 'login'; errorMsg = ''"
          class="rounded-lg py-2 text-sm font-bold transition cursor-pointer"
          :class="mode === 'login' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500 hover:text-stone-800'"
        >
          Masuk Akun
        </button>
        <button
          type="button"
          @click="mode = 'register'; errorMsg = ''"
          class="rounded-lg py-2 text-sm font-bold transition cursor-pointer"
          :class="mode === 'register' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-500 hover:text-stone-800'"
        >
          Daftar Baru
        </button>
      </div>

      <!-- LOGIN FORM -->
      <form v-if="mode === 'login'" @submit.prevent="submitLogin" class="space-y-4">
        <div>
          <h1 class="text-xl font-extrabold text-stone-900">Selamat datang kembali</h1>
          <p class="text-sm text-stone-500">Masuk ke dasbor Pemilik Hewan, Mitra, atau Admin.</p>
        </div>

        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Email</label>
          <input v-model="loginForm.email" type="email" required placeholder="nama@email.com" class="input-field" />
        </div>
        <div>
          <label class="block text-xs font-semibold text-stone-600 mb-1">Kata Sandi</label>
          <input v-model="loginForm.password" type="password" required placeholder="••••••" class="input-field" />
        </div>

        <p v-if="errorMsg" class="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {{ errorMsg }}
        </p>

        <button type="submit" :disabled="submitting" class="btn-primary w-full py-3">
          {{ submitting ? 'Memproses...' : 'Masuk' }}
        </button>

        <div class="border-t border-stone-200 pt-4">
          <p class="text-xs font-semibold text-stone-500 mb-2">Atau isi cepat akun uji coba:</p>
          <div class="grid grid-cols-3 gap-2 text-xs">
            <button type="button" @click="fillDemo('nabila@petcare.id', 'petcare123')" class="btn-secondary !py-1.5 !px-2 text-xs">
              Pemilik
            </button>
            <button type="button" @click="fillDemo('klinik@petcare.id', 'petcare123')" class="btn-secondary !py-1.5 !px-2 text-xs">
              Mitra Klinik
            </button>
            <button type="button" @click="fillDemo('admin@petcare.id', 'admin123')" class="btn-secondary !py-1.5 !px-2 text-xs">
              Admin
            </button>
          </div>
        </div>
      </form>

      <!-- REGISTER FORM (F-01, F-02, F-16) -->
      <form v-else @submit.prevent="submitRegister" class="space-y-4">
        <div>
          <h1 class="text-xl font-extrabold text-stone-900">Buat Akun PetCare Connect</h1>
          <p class="text-sm text-stone-500">Pilih peran akun Anda terlebih dahulu.</p>
        </div>

        <!-- Role Selector -->
        <div class="grid grid-cols-2 gap-3">
          <button
            type="button"
            @click="regForm.role = 'pemilik'"
            class="rounded-xl border p-3 text-left transition cursor-pointer"
            :class="regForm.role === 'pemilik' ? 'border-teal-600 bg-teal-50/70' : 'border-stone-200 hover:border-stone-300'"
          >
            <p class="text-sm font-bold text-stone-900">Pemilik Hewan</p>
            <p class="text-[11px] text-stone-500 mt-0.5">Gratis · Reservasi &amp; pengingat vaksin</p>
          </button>
          <button
            type="button"
            @click="regForm.role = 'mitra'"
            class="rounded-xl border p-3 text-left transition cursor-pointer"
            :class="regForm.role === 'mitra' ? 'border-teal-600 bg-teal-50/70' : 'border-stone-200 hover:border-stone-300'"
          >
            <p class="text-sm font-bold text-stone-900">Mitra Layanan</p>
            <p class="text-[11px] text-stone-500 mt-0.5">Uji coba 30 hari gratis</p>
          </button>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Nama Lengkap *</label>
            <input v-model="regForm.name" type="text" required placeholder="Nama Anda" class="input-field" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Nomor WhatsApp *</label>
            <input v-model="regForm.whatsapp" type="text" required placeholder="62857xxxxxxxx" class="input-field" />
          </div>
        </div>

        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Email *</label>
            <input v-model="regForm.email" type="email" required placeholder="email@anda.com" class="input-field" />
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Kata Sandi (min. 6) *</label>
            <input v-model="regForm.password" type="password" required minlength="6" placeholder="Min. 6 karakter" class="input-field" />
          </div>
        </div>

        <!-- Partner-Specific Fields -->
        <div v-if="regForm.role === 'mitra'" class="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
          <p class="text-xs font-bold uppercase tracking-wider text-teal-800">Informasi Usaha Mitra</p>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Nama Klinik / Grooming / Penitipan *</label>
            <input v-model="regForm.businessName" type="text" required placeholder="Contoh: Klinik Hewan Slawi Sehat" class="input-field" />
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Jenis Layanan *</label>
              <select v-model="regForm.category" class="input-field">
                <option value="klinik">Dokter Hewan &amp; Klinik</option>
                <option value="grooming">Jasa Grooming</option>
                <option value="penitipan">Penitipan Hewan</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Wilayah Tegal *</label>
              <select v-model="regForm.area" class="input-field">
                <option v-for="a in areas" :key="a" :value="a">{{ a }}</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Alamat Lengkap *</label>
            <input v-model="regForm.address" type="text" required placeholder="Jl. ..." class="input-field" />
          </div>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label class="block text-xs font-semibold text-stone-600 mb-1">Jam Operasional</label>
              <input v-model="regForm.operatingHours" type="text" placeholder="08:00 - 18:00 WIB" class="input-field" />
            </div>
            <div v-if="regForm.category === 'penitipan'">
              <label class="block text-xs font-semibold text-stone-600 mb-1">Kapasitas Kandang</label>
              <input v-model.number="regForm.kennelCapacity" type="number" min="1" class="input-field" />
            </div>
            <div v-else>
              <label class="block text-xs font-semibold text-stone-600 mb-1">No. SIP / NIB (Opsional sekarang)</label>
              <input v-model="regForm.licenseNumber" type="text" placeholder="SIP-DRH / NIB..." class="input-field" />
            </div>
          </div>
          <div>
            <label class="block text-xs font-semibold text-stone-600 mb-1">Kode Rujukan Mitra (Opsional · Program F-16)</label>
            <input
              v-model="regForm.referralCode"
              type="text"
              placeholder="Contoh: BAHARI-VET01 (mitra pengajak dapat 1 bulan gratis)"
              class="input-field"
            />
          </div>
          <p class="text-[11px] text-teal-800">
            Catatan: Setelah mendaftar, unggah dokumen izin praktik di Dasbor Mitra. Layanan baru tampil di pencarian setelah diverifikasi Admin.
          </p>
        </div>

        <!-- F-02 Mandatory Explicit Privacy Consent (UU No. 27 Tahun 2022) -->
        <div class="rounded-xl border border-stone-200 bg-stone-50 p-3.5">
          <label class="flex items-start gap-2.5 cursor-pointer">
            <input type="checkbox" v-model="regForm.privacyConsent" class="mt-0.5 h-4 w-4 accent-teal-600" />
            <span class="text-xs text-stone-700 leading-relaxed">
              Saya secara eksplisit menyetujui penyimpanan dan pemrosesan nama, nomor WhatsApp, serta data hewan
              peliharaan sesuai
              <button type="button" @click="privacyOpen = true" class="font-bold text-teal-700 underline cursor-pointer">
                Kebijakan Privasi (UU PDP No. 27 Tahun 2022)
              </button>.
              Data tidak akan disimpan tanpa persetujuan ini.
            </span>
          </label>
        </div>

        <p v-if="errorMsg" class="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {{ errorMsg }}
        </p>

        <button type="submit" :disabled="submitting" class="btn-primary w-full py-3">
          {{ submitting ? 'Mendaftarkan Akun...' : regForm.role === 'mitra' ? 'Daftar Mitra (Uji Coba 30 Hari)' : 'Daftar Sekarang' }}
        </button>
      </form>
    </div>

    <PrivacyModal :open="privacyOpen" @close="privacyOpen = false" />
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { loginAccount, registerAccount, dashboardPathForRole } from '../stores/auth.js';
import PrivacyModal from '../components/PrivacyModal.vue';

const props = defineProps({
  initialMode: { type: String, default: 'login' }
});

const route = useRoute();
const router = useRouter();
const mode = ref(route.path === '/daftar' ? 'register' : props.initialMode);
const privacyOpen = ref(false);
const submitting = ref(false);
const errorMsg = ref('');

const areas = ['Tegal Barat', 'Tegal Timur', 'Tegal Selatan', 'Margadana', 'Slawi & Kab. Tegal'];

const loginForm = ref({ email: '', password: '' });
const regForm = ref({
  role: route.query.role === 'mitra' ? 'mitra' : 'pemilik',
  name: '',
  email: '',
  password: '',
  whatsapp: '',
  privacyConsent: false,
  businessName: '',
  category: 'klinik',
  area: 'Tegal Timur',
  address: '',
  operatingHours: '08:00 - 18:00 WIB',
  kennelCapacity: 5,
  licenseNumber: '',
  referralCode: ''
});

function fillDemo(email, password) {
  loginForm.value.email = email;
  loginForm.value.password = password;
}

async function submitLogin() {
  errorMsg.value = '';
  submitting.value = true;
  try {
    const user = await loginAccount(loginForm.value.email, loginForm.value.password);
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : dashboardPathForRole(user.role);
    router.push(redirect);
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    submitting.value = false;
  }
}

async function submitRegister() {
  errorMsg.value = '';
  if (!regForm.value.privacyConsent) {
    errorMsg.value =
      'Anda wajib mencentang persetujuan data pribadi (UU No. 27 Tahun 2022) sebelum data dapat disimpan.';
    return;
  }
  submitting.value = true;
  try {
    const res = await registerAccount(regForm.value);
    router.push(dashboardPathForRole(res.user.role));
  } catch (err) {
    errorMsg.value = err.message;
  } finally {
    submitting.value = false;
  }
}
</script>
