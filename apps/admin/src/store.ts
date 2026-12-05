import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { validateProduct, type AdminProduct } from "./domain";
import { PRODUCTS } from "./mockData";
import { adminRequest } from "./auth";
type Row = Omit<AdminProduct, "stock"> & {
  inventory?: { quantity: number } | null;
};
export const useAdmin = defineStore("admin", () => {
  const products = ref<AdminProduct[]>(
    PRODUCTS.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      stock: p.stock ?? 45,
      target: 0,
      selling: true,
      sku: p.id,
      active: true,
      oldPrice: p.oldPrice ?? null,
      isNew: p.isNew ?? false,
      isFeatured: p.isFeatured ?? false,
      desc: p.desc,
      unit: p.unit,
      brand: p.brand,
      origin: p.origin,
      shelfLife: p.shelfLife,
      calories: p.calories,
      sugar: p.sugar,
      sodium: p.sodium,
      protein: p.protein,
      artType: p.artType,
      badge: p.badge,
    })),
  ),
    categories = ref<
      { id: string; name: string; icon?: string; sortOrder?: number }[]
    >([]),
    error = ref("");
  const lowStock = computed(
      () => products.value.filter((p) => p.stock < 10).length,
    ),
    activeCount = computed(() => products.value.filter((p) => p.active).length);
  async function load() {
    try {
      const [p, c] = await Promise.all([
        adminRequest<Row[]>("/products"),
        adminRequest<
          { id: string; name: string; icon?: string; sortOrder?: number }[]
        >("/categories"),
      ]);
      products.value = p.map((x) => ({
        ...x,
        stock: x.inventory?.quantity ?? PRODUCTS.find((mp) => mp.id === x.id)?.stock ?? 0,
      }));
      categories.value = c;
      error.value = "";
    } catch (e) {
      error.value = String(e);
      throw e;
    }
  }
  async function save(p: AdminProduct) {
    const e = validateProduct(p);
    if (e) throw Error(e);
    const exists = products.value.some((x) => x.id === p.id);
    const { stock, ...payload } = p;
    void stock;
    await adminRequest(
      "/products" + (exists ? "/" + encodeURIComponent(p.id) : ""),
      exists ? "PATCH" : "POST",
      payload,
    );
    await load();
  }
  async function remove(id: string) {
    await adminRequest("/products/" + encodeURIComponent(id), "DELETE");
    await load();
  }
  async function adjust(id: string, delta: number, reason: string) {
    await adminRequest(
      "/inventory/" + encodeURIComponent(id) + "/movements",
      "POST",
      { delta, reason },
    );
    await load();
  }
  return {
    products,
    categories,
    error,
    lowStock,
    activeCount,
    load,
    save,
    remove,
    adjust,
  };
});
