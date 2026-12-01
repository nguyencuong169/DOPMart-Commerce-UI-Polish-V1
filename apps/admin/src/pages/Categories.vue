<script setup lang="ts">
import { ref } from "vue";
import { useAdmin } from "../store";
import { adminRequest } from "../auth";
const s = useAdmin(),
  id = ref(""),
  name = ref(""),
  icon = ref(""),
  sortOrder = ref(0),
  editing = ref(false),
  error = ref("");
async function save() {
  try {
    await adminRequest(
      "/categories" + (editing.value ? "/" + encodeURIComponent(id.value) : ""),
      editing.value ? "PATCH" : "POST",
      {
        id: id.value,
        name: name.value,
        icon: icon.value,
        sortOrder: sortOrder.value,
      },
    );
    await s.load();
    id.value = "";
    name.value = "";
    icon.value = "";
    sortOrder.value = 0;
    editing.value = false;
    error.value = "";
  } catch (e) {
    error.value = String(e);
  }
}
async function remove(key: string) {
  if (!confirm("Xóa danh mục?")) return;
  try {
    await adminRequest("/categories/" + encodeURIComponent(key), "DELETE");
    await s.load();
  } catch (e) {
    error.value = String(e);
  }
}
</script>
<template>
  <h1>Danh mục sản phẩm</h1>
  <section class="panel">
    <form @submit.prevent="save">
      <label>Mã<input v-model="id" :readonly="editing" required /></label
      ><label>Tên<input v-model="name" required /></label
      ><label>Icon<input v-model="icon" maxlength="100" /></label
      ><label
        >Thứ tự<input
          v-model.number="sortOrder"
          type="number"
          min="0"
          max="100000"
          required /></label
      ><button class="primary">Lưu</button
      ><button
        type="button"
        @click="
          id = '';
          name = '';
          icon = '';
          sortOrder = 0;
          editing = false;
        "
      >
        Hủy
      </button>
    </form>
    <p role="alert">{{ error }}</p>
  </section>
  <section class="panel table-wrap">
    <table>
      <thead>
        <tr>
          <th>Mã</th>
          <th>Danh mục</th>
          <th>Icon / Thứ tự</th>
          <th>Số sản phẩm</th>
          <th>Thao tác</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="c in s.categories" :key="c.id">
          <td>{{ c.id }}</td>
          <td>{{ c.name }}</td>
          <td>{{ c.icon }} / {{ c.sortOrder }}</td>
          <td>{{ s.products.filter((p) => p.category === c.id).length }}</td>
          <td>
            <button
              @click="
                id = c.id;
                name = c.name;
                icon = c.icon ?? '';
                sortOrder = c.sortOrder ?? 0;
                editing = true;
              "
            >
              Sửa</button
            ><button @click="remove(c.id)">Xóa</button>
          </td>
        </tr>
      </tbody>
    </table>
  </section>
</template>
