import { computed, type ComputedRef, type Ref } from "vue";
import {
  products,
  loading,
  error,
  hasCatalogSnapshot,
  combosLoading,
  combosError,
  homeComboPurchaseReason,
} from "../stores/catalog";
import { discovery } from "../stores/discovery";
import { commerce } from "../stores/commerce";
import {
  shoppingForGroup,
  homeGroupPurchaseBasket,
  homeGroupObservations,
  groupCartLines,
  canShopForGroup,
} from "../stores/groupShopping";
import { recommendations, resolveRecent } from "../utils/recommendations";
import { comboDealsOf, maxComboSaving } from "../utils/promoSpotlight";
import { homeUnitDisplay, smallestHomeUnit } from "../utils/homeSaleUnit";
import { stockLimit } from "../utils/guestCart";
import { groupHomePurchasePlan } from "../utils/productPurchase";
import { discountPercent } from "../utils/discountPercent";
import {
  bestShelfPresentation,
  deepestDiscountFirst,
  newestFirst,
} from "../utils/homeShelfOrder";

export const HOME_SHELF_LIMIT = 6;
export const HOME_COMBO_LIMIT = 5;
export const HOME_DEALS_LIMIT = 6;

export type HomeProduct = (typeof products)[number];

export interface HomeShelf {
  id: string;
  mode: string;
  title: string;
  items: HomeProduct[];
  limit: number;
  kicker?: string;
}

export interface UseHomeShelvesOptions {
  v1Home: boolean;
  moodShownIds: Ref<string[]>;
  groupShownIds: Ref<string[]>;
  marketShownIds: Ref<readonly string[]>;
}

function isDiscounted(product: Pick<HomeProduct, "price" | "oldPrice">): boolean {
  return product.oldPrice != null && product.oldPrice > product.price;
}

