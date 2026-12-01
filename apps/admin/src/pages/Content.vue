<script setup lang="ts">
import { ref, onMounted } from "vue";
import { adminRequest } from "../auth";
type Banner = {
  id: string;
  title: string;
  image: string;
  href: string;
  sortOrder: number;
  active: boolean;
};
const rows = ref<Banner[]>([]),
  draft = ref<Banner | null>(null),
  error = ref(""),
  busy = ref(false);
async function load() {
  try {
    rows.value = await adminRequest<Banner[]>("/banners");
  } catch (e) {
    error.value = String(e);
  }
}
function edit(b?: Banner) {
  error.value = "";
  draft.value = b
    ? { ...b }
    : {
        id: crypto.randomUUID(),
        title: "",
        image: "/assets/",
        href: "",
        sortOrder: 0,
        active: false,
      };
}
async function save() {
  if (!draft.value || busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    await adminRequest(
      "/banners/" + encodeURIComponent(draft.value.id),
      "PUT",
      draft.value,
    );
    draft.value = null;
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
  <div class="heading">
    <h1>Banner & Homepage</h1>
    <button class="primary" @click="edit()">+ Banner</button>
  </div>
  <p class="muted">
    Quản lý banner API. DOP New và Nổi bật được thiết lập tại Sản phẩm. Banner
    đang bật được tải trên Homepage khi mở trang.
  </p>
  <p v-if="error" role="alert">{{ error }}</p>
  <section v-if="draft" class="panel">
    <form class="wide-form" @submit.prevent="save">
      <label
        >Tiêu đề<input v-model="draft.title" required maxlength="200" /></label
      ><label
        >Ảnh nội bộ<input
          v-model="draft.image"
          required
          pattern="/assets/.*"
          maxlength="500" /></label
      ><label
        >Liên kết nội bộ<input v-model="draft.href" maxlength="500" /></label
      ><label
        >Thứ tự<input
          v-model.number="draft.sortOrder"
          type="number"
          min="0"
          max="100000"
          required /></label
      ><label><input type="checkbox" v-model="draft.active" /> Hiển thị</label
      ><button class="primary" :disabled="busy">Lưu</button
      ><button type="button" @click="draft = null">Hủy</button>
    </form>
  </section>
  <section class="panel table-wrap">
    <table>
      <thead>
        <tr>
          <th>Tiêu đề</th>
          <th>Ảnh</th>
          <th>Thứ tự</th>
          <th>Trạng thái</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="b in rows" :key="b.id">
          <td>{{ b.title }}</td>
          <td>{{ b.image }}</td>
          <td>{{ b.sortOrder }}</td>
          <td>{{ b.active ? "Hiện" : "Ẩn" }}</td>
          <td><button @click="edit(b)">Sửa</button></td>
        </tr>
        <tr v-if="!rows.length">
          <td colspan="5">Chưa có banner</td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
