<script setup lang="ts">
import { ref, onMounted } from "vue";
import { adminRequest } from "../auth";
type Order = {
  id: string;
  status: string;
  total: number;
  recipient: string;
  address: string;
  phone: string;
  items: {
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number;
  }[];
};
const rows = ref<Order[]>([]),
  error = ref(""),
  busy = ref(false),
  detail = ref("");
const next: Record<string, string[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["shipping", "cancelled"],
  shipping: ["completed"],
};
async function load() {
  try {
    rows.value = await adminRequest<Order[]>("/orders");
    error.value = "";
  } catch (e) {
    error.value = String(e);
  }
}
async function change(id: string, status: string) {
  if (busy.value) return;
  if (status === "cancelled" && !confirm("Hủy đơn và hoàn tồn kho?")) return;
  busy.value = true;
  try {
    await adminRequest("/orders/" + encodeURIComponent(id), "PATCH", {
      status,
    });
    await load();
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
onMounted(load);
</script>
<template>
  <section>
    <h1>Đơn hàng</h1>
    <button @click="load">Làm mới</button>
    <p role="alert">{{ error }}</p>
    <div v-for="o in rows" :key="o.id" class="card">
      <h3>{{ o.id }} · {{ o.recipient }}</h3>
      <p>{{ o.status }} · {{ o.total.toLocaleString("vi-VN") }} đ</p>
      <button @click="detail = detail === o.id ? '' : o.id">Chi tiết</button
      ><button
        v-for="s in next[o.status] || []"
        :key="s"
        :disabled="busy"
        @click="change(o.id, s)"
      >
        {{ s }}
      </button>
      <div v-if="detail === o.id">
        <p>{{ o.address }} · {{ o.phone }}</p>
        <p v-for="i in o.items" :key="i.id">
          {{ i.productId }} × {{ i.quantity }} · {{ i.unitPrice }} đ
        </p>
      </div>
    </div>
  </section>
</template>
