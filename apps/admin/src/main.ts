import { createApp } from 'vue';
import App from './App.vue';
import { router } from './router';
import './assets/styles/tokens.css';
import './assets/styles/receipt-base.css';
import './assets/styles/legacy-override.css';
import { createPinia } from 'pinia';
createApp(App).use(createPinia()).use(router).mount('#app');