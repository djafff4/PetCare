import { createRouter, createWebHistory } from 'vue-router';
import { authState, initAuth, dashboardPathForRole } from '../stores/auth.js';

import HomeView from '../views/HomeView.vue';
import SearchView from '../views/SearchView.vue';
import PartnerDetailView from '../views/PartnerDetailView.vue';
import AuthView from '../views/AuthView.vue';
import OwnerDashboardView from '../views/OwnerDashboardView.vue';
import PartnerDashboardView from '../views/PartnerDashboardView.vue';
import AdminDashboardView from '../views/AdminDashboardView.vue';
import ConfirmationView from '../views/ConfirmationView.vue';

const routes = [
  { path: '/', name: 'home', component: HomeView },
  { path: '/cari', name: 'search', component: SearchView },
  { path: '/mitra/:id', name: 'partner-detail', component: PartnerDetailView },
  { path: '/masuk', name: 'auth', component: AuthView },
  { path: '/daftar', name: 'register', component: AuthView, props: { initialMode: 'register' } },
  {
    path: '/dasbor-pemilik',
    name: 'owner-dashboard',
    component: OwnerDashboardView,
    meta: { requiresAuth: true, role: 'pemilik' }
  },
  {
    path: '/dasbor-mitra',
    name: 'partner-dashboard',
    component: PartnerDashboardView,
    meta: { requiresAuth: true, role: 'mitra' }
  },
  {
    path: '/admin',
    name: 'admin-dashboard',
    component: AdminDashboardView,
    meta: { requiresAuth: true, role: 'admin' }
  },
  { path: '/konfirmasi/:code', name: 'confirmation', component: ConfirmationView }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 };
  }
});

router.beforeEach(async (to) => {
  if (!authState.loaded) {
    await initAuth();
  }
  if (to.meta.requiresAuth) {
    if (!authState.user) {
      return { path: '/masuk', query: { redirect: to.fullPath } };
    }
    if (to.meta.role && authState.user.role !== to.meta.role) {
      return { path: dashboardPathForRole(authState.user.role) };
    }
  }
});

export default router;
