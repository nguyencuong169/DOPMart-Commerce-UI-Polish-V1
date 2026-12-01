<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import { login } from "../auth";
const email = ref(""),
  password = ref(""),
  error = ref(""),
  busy = ref(false);
const router = useRouter();
async function submit() {
  busy.value = true;
  error.value = "";
  try {
    await login(email.value, password.value);
    await router.replace("/");
  } catch {
    error.value = "Không thể đăng nhập. Kiểm tra thông tin và kết nối API.";
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <main
    style="
      max-width: 420px;
      margin: 10vh auto;
      padding: 24px;
      background: white;
    "
  >
    <h1>DOP Mart Admin</h1>
    <form @submit.prevent="submit">
      <label
        >Email<input
          v-model="email"
          type="email"
          autocomplete="username"
          required /></label
      ><label
        >Mật khẩu<input
          v-model="password"
          type="password"
          autocomplete="current-password"
          required
      /></label>
      <p role="alert">{{ error }}</p>
      <button :disabled="busy">
        {{ busy ? "Đang đăng nhập" : "Đăng nhập" }}
      </button>
    </form>
  </main>
</template>
