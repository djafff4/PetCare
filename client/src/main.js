import { createApp } from 'vue';
import App from './App.vue';
import router from './router/index.js';
import { initAuth } from './stores/auth.js';
import './style.css';

initAuth().finally(() => {
  createApp(App).use(router).mount('#app');
});
