# Graph Report - storefront  (2026-12-13)

## Corpus Check
- 188 files · ~52,330 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 22 file(s) not represented in the graph (top: .css 17, (none) 3, .example 1)

## Summary
- 1216 nodes · 2627 edges · 77 communities (65 shown, 12 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 73 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1518f399`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- CheckoutPage.vue
- SiteHeader.vue
- AccountPage.vue
- ProductDetailPage.vue
- GroupOrderPage.vue
- DefaultLayout.vue
- @playwright/test
- LoginPage.vue
- DopSelect.vue
- storefront.ts
- CartPage.vue
- HeroBanner.vue
- groupShopping.ts
- OrdersPage.vue
- customer.ts
- types/index.ts
- CatalogPage.vue
- components.json
- package.json
- router/index.ts
- DealsPage.vue
- QuickPurchaseDialog.vue
- Toast.vue
- vitest
- ProductCard.vue
- @lucide/vue
- customerOrders.ts
- catalogNavigation.ts
- stores/catalog.ts
- home.ts
- dependencies
- recommendations
- auth.ts
- CatalogProductArtwork.vue
- PromoBanner.vue
- CheckoutVoucher.vue
- PromoCarousel.vue
- commerce.ts
- AccountModal.vue
- HomePage.vue
- productArtwork.ts
- services/catalog.ts
- compilerOptions
- vite.config.ts
- CartModal.vue
- HorizontalCarousel.vue
- cartTotals.ts
- deals.ts
- orders.ts
- vue
- heroArtwork.ts
- CartListContent.vue
- CategoryBar.vue
- comboComponents.ts
- CouponModalContent.vue
- EditProfileModalContent.vue
- warmNext
- loadGroup
- scripts
- AddressModalContent.vue
- optimize-artwork.py
- commercePalette.test.ts
- normalizeSearch
- createHeroAutoplay
- DOP Mart Storefront
- actions
- MemberModalContent.vue
- startStream
- BaseInput.vue
- CheckboxToggle.vue

## God Nodes (most connected - your core abstractions)
1. `vue` - 63 edges
2. `@lucide/vue` - 34 edges
3. `@playwright/test` - 34 edges
4. `vitest` - 32 edges
5. `actions` - 29 edges
6. `vue-router` - 26 edges
7. `Product` - 26 edges
8. `loadProducts()` - 25 edges
9. `formatMoney()` - 21 edges
10. `products` - 20 edges

## Surprising Connections (you probably didn't know these)
- `onChange()` --calls--> `changeCart()`  [EXTRACTED]
  apps/storefront/src/components/CartModal.vue → apps/storefront/src/runtime/storefront.ts
- `description()` --calls--> `formatMoney()`  [EXTRACTED]
  apps/storefront/src/components/common/CheckoutVoucher.vue → apps/storefront/src/utils/formatMoney.ts
- `restoreGroup()` --indirect_call--> `key()`  [INFERRED]
  apps/storefront/src/stores/groupShopping.ts → apps/storefront/src/components/common/DopSelect.vue
- `save()` --indirect_call--> `key()`  [INFERRED]
  apps/storefront/src/stores/groupShopping.ts → apps/storefront/src/components/common/DopSelect.vue
- `source` --calls--> `resolveProductImageUrl()`  [EXTRACTED]
  apps/storefront/src/components/common/ProductArtworkImage.vue → apps/storefront/src/utils/productArtwork.ts

## Import Cycles
- 2-file cycle: `apps/storefront/src/services/customer.ts -> apps/storefront/src/stores/auth.ts -> apps/storefront/src/services/customer.ts`

## Communities (77 total, 12 thin omitted)

### Community 0 - "CheckoutPage.vue"
Cohesion: 0.05
Nodes (55): RFC-4122, addressFailure, addressId, appliedCode, applyVoucher(), applyVoucherFromKeyboard(), canOrder, deliveryProgress (+47 more)

### Community 1 - "SiteHeader.vue"
Cohesion: 0.07
Nodes (43): accountActive, accountLabel, cartActive, clearHistory(), closeMobileSearch(), focused, handleDocumentPointerDown(), headerEl (+35 more)

### Community 2 - "AccountPage.vue"
Cohesion: 0.05
Nodes (39): address, addressError, addressLoading, bulkBusy, bulkMessage, busy, closeAddress(), confirmDelete (+31 more)

### Community 3 - "ProductDetailPage.vue"
Cohesion: 0.05
Nodes (34): activeTab, busy, cat, closeZoom(), comboArt, comboContentsLoading, comboLines, comboNavigation (+26 more)

### Community 4 - "GroupOrderPage.vue"
Cohesion: 0.05
Nodes (36): busy, canEdit, checkoutKey, code, delivery, eligibleProducts, failure, fulfillmentLabels (+28 more)

### Community 5 - "DefaultLayout.vue"
Cohesion: 0.09
Nodes (30): categoryLinks, closeButton, drawer, onKeydown(), openAbout(), route, syncViewport(), utilityLinks (+22 more)

### Community 7 - "LoginPage.vue"
Cohesion: 0.08
Nodes (28): contact, failure, finishLogin(), isReg, name, password, purchaseLogin, redirectPath (+20 more)

### Community 8 - "DopSelect.vue"
Cohesion: 0.08
Nodes (26): alignRight, choose(), close(), emit, focusOption(), index, key(), list (+18 more)

### Community 9 - "storefront.ts"
Cohesion: 0.14
Nodes (28): primary(), refreshWishes(), addToCart(), changeCart(), claimGuestCart(), clearRemoteCart(), initializeStorefront(), openCatalogCategory() (+20 more)

### Community 10 - "CartPage.vue"
Cohesion: 0.07
Nodes (25): allChecked, budget, budgetOptions, busy, comboOffers, enriched, groupBusy, groupDuration (+17 more)

### Community 11 - "HeroBanner.vue"
Cohesion: 0.07
Nodes (18): compactArtwork, condensationDrops, hero, icePieces, index, inView, motionPaused, noodlePieces (+10 more)

### Community 12 - "groupShopping.ts"
Cohesion: 0.15
Nodes (26): history, labels, loading, activeGroup, addGroupProduct(), canAddGroup(), finished(), forgetGroup() (+18 more)

### Community 13 - "OrdersPage.vue"
Cohesion: 0.08
Nodes (19): excluded, expanded, items, justCreated, page, pages, rebuyId, rebuying (+11 more)

### Community 14 - "customer.ts"
Cohesion: 0.11
Nodes (21): links, nav, props, items, route, logout(), base, clearCustomerSessionState() (+13 more)

### Community 15 - "types/index.ts"
Cohesion: 0.16
Nodes (15): plan, bundle, companion, plan, CartItem, Product, ProductUnit, ProductVariantSibling (+7 more)

### Community 16 - "CatalogPage.vue"
Cohesion: 0.10
Nodes (22): activeFilterCount, approximate, brandSelectOptions, category(), changeFilter(), clearFilters(), end, filter() (+14 more)

### Community 17 - "components.json"
Cohesion: 0.09
Nodes (22): aliases, components, composables, lib, ui, utils, font, iconLibrary (+14 more)

### Community 18 - "package.json"
Cohesion: 0.12
Nodes (21): devDependencies, autoprefixer@^10.7.1, @playwright/test@^1.51.0, postcss@^8.5.34, shadcn-vue@^2.9.0, tailwindcss@^4.3.5, tailwindcss-animate@^1.0.7, typescript@~5.7.0 (+13 more)

### Community 19 - "router/index.ts"
Cohesion: 0.12
Nodes (14): app, pinia, AccountPage(), CartPage(), CatalogPage(), CheckoutPage(), GroupOrderPage(), HomePage() (+6 more)

### Community 20 - "DealsPage.vue"
Cohesion: 0.13
Nodes (13): emit, VoucherItem, discount, priceSelectOptions, comboDeals, loadVouchers(), voucherError, vouchers (+5 more)

### Community 21 - "QuickPurchaseDialog.vue"
Cohesion: 0.12
Nodes (17): change(), emit, props, backdrop(), busy, close(), components, dialog (+9 more)

### Community 22 - "Toast.vue"
Cohesion: 0.21
Nodes (17): actionLabel, close(), onFocusIn(), onFocusOut(), onVisibility(), target, toast, dismissFeedback() (+9 more)

### Community 23 - "vitest"
Cohesion: 0.14
Nodes (11): vitest, validateProducts(), DEFAULT_ADDRESSES, DEFAULT_ORDERS, DEFAULT_USER, PRODUCTS, products(), first (+3 more)

### Community 24 - "ProductCard.vue"
Cohesion: 0.11
Nodes (16): adding, cartLines, components, {confirmed:showAdded,confirm,clear}, displayedStock, emit, favorite, hasUnits (+8 more)

### Community 25 - "@lucide/vue"
Cohesion: 0.14
Nodes (7): @lucide/vue, vue-router, emit, emit, emit, emit, desktop

### Community 26 - "customerOrders.ts"
Cohesion: 0.23
Nodes (14): progress, props, steps, activeOrders, count(), rebuySummary, isActiveOrder(), matchesOrderStatus() (+6 more)

### Community 27 - "catalogNavigation.ts"
Cohesion: 0.23
Nodes (15): clearQuery(), pages, priceOptions, readRoute(), CatalogFilters, catalogPriceOptions(), clampPage(), clearCatalogSearch() (+7 more)

### Community 28 - "stores/catalog.ts"
Cohesion: 0.18
Nodes (13): count(), availableBrands, catalog, combos, filtered, matchesCategory(), matchingProducts, pageItems (+5 more)

### Community 29 - "home.ts"
Cohesion: 0.19
Nodes (12): HERO_SLIDES, PANTRY_RITUALS, error, hasCatalogSnapshot, loading, refreshing, activeHeroTheme, homeState (+4 more)

### Community 30 - "dependencies"
Cohesion: 0.14
Nodes (13): dependencies, class-variance-authority@^0.7.1, cn@^0.5.2, @lucide/vue@^1.87.0, pinia@^3.0.0, reka-ui@^2.12.0, tw-animate-css@^1.4.0, vue@^3.5.0 (+5 more)

### Community 31 - "recommendations"
Cohesion: 0.15
Nodes (12): recentlyViewed, suggestions, cartSuggestions, recent, recommended, pairChoices, recentlyViewed, related (+4 more)

### Community 32 - "auth.ts"
Cohesion: 0.29
Nodes (10): pinia, loadAddresses(), loadProfile(), useAuthStore, useCommerceStore, useDealsStore, useHomeStore, initializeStores() (+2 more)

### Community 33 - "CatalogProductArtwork.vue"
Cohesion: 0.17
Nodes (10): ArtworkProduct, components, isCombo, props, props, visible, failed, props (+2 more)

### Community 34 - "PromoBanner.vue"
Cohesion: 0.19
Nodes (11): categoryImage, categoryImageFailed, emit, props, comboArtFailed, comboCategoryImage, featuredCombo, props (+3 more)

### Community 35 - "CheckoutVoucher.vue"
Cohesion: 0.17
Nodes (12): description(), emit, expanded, failed, load(), loading, Promotion, props (+4 more)

### Community 36 - "PromoCarousel.vue"
Cohesion: 0.15
Nodes (10): onKeyboardFocus(), activeSlide, CarouselSlide, comboProduct, current, newProduct, nextSlide(), slideBg (+2 more)

### Community 37 - "commerce.ts"
Cohesion: 0.17
Nodes (11): atLimit, soldOut, matchingWithoutBrand, cartCount, commerce, wishlistPending, GUEST_CART_KEY, mergeQuantity() (+3 more)

### Community 38 - "AccountModal.vue"
Cohesion: 0.24
Nodes (11): backdropClose(), close(), isOpen, m, modalTitle, onApplyCoupon(), onGotoDeals(), onSaveAddress() (+3 more)

### Community 39 - "HomePage.vue"
Cohesion: 0.26
Nodes (11): comboItems, loadHome(), personalization, personalized, shelves, refreshComboContents(), initialLoading, loadCategories() (+3 more)

### Community 40 - "productArtwork.ts"
Cohesion: 0.29
Nodes (8): comboAmbient, hasArtwork, LOCAL_HOSTS, resolveApiBaseUrl(), apiOrigin(), getProductArtwork(), NO_PRODUCT_ARTWORK, resolveProductImageUrl()

### Community 41 - "services/catalog.ts"
Cohesion: 0.24
Nodes (6): baseUrl, CatalogService, catalogService, createRemoteCatalog(), createHttpClient(), HttpError

### Community 42 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, lib, module, moduleResolution, noEmit, paths, skipLibCheck, strict (+3 more)

### Community 43 - "vite.config.ts"
Cohesion: 0.18
Nodes (8): @tailwindcss/vite@^4.3.5, vite@^6.0.0, @vitejs/plugin-vue@^5.2.0, @tailwindcss/vite, vite, @vitejs/plugin-vue, __dirname, repoRoot

### Community 44 - "CartModal.vue"
Cohesion: 0.25
Nodes (10): backdropClose(), close(), isOpen, m, onChange(), onGotoShelf(), onPlaceOrder(), store (+2 more)

### Community 45 - "HorizontalCarousel.vue"
Cohesion: 0.18
Nodes (4): canNext, canPrev, dragging, track

### Community 46 - "cartTotals.ts"
Cohesion: 0.27
Nodes (8): useCartTotals(), basket, checkoutState, calculateCartTotals(), catalogBasketSummary(), item, LIST, p

### Community 47 - "deals.ts"
Cohesion: 0.38
Nodes (7): voucherDirty, saveVoucher(), hotItems, saveVoucher(), normalizeVoucher(), readSavedVouchers(), writeSavedVouchers()

### Community 48 - "orders.ts"
Cohesion: 0.29
Nodes (9): ServerOrder, loadOrders(), normalizeServerOrder(), Order, ordersError, ordersLoading, orderState, rememberServerOrder() (+1 more)

### Community 49 - "vue"
Cohesion: 0.33
Nodes (7): vue, addOne(), addWithUnit(), useTransientConfirmation(), clear(), confirm(), addProduct()

### Community 50 - "heroArtwork.ts"
Cohesion: 0.36
Nodes (5): heroSrcset(), canWarmHero(), heroArtworkSizes, preloadLandingHero(), responsiveHeroSrcset()

### Community 51 - "CartListContent.vue"
Cohesion: 0.33
Nodes (7): change(), emit, itemPrice(), itemProduct(), placeOrder(), props, total

### Community 52 - "CategoryBar.vue"
Cohesion: 0.22
Nodes (5): emit, emit, filters, list, categories

### Community 53 - "comboComponents.ts"
Cohesion: 0.31
Nodes (7): comboComposition, ComboComponentLine, ComboDefinition, resolveComboComponents(), resolveComboComposition(), definition, items

### Community 54 - "CouponModalContent.vue"
Cohesion: 0.29
Nodes (7): applyCode(), code, COUPONS, emit, isApplied, props, Coupon

### Community 55 - "EditProfileModalContent.vue"
Cohesion: 0.29
Nodes (7): dob, email, emit, name, phone, props, save()

### Community 56 - "warmNext"
Cohesion: 0.46
Nodes (8): activeArtworkReady(), cancelPrefetch(), motionPreferenceChanged(), select(), togglePause(), visibilityChanged(), warmNext(), startTimer()

### Community 57 - "loadGroup"
Cohesion: 0.29
Nodes (8): acceptSnapshot(), addSelected(), checkout(), closeGroup(), extendGroup(), joinGroup(), loadGroup(), setQuantity()

### Community 58 - "scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, preview, test, test:e2e, typecheck

### Community 59 - "AddressModalContent.vue"
Cohesion: 0.33
Nodes (6): detail, emit, label, props, save(), Address

### Community 61 - "commercePalette.test.ts"
Cohesion: 0.40
Nodes (4): contrast(), luminance(), styles, tokens

### Community 62 - "normalizeSearch"
Cohesion: 0.33
Nodes (6): filteredWishes, filtered, product(), rebuy(), normalizeSearch(), filterWishProducts()

### Community 63 - "createHeroAutoplay"
Cohesion: 0.60
Nodes (3): createHeroAutoplay(), start(), stop()

### Community 64 - "DOP Mart Storefront"
Cohesion: 0.50
Nodes (3): Development, DOP Mart Storefront, Runtime data policy

### Community 66 - "MemberModalContent.vue"
Cohesion: 0.50
Nodes (3): emit, props, UserProfile

### Community 67 - "startStream"
Cohesion: 0.50
Nodes (4): refreshVisible(), startStream(), stopStream(), streamGroupEvents()

## Knowledge Gaps
- **1 isolated node(s):** `RFC-4122`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 581 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vue` connect `vue` to `CheckoutPage.vue`, `SiteHeader.vue`, `AccountPage.vue`, `ProductDetailPage.vue`, `GroupOrderPage.vue`, `DefaultLayout.vue`, `LoginPage.vue`, `DopSelect.vue`, `storefront.ts`, `CartPage.vue`, `HeroBanner.vue`, `groupShopping.ts`, `OrdersPage.vue`, `customer.ts`, `CatalogPage.vue`, `package.json`, `router/index.ts`, `DealsPage.vue`, `QuickPurchaseDialog.vue`, `Toast.vue`, `ProductCard.vue`, `@lucide/vue`, `customerOrders.ts`, `stores/catalog.ts`, `home.ts`, `dependencies`, `auth.ts`, `CatalogProductArtwork.vue`, `PromoBanner.vue`, `CheckoutVoucher.vue`, `PromoCarousel.vue`, `commerce.ts`, `AccountModal.vue`, `HomePage.vue`, `CartModal.vue`, `HorizontalCarousel.vue`, `cartTotals.ts`, `deals.ts`, `orders.ts`, `CartListContent.vue`, `CategoryBar.vue`, `CouponModalContent.vue`, `EditProfileModalContent.vue`, `AddressModalContent.vue`?**
  _High betweenness centrality (0.195) - this node is a cross-community bridge._
- **What connects `RFC-4122` to the rest of the system?**
  _1 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `CheckoutPage.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.051923076923076926 - nodes in this community are weakly interconnected._
- **Why does `@lucide/vue` connect `@lucide/vue` to `CheckoutPage.vue`, `SiteHeader.vue`, `AccountPage.vue`, `ProductDetailPage.vue`, `GroupOrderPage.vue`, `DefaultLayout.vue`, `LoginPage.vue`, `DopSelect.vue`, `CartPage.vue`, `groupShopping.ts`, `OrdersPage.vue`, `customer.ts`, `CatalogPage.vue`, `package.json`, `DealsPage.vue`, `QuickPurchaseDialog.vue`, `Toast.vue`, `ProductCard.vue`, `customerOrders.ts`, `dependencies`, `PromoBanner.vue`, `CheckoutVoucher.vue`, `PromoCarousel.vue`, `HomePage.vue`, `HorizontalCarousel.vue`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `SiteHeader.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.06693877551020408 - nodes in this community are weakly interconnected._
- **Why does `@playwright/test` connect `@playwright/test` to `package.json`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **Should `AccountPage.vue` be split into smaller, more focused modules?**
  _Cohesion score 0.051515151515151514 - nodes in this community are weakly interconnected._