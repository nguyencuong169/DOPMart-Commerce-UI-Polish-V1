import { defineStore } from "pinia";
import { ref, computed, watch } from "vue";
import { validateProduct, type AdminProduct } from "./domain";
import { adminRequest, staff } from "./auth";
import { productSavePayload, type ProductSaveOptions } from "./utils/productSavePayload";
import { promotionTerms } from "./utils/promotionEdit";
import { recordProductImageReplacement } from "../../product-image-revision";
import type {
  PartnerStoreAdmin,
  PartnerStoreStatus,
  PartnerStoreUpsert,
  Promotion,
  PromotionUpsert,
} from "./types/admin";

type Row = Omit<AdminProduct, "stock"> & {
  inventory?: { quantity: number; reservedQuantity?: number } | null;
};

export type ComboItem = {
  productId: string;
  qty: number;
  discountPct?: number | null;
};

export type Combo = {
  id: string;
  code: string;
  name: string;
  desc?: string;
  status: string;
  comboPrice: number;
  discountPct: number;
  quantityLimit: number;
  quantitySold: number;
  quantityRemaining: number;
  startDate?: string;
  endDate?: string;
  dailyHours?: string;
  isActive: boolean;
  items: { productId: string; qty: number; discountPct?: number | null }[];
  itemsResolved: any[];
  totalRetail: number;
  totalDiscount: number;
  savePct: number;
  availableSets: number;
  availabilityReason?: 'paused'|'scheduled'|'invalid'|'limit'|'stock'|'available';
  createdAt: string;
};

export const useAdmin = defineStore("admin", () => {
  const products = ref<AdminProduct[]>([]),
   categories = ref<
      { id: string; name: string; icon?: string; sortOrder?: number }[]
    >([]),
    combos = ref<Combo[]>([]),
    comboError = ref(""),
    promotions = ref<Promotion[]>([]),
    promotionError = ref(""),
    partnerStores = ref<PartnerStoreAdmin[]>([]),
    partnerStoreError = ref(""),
    error = ref("");

  const lowStock = computed(() => products.value.filter((p) => p.active && p.stock < p.target).length),
    activeCount = computed(() => products.value.filter((p) => p.active).length);

  function reset() {
    products.value = [];
    categories.value = [];
    combos.value = [];
    comboError.value = "";
    promotions.value = [];
    promotionError.value = "";
    partnerStores.value = [];
    partnerStoreError.value = "";
    error.value = "";
  }

  watch([() => staff.value?.id, () => staff.value?.role], reset, { flush: "sync" });

  async function load(options?: { skipPartnerStores?: boolean }) {
    try {
      const [p, c, ps] = await Promise.all([
        adminRequest<Row[]>("/products"),
        adminRequest<
          { id: string; name: string; icon?: string; sortOrder?: number }[]
        >("/categories"),
        options?.skipPartnerStores
          ? Promise.resolve(null)
          : adminRequest<PartnerStoreAdmin[]>("/partner-stores").catch(() => null),
      ]);
      products.value = p.map((x) => {
        const stock = x.inventory?.quantity ?? 0;
        const reservedQuantity = x.inventory?.reservedQuantity ?? 0;
        return {
          ...x,
          stock,
          reservedQuantity,
          availableStock: Math.max(0, stock - reservedQuantity),
          costPrice: x.costPrice ?? 0,
          costKnown: x.costKnown ?? false,
          sku: x.id,
          selling: x.active,
          target: x.target > 0 ? x.target : 10,
          partnerStoreId: x.partnerStoreId ?? null,
          partnerStore: x.partnerStore ?? null,
        };
      });
      categories.value = c;
      if (ps) {
        partnerStores.value = ps;
        partnerStoreError.value = "";
      }
      error.value = "";
    } catch (e) {
      error.value = String(e);
      throw e;
    }
  }

  async function loadPartnerStores() {
    try {
      const data = await adminRequest<PartnerStoreAdmin[]>("/partner-stores");
      partnerStores.value = data;
      partnerStoreError.value = "";
      return data;
    } catch (e) {
      partnerStoreError.value = e instanceof Error ? e.message : String(e);
      throw e;
    }
  }

  async function createPartnerStore(payload: PartnerStoreUpsert) {
    const created = await adminRequest<PartnerStoreAdmin>("/partner-stores", "POST", payload);
    partnerStores.value = [...partnerStores.value, created].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "vi"),
    );
    return created;
  }

  async function updatePartnerStore(id: string, payload: Partial<PartnerStoreUpsert>) {
    const updated = await adminRequest<PartnerStoreAdmin>(
      "/partner-stores/" + encodeURIComponent(id),
      "PATCH",
      payload,
    );
    const idx = partnerStores.value.findIndex((item) => item.id === id);
    if (idx >= 0) partnerStores.value[idx] = updated;
    else partnerStores.value.push(updated);
    partnerStores.value = [...partnerStores.value].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "vi"),
    );
    return updated;
  }

  async function updatePartnerStoreStatus(
    id: string,
    status: PartnerStoreStatus,
    expectedStatus?: PartnerStoreStatus,
  ) {
    const updated = await adminRequest<PartnerStoreAdmin>(
      "/partner-stores/" + encodeURIComponent(id) + "/status",
      "PATCH",
      { status, expectedStatus },
    );
    const idx = partnerStores.value.findIndex((item) => item.id === id);
    if (idx >= 0) partnerStores.value[idx] = updated;
    return updated;
  }

  async function deletePartnerStore(id: string) {
    await adminRequest("/partner-stores/" + encodeURIComponent(id), "DELETE");
    partnerStores.value = partnerStores.value.filter((item) => item.id !== id);
  }

  async function loadCombos() {
    try {
      const data = await adminRequest<any[]>("/combos");
      combos.value = data;
      comboError.value = "";
    } catch (e) {
      comboError.value = String(e);
      throw e;
    }
  }

  async function loadPromotions() {
    try {
      const data = await adminRequest<Promotion[]>("/promotions");
      promotions.value = data;
      promotionError.value = "";
    } catch (e) {
      promotionError.value = String(e);
      throw e;
    }
  }

  async function createPromotion(code: string, terms: PromotionUpsert) {
    const created = await adminRequest<Promotion>("/promotions", "POST", { code, ...terms });
    promotions.value = [{ ...created, usedCount: 0 }, ...promotions.value.filter(p => p.id !== created.id)];
  }
  async function updatePromotion(current: Promotion, changes: Partial<PromotionUpsert>) {
    const res = await adminRequest<Promotion>(`/promotions/${encodeURIComponent(current.code)}`, "PATCH", {
      id: current.id, expected: promotionTerms(current), changes,
    });
    const idx = promotions.value.findIndex((p) => p.id === res.id);
    if (idx >= 0) promotions.value[idx] = { ...promotions.value[idx], ...res };
    return res;
  }

  async function saveCombo(data: {
    code?: string;
    name: string;
    desc?: string;
    items: ComboItem[];
    comboPrice: number;
    discountPct?: number;
    quantityLimit?: number;
    startDate?: string;
    endDate?: string;
    dailyHours?: string;
    status?: string;
  }) {
    const res = await adminRequest<Combo>("/combos", "POST", data);
    combos.value.unshift(res);
    return res;
  }

  async function updateCombo(id: string, data: Partial<Combo>) {
    const res = await adminRequest<Combo>(`/combos/${encodeURIComponent(id)}`, "PUT", data);
    const idx = combos.value.findIndex((c) => c.id === id);
    if (idx >= 0) combos.value[idx] = res;
    return res;
  }

  async function updateComboSellingStatus(id: string, status: 'active' | 'paused') {
    const res = await adminRequest<Combo>(`/combos/${encodeURIComponent(id)}/selling-status`, "PATCH", { status });
    const idx = combos.value.findIndex((combo) => combo.id === id);
    if (idx >= 0) combos.value[idx] = res;
    return res;
  }

  async function removeCombo(id: string) {
    await adminRequest(`/combos/${encodeURIComponent(id)}`, "DELETE");
    combos.value = combos.value.filter((c) => c.id !== id);
  }

  async function save(p: AdminProduct, mode?: "create" | "update", imageFile?: File | null, clearImage = false, options?: ProductSaveOptions) {
    const e = validateProduct(p);
    if (e) throw Error(e);
    const exists = mode ? mode === "update" : products.value.some((x) => x.id === p.id);
    const payload = productSavePayload(p, exists ? "update" : "create", options);
    const saved = await adminRequest<Row>("/products" + (exists ? "/" + encodeURIComponent(p.id) : ""), exists ? "PATCH" : "POST", payload);
    try {
      if (imageFile) {
        const form = new FormData();
        form.append("file", imageFile);
        const uploaded = await adminRequest<{imagePath:string}>("/products/" + encodeURIComponent(saved.id) + "/images", "POST", form);
        recordProductImageReplacement(uploaded?.imagePath);
      } else if (clearImage && exists) {
        await adminRequest("/products/" + encodeURIComponent(saved.id) + "/images", "DELETE");
      }
    } catch (error) {
      // Metadata creation already committed. Preserve the generated ID so retry edits
      // the same SKU instead of creating a duplicate after an upload failure.
      const failure = new Error(error instanceof Error ? error.message : String(error)) as Error & { savedProductId: string };
      failure.savedProductId = saved.id;
      throw failure;
    }
    // A successful mutation must not be reported as failed just because refresh failed.
    if (!options?.deferReload) await load().catch(() => undefined);
    return saved;
  }
  async function importProductRow(
    product: AdminProduct, mode: "create" | "update", fileHash: string, row: number, keepTarget: boolean,
  ) {
    const result = await adminRequest<{ id: string; replayed: boolean }>(
      "/products/import-row", "POST", {
        fileHash, row, mode,
        product: productSavePayload(product, mode, { keepTarget, saleUnitWrite: mode === "update" ? "base-only" : undefined }),
      }, AbortSignal.timeout(20000),
    );
    if (!result || typeof result.id !== "string" || !result.id || typeof result.replayed !== "boolean")
      throw new Error("Chưa nhận được xác nhận lưu từ API.");
    return result;
  }

  async function remove(id: string) {
    await adminRequest("/products/" + encodeURIComponent(id), "DELETE");
    products.value = products.value.map(product =>
      product.id === id ? { ...product, active: false, selling: false } : product,
    );
    await load().catch(() => undefined);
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
    combos,
    comboError,
    promotions,
    promotionError,
    partnerStores,
    partnerStoreError,
    error,
    lowStock,
    activeCount,
    reset,
    load,
    loadPartnerStores,
    createPartnerStore,
    updatePartnerStore,
    updatePartnerStoreStatus,
    deletePartnerStore,
    loadCombos,
    loadPromotions,
    saveCombo,
    updateCombo,
    updateComboSellingStatus,
    createPromotion,
    updatePromotion,
    removeCombo,
    save,
    importProductRow,
    remove,
    adjust,
  };
});