export function useHomeShelves({
  v1Home,
  moodShownIds,
  groupShownIds,
  marketShownIds,
}: UseHomeShelvesOptions) {
  const recent = computed(() =>
    resolveRecent(products, discovery.viewed, "", HOME_SHELF_LIMIT),
  );
  const hasCatalogItems = computed(() => products.length > 0);
  const personalized = computed(
    () =>
      discovery.viewed.length > 0 ||
      commerce.wishlist.length > 0 ||
      commerce.cart.length > 0,
  );

  // Managed combo offers and ordinary SKUs use the same catalog API.
  const comboItems = computed(() =>
    products.filter((p) => p.category === "combo"),
  );

  const editorialShelves: ComputedRef<HomeShelf[]> = computed(() => {
    // Only remove duplicate IDs from products actually offered in the linked-market rail.
    const shownInMarket = v1Home ? new Set(marketShownIds.value) : null;
    const ordinary = products.filter(
      (p) => p.category !== "combo" && !shownInMarket?.has(p.id),
    );
    const deals = ordinary
      .filter(
        (p) =>
          (p.homeShelf === "sale" || p.homeShelf === undefined) &&
          isDiscounted(homeUnitDisplay(p)),
      )
      .sort((a, b) => deepestDiscountFirst(homeUnitDisplay(a), homeUnitDisplay(b)));
    const dealIds = new Set(deals.map((p) => p.id));
    const fresh = ordinary
      .filter((p) => p.homeShelf === "new" || (p.homeShelf === undefined && p.isNew))
      .filter((p) => !dealIds.has(p.id))
      .sort(newestFirst);
    const best = ordinary
      .filter((p) => p.homeShelf === "best" && !dealIds.has(p.id))
      .sort((a, b) => (a.bestSellerRank ?? Infinity) - (b.bestSellerRank ?? Infinity));

    return [
      { id: "new", mode: "new", title: "DOP New", items: fresh },
      { id: "sale", mode: "sale", title: "DOP Deals", items: deals },
      { id: "combo", mode: "combo", title: "DOP Combo", items: comboItems.value },
      { id: "best", mode: "best", title: "DOP Best Seller", items: best },
    ].map((shelf) => {
      const limit =
        shelf.id === "combo"
          ? HOME_COMBO_LIMIT
          : shelf.id === "sale"
            ? HOME_DEALS_LIMIT
            : HOME_SHELF_LIMIT;
      const items = shelf.items.slice(0, limit);
      // The API fills unused bestseller slots; the real salesRank is distinct
      // from the synthetic shelf rank. Label a mixed/default shelf as suggestions.
      const presentation = shelf.id === "best" ? bestShelfPresentation(items) : undefined;
      return { ...shelf, limit, items, ...(presentation ?? {}) };
    });
  });

  // Group suggestions are independently ranked from editorial + contextual
  // previews; personal suggestions can then exclude the actual result.
  const groupExcludeIds = computed(() => [
    ...new Set([
      ...editorialShelves.value.flatMap((shelf) => shelf.items.map((item) => item.id)),
      ...moodShownIds.value,
      ...marketShownIds.value,
    ]),
  ]);

  // Recommendations add something different rather than repeat the shelves above.
  const shelves: ComputedRef<HomeShelf[]> = computed(() => {
    if (!personalized.value) return editorialShelves.value;
    const items = recommendations(
      products.filter((p) => p.category !== "combo"),
      {
        mode: "personal",
        viewed: discovery.viewed,
        wishlist: commerce.wishlist,
        cart: commerce.cart,
        exclude: [...new Set([...groupExcludeIds.value, ...groupShownIds.value])],
        limit: HOME_SHELF_LIMIT,
      },
    );
    return items.length
      ? [
          ...editorialShelves.value,
          { id: "personal", mode: "all", title: "Gợi ý cho bạn", items, limit: HOME_SHELF_LIMIT },
        ]
      : editorialShelves.value;
  });

  const comboShelf = computed(() => shelves.value.find((shelf) => shelf.id === "combo"));
  const newShelf = computed(() => shelves.value.find((shelf) => shelf.id === "new"));
  const saleShelf = computed(() => shelves.value.find((shelf) => shelf.id === "sale"));
  const secondaryShelves = computed(() =>
    shelves.value.filter((shelf) => !["new", "sale", "combo"].includes(shelf.id)),
  );

  const comboReviewReason = computed(() =>
    !v1Home || combosLoading.value
      ? ""
      : combosError.value
        ? "Chưa cập nhật được thành phần combo"
        : comboShelf.value?.items.map(homeComboPurchaseReason).find(Boolean) || "",
  );

  // Same rounding as the card badge, and sold-out combos never drive the headline.
  const catalogHeadlineUnverified = computed(
    () => v1Home && (loading.value || !!error.value || !hasCatalogSnapshot.value),
  );

  function groupOfferCanAdd(product: HomeProduct): boolean {
    return (
      !v1Home ||
      !shoppingForGroup.value ||
      (canShopForGroup.value &&
        groupHomePurchasePlan(
          product,
          groupCartLines.value,
          homeGroupObservations.value,
          1,
          smallestHomeUnit(product),
          homeGroupPurchaseBasket.value,
        ).canAdd)
    );
  }

  const comboSaving = computed(() =>
    catalogHeadlineUnverified.value
      ? 0
      : maxComboSaving(
          comboDealsOf(
            v1Home
              ? (comboShelf.value?.items ?? []).filter(
                  (p) =>
                    !homeComboPurchaseReason(p) &&
                    stockLimit(p) > 0 &&
                    groupOfferCanAdd(p),
                )
              : products,
          ),
        ),
  );

  const comboHeadlineUnverified = computed(
    () =>
      v1Home &&
      (catalogHeadlineUnverified.value ||
        ((comboShelf.value?.items.length ?? 0) > 0 &&
          !comboShelf.value?.items.some((p) => !homeComboPurchaseReason(p)))),
  );

  const dealsShelf = computed(() => saleShelf.value?.items ?? []);

  const dealSaving = computed(() =>
    catalogHeadlineUnverified.value
      ? 0
      : Math.max(
          0,
          ...dealsShelf.value
            .filter(
              (p) =>
                !v1Home ||
                (p.partnerStore?.isOpenNow !== false &&
                  stockLimit(p, smallestHomeUnit(p)?.multiplier ?? 1) > 0 &&
                  groupOfferCanAdd(p)),
            )
            .map((p) => {
              const { price, oldPrice } = homeUnitDisplay(p);
              return discountPercent(price, oldPrice);
            }),
        ),
  );

  return {
    recent,
    hasCatalogItems,
    editorialShelves,
    groupExcludeIds,
    shelves,
    comboShelf,
    newShelf,
    saleShelf,
    secondaryShelves,
    comboReviewReason,
    catalogHeadlineUnverified,
    comboSaving,
    comboHeadlineUnverified,
    dealSaving,
  };
}
