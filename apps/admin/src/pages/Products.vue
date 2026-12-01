<script setup lang="ts">
import { ref, computed } from "vue";
import { staff } from "../auth";
import { useAdmin } from "../store";
import { money, type AdminProduct } from "../domain";
const s = useAdmin();
const canEdit = computed(() =>
  ["SUPER_ADMIN", "STORE_MANAGER", "PRODUCT_MANAGER"].includes(
    staff.value?.role || "",
  ),
);
const busy = ref(false);
const q = ref(""),
  cat = ref(""),
  error = ref("");
const draft = ref<AdminProduct | null>(null);
const rows = computed(() =>
  s.products.filter(
    (p) =>
      p.name.toLowerCase().includes(q.value.toLowerCase()) &&
      (!cat.value || p.category === cat.value),
  ),
);
function edit(p?: AdminProduct) {
  error.value = "";
  draft.value = p
    ? { ...p }
    : {
        id: crypto.randomUUID(),
        name: "",
        category: s.categories[0]?.id || "",
        price: 0,
        stock: 0,
        active: true,
        oldPrice: null,
        isNew: false,
        isFeatured: false,
        desc: "",
        unit: "",
        brand: "",
        origin: "",
        shelfLife: "",
        calories: "",
        sugar: "",
        sodium: "",
        protein: "",
        artType: "",
        badge: "",
      };
}
async function save() {
  if (!draft.value || busy.value) return;
  busy.value = true;
  try {
    await s.save(draft.value);
    draft.value = null;
  } catch (e) {
    error.value = String(e);
  } finally {
    busy.value = false;
  }
}
async function remove(p: AdminProduct) {
  if (confirm("Ngừng bán " + p.name + "?"))
    try {
      await s.remove(p.id);
    } catch (e) {
      error.value = String(e);
    }
}
</script>
<template>
  <div class="heading">
    <div>
      <h1>
        {{
          $route.path === "/inventory" ? "Quản lý tồn kho" : "Quản lý sản phẩm"
        }}
      </h1>
      <p class="muted">
        Dữ liệu PostgreSQL. Tồn kho điều chỉnh tại phân hệ kho.
      </p>
    </div>
    <button v-if="canEdit" class="primary" @click="edit()">
      + Thêm sản phẩm
    </button>
  </div>
  <section class="panel">
    <div class="filters">
      <input
        v-model="q"
        placeholder="Tìm sản phẩm"
        aria-label="Tìm sản phẩm"
      /><select v-model="cat" aria-label="Danh mục">
        <option value="">Tất cả danh mục</option>
        <option v-for="c in s.categories" :key="c.id" :value="c.id">
          {{ c.name }}
        </option>
      </select>
    </div>
    <p v-if="error && !draft" role="alert">{{ error }}</p>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Tên sản phẩm</th>
            <th>Giá bán</th>
            <th>Tồn kho</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.id">
            <td>{{ p.name }}</td>
            <td>{{ money(p.price) }}</td>
            <td>{{ p.stock }}</td>
            <td>{{ p.active ? "Đang bán" : "Ẩn" }}</td>
            <td>
              <button v-if="canEdit" @click="edit(p)">Sửa</button>
              <button v-if="canEdit" @click="remove(p)">Ngừng bán</button>
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td colspan="5">Không có sản phẩm</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
  <section v-if="draft" class="panel">
    <h2>Thông tin sản phẩm</h2>
    <form class="wide-form" @submit.prevent="save">
      <label>Tên<input v-model="draft.name" required /></label
      ><label
        >Danh mục<select v-model="draft.category">
          <option v-for="c in s.categories" :key="c.id" :value="c.id">
            {{ c.name }}
          </option>
        </select></label
      ><label
        >Giá<input
          v-model.number="draft.price"
          type="number"
          min="0"
          required /></label
      ><label
        >Giá gốc (để trống nếu không có)<input
          type="number"
          min="0"
          :value="draft.oldPrice ?? ''"
          @input="
            draft.oldPrice =
              ($event.target as HTMLInputElement).value === ''
                ? null
                : Number(($event.target as HTMLInputElement).value)
          " /></label
      ><label>Đơn vị<input v-model="draft.unit" maxlength="500" /></label
      ><label>Thương hiệu<input v-model="draft.brand" maxlength="500" /></label
      ><label>Xuất xứ<input v-model="draft.origin" maxlength="500" /></label
      ><label
        >Hạn sử dụng<input v-model="draft.shelfLife" maxlength="500" /></label
      ><label
        >Năng lượng<input v-model="draft.calories" maxlength="500" /></label
      ><label>Đường<input v-model="draft.sugar" maxlength="500" /></label
      ><label>Natri<input v-model="draft.sodium" maxlength="500" /></label
      ><label>Protein<input v-model="draft.protein" maxlength="500" /></label
      ><label>Mã artwork<input v-model="draft.artType" maxlength="500" /></label
      ><label
        >Nhãn hiển thị<input v-model="draft.badge" maxlength="500" /></label
      ><label class="full"
        >Mô tả<textarea v-model="draft.desc" maxlength="5000" rows="4" /></label
      ><label><input type="checkbox" v-model="draft.isNew" /> DOP New</label
      ><label
        ><input type="checkbox" v-model="draft.isFeatured" /> Nổi bật</label
      ><label
        >Tồn kho<input
          v-model.number="draft.stock"
          readonly
          type="number"
          min="0"
          required /></label
      ><label><input v-model="draft.active" type="checkbox" /> Đang bán</label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button class="primary" :disabled="busy">Lưu</button>
      <button type="button" @click="draft = null">Hủy</button>
    </form>
  </section>
</template>
