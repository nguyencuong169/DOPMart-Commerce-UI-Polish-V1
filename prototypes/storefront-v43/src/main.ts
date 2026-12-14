import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './storefront/router'
import { useShellStore, useShoppingStore } from './stores/storefront'
import { startStorefront } from './storefront/controller.js'
import './styles/tokens.css'
import './storefront.css'

const pinia=createPinia()
const shell=useShellStore(pinia)
const shopping=useShoppingStore(pinia)
createApp(App,{chrome:shell.chrome}).use(pinia).use(router).mount('#app')
startStorefront(shell,shopping)
