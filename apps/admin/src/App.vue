<script setup lang="ts">import { useAdmin } from './store';
import router from './router';
import { staff, logout } from './auth';
import AdminShell from './components/common/AdminShell';

async function signOut() {
  try {
    await logout()
  } finally {
    await router.replace('/login')
  }
}
const catalog = useAdmin();
watch(
  () => staff.value?.id,
  v => {
    if (v) void catalog.load().catch(() => {})
    else {
      catalog.products = [];
      catalog.categories = [];
    }
  },
  { immediate: true }
)
</script></script><template><RouterView v-if="$route.path==='/login'"/><div v-else class="shell"><aside :class="{open}"><div class="brand">DOP<span> Mart</span><small>ADMIN CONSOLE</small></div><nav><RouterLink v-for="s in sections.filter(s=>canVisit(s.path))" :key="s.path" :to="s.path" @click="open=false">{{s.name}}</RouterLink></nav><p class="side-note">V19 RC5 · Admin Console</p></aside><main><header><button class="menu" @click="open=!open" aria-label="Menu">☰</button><strong>{{ $route.meta.title }}</strong><span class="tag">{{staff?.name}} · {{staff?.role}}</span><button @click="signOut">Đăng xuất</button></header><div class="body"><p v-if="catalog.error" role="alert">{{catalog.error}}</p><RouterView/></div></main></div></template>