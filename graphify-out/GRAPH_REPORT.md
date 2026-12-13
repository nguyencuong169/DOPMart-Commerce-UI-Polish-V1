# Graph Report - storefront  (2026-12-13)

## Corpus Check
- 268 files · ~51,836 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 22 file(s) not represented in the graph (top: .css 17, (none) 3, .example 1)

## Summary
- 1221 nodes · 2624 edges · 69 communities (58 shown, 11 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 77 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Checkout and Orders
- Banner Artwork Assets
- Order Tracking
- Site Header Navigation
- Account Page
- Router and Page Headers
- Product Detail Page
- Product Validation and Combos
- Catalog Page and Filtering
- Group Order Page
- Playwright E2E Tests
- Select Component and Group Order
- Cart Page
- Group Orders Management
- Modals and Storefront Actions
- UI Component Library
- Package Dependencies
- Discovery and Product UI Components
- Product Card Component
- Catalog Deals Filtering
- App Bootstrap and Pinia
- Combo Artwork and Quick Purchase
- Toast Feedback Component
- Shopping Journey Navigation
- Customer Navigation
- Cart Totals and Commerce
- Product Artwork and Promo Carousel
- Horizontal Carousel
- Home Data and Hero Slides
- Storefront Documentation
- Product Artwork Image and API Base
- Product Recommendations
- Runtime Dependencies
- Login Page
- Category Tiles and Promo Banners
- Guest Cart Management
- Catalog Service and HTTP Client
- Customer Session and Auth
- Cart Modal Actions
- Checkout Voucher
- Vouchers and Deals Page
- TypeScript Configuration
- Vite Build Configuration
- Account Modal
- Page Route Definitions
- Transient Confirmation Hook
- Cart List Content
- Checkout Summary and Price Display
- Coupon Modal
- Edit Profile Modal
- Shared UI Types and Components
- Group Order Actions
- NPM Scripts
- Address Modal
- Saved Vouchers Persistence
- Artwork Optimization Script
- Discount Calculation
- Quantity Selector
- Group Event Streaming
- Development and Build Commands
- Base Input Component
- Checkbox Toggle Component

## God Nodes (most connected - your core abstractions)
1. `vue` - 63 edges
2. `@lucide/vue` - 34 edges
3. `@playwright/test` - 34 edges
4. `vitest` - 31 edges
5. `actions` - 29 edges
6. `vue-router` - 26 edges
7. `Product` - 26 edges
8. `loadProducts()` - 24 edges
9. `formatMoney()` - 21 edges
10. `products` - 20 edges

## Surprising Connections (you probably didn't know these)
- `hits()` --calls--> `rankProducts()`  [EXTRACTED]
  tests/smartSearch.test.ts → src/utils/smartSearch.ts
- `onChange()` --calls--> `changeCart()`  [EXTRACTED]
  src/components/CartModal.vue → src/runtime/storefront.ts
- `soldOut` --calls--> `stockLimit()`  [EXTRACTED]
  src/components/ProductCard.vue → src/utils/guestCart.ts
- `atLimit` --calls--> `stockLimit()`  [EXTRACTED]
  src/components/ProductCard.vue → src/utils/guestCart.ts
- `clearQuery()` --calls--> `clearCatalogSearch()`  [EXTRACTED]
  src/components/SiteHeader.vue → src/utils/catalogNavigation.ts

## Import Cycles
- 2-file cycle: `src/services/customer.ts -> src/stores/auth.ts -> src/services/customer.ts`

## Communities (69 total, 11 thin omitted)

### Community 0 - "Checkout and Orders"
Cohesion: 0.05
Nodes (55): RFC-4122, logout(), addressFailure, addressId, appliedCode, applyVoucher(), applyVoucherFromKeyboard(), canOrder (+47 more)

### Community 1 - "Banner Artwork Assets"
Cohesion: 0.05
Nodes (41): activeArtworkReady(), cancelPrefetch(), compactArtwork, condensationDrops, hero, heroSrcset(), icePieces, index (+33 more)

### Community 2 - "Order Tracking"
Cohesion: 0.06
Nodes (46): progress, props, steps, activeOrders, count(), excluded, expanded, filtered (+38 more)

### Community 3 - "Site Header Navigation"
Cohesion: 0.07
Nodes (42): accountActive, accountLabel, cartActive, clearHistory(), clearQuery(), closeMobileSearch(), focused, handleDocumentPointerDown() (+34 more)

### Community 4 - "Account Page"
Cohesion: 0.05
Nodes (42): address, addressError, addressLoading, bulkBusy, bulkMessage, busy, closeAddress(), confirmDelete (+34 more)

### Community 5 - "Router and Page Headers"
Cohesion: 0.07
Nodes (32): vue-router, categoryLinks, closeButton, drawer, onKeydown(), openAbout(), route, syncViewport() (+24 more)

### Community 6 - "Product Detail Page"
Cohesion: 0.05
Nodes (37): plan, activeTab, bundle, busy, cat, closeZoom(), comboArt, comboLines (+29 more)

### Community 7 - "Product Validation and Combos"
Cohesion: 0.07
Nodes (27): vitest, validateProducts(), comboComposition, ComboComponentLine, ComboDefinition, resolveComboComponents(), resolveComboComposition(), item (+19 more)

### Community 8 - "Catalog Page and Filtering"
Cohesion: 0.09
Nodes (36): activeFilterCount, approximate, basket, brandSelectOptions, category(), changeFilter(), clearFilters(), end (+28 more)

### Community 9 - "Group Order Page"
Cohesion: 0.05
Nodes (36): busy, canEdit, checkoutKey, code, delivery, eligibleProducts, failure, fulfillmentLabels (+28 more)

### Community 11 - "Select Component and Group Order"
Cohesion: 0.08
Nodes (26): alignRight, choose(), close(), emit, focusOption(), index, key(), list (+18 more)

### Community 12 - "Cart Page"
Cohesion: 0.07
Nodes (25): allChecked, budget, budgetOptions, busy, comboOffers, enriched, groupBusy, groupDuration (+17 more)

### Community 13 - "Group Orders Management"
Cohesion: 0.15
Nodes (26): history, labels, loading, activeGroup, addGroupProduct(), canAddGroup(), finished(), forgetGroup() (+18 more)

### Community 14 - "Modals and Storefront Actions"
Cohesion: 0.17
Nodes (18): actions, addToCart(), changeCart(), openStorefrontSection(), persist(), proceedToCheckout(), product(), remoteMutation() (+10 more)

### Community 15 - "UI Component Library"
Cohesion: 0.09
Nodes (22): aliases, components, composables, lib, ui, utils, font, iconLibrary (+14 more)

### Community 16 - "Package Dependencies"
Cohesion: 0.12
Nodes (21): devDependencies, autoprefixer@^10.7.1, @playwright/test@^1.51.0, postcss@^8.5.34, shadcn-vue@^2.9.0, tailwindcss@^4.3.5, tailwindcss-animate@^1.0.7, typescript@~5.7.0 (+13 more)

### Community 17 - "Discovery and Product UI Components"
Cohesion: 0.13
Nodes (16): @lucide/vue, emit, emit, emit, emit, comboItems, loadHome(), personalization (+8 more)

### Community 18 - "Product Card Component"
Cohesion: 0.09
Nodes (19): adding, atLimit, cartLines, components, {confirmed:showAdded,confirm,clear}, displayedStock, emit, favorite (+11 more)

### Community 19 - "Catalog Deals Filtering"
Cohesion: 0.12
Nodes (17): emit, filters, count(), availableBrands, categories, combos, filtered, hasCatalogSnapshot (+9 more)

### Community 20 - "App Bootstrap and Pinia"
Cohesion: 0.15
Nodes (14): pinia, app, pinia, routePending, router, installHandlers(), setNavigation(), useCommerceStore (+6 more)

### Community 21 - "Combo Artwork and Quick Purchase"
Cohesion: 0.12
Nodes (16): props, visible, backdrop(), busy, close(), components, dialog, emit (+8 more)

### Community 22 - "Toast Feedback Component"
Cohesion: 0.20
Nodes (16): actionLabel, close(), onFocusIn(), onFocusOut(), onVisibility(), target, toast, dismissFeedback() (+8 more)

### Community 23 - "Shopping Journey Navigation"
Cohesion: 0.16
Nodes (15): redirectPath, browseOrigin, catalogReturn, shoppingReturn, BrowseOrigin, browseReturnPath(), captureBrowseOrigin(), isBrowse() (+7 more)

### Community 24 - "Customer Navigation"
Cohesion: 0.15
Nodes (12): links, nav, props, items, route, connected, remote, auth (+4 more)

### Community 25 - "Cart Totals and Commerce"
Cohesion: 0.21
Nodes (9): useCartTotals(), checkoutState, commerce, CartItem, ProductUnit, calculateCartTotals(), catalogBasketSummary(), mockProduct (+1 more)

### Community 26 - "Product Artwork and Promo Carousel"
Cohesion: 0.12
Nodes (12): ArtworkProduct, components, isCombo, props, activeSlide, CarouselSlide, comboProduct, current (+4 more)

### Community 27 - "Horizontal Carousel"
Cohesion: 0.12
Nodes (6): canNext, canPrev, dragging, track, emit, list

### Community 28 - "Home Data and Hero Slides"
Cohesion: 0.18
Nodes (13): HERO_SLIDES, PANTRY_RITUALS, error, loading, products, refreshing, activeHeroTheme, homeState (+5 more)

### Community 29 - "Storefront Documentation"
Cohesion: 0.17
Nodes (15): div#app mount point, Be Vietnam Pro font, Inter font, /src/main.ts entry script, Storefront HTML entry point, vi locale / Vietnamese language, Combo artwork composed from real component product images, Initial DB records from apps/api/prisma/dml.sql (+7 more)

### Community 30 - "Product Artwork Image and API Base"
Cohesion: 0.23
Nodes (10): failed, props, source, hasArtwork, LOCAL_HOSTS, resolveApiBaseUrl(), apiOrigin(), getProductArtwork() (+2 more)

### Community 31 - "Product Recommendations"
Cohesion: 0.17
Nodes (11): recentlyViewed, suggestions, cartSuggestions, recent, pairChoices, recentlyViewed, related, availableQuantity() (+3 more)

### Community 32 - "Runtime Dependencies"
Cohesion: 0.14
Nodes (13): dependencies, class-variance-authority@^0.7.1, cn@^0.5.2, @lucide/vue@^1.87.0, pinia@^3.0.0, reka-ui@^2.12.0, tw-animate-css@^1.4.0, vue@^3.5.0 (+5 more)

### Community 33 - "Login Page"
Cohesion: 0.15
Nodes (12): contact, failure, finishLogin(), isReg, name, password, purchaseLogin, route (+4 more)

### Community 34 - "Category Tiles and Promo Banners"
Cohesion: 0.19
Nodes (11): categoryImage, categoryImageFailed, emit, props, comboArtFailed, comboCategoryImage, featuredCombo, props (+3 more)

### Community 35 - "Guest Cart Management"
Cohesion: 0.28
Nodes (11): claimGuestCart(), initializeStorefront(), reloadRemoteCart(), reloadRemoteWishlist(), GUEST_CART_KEY, mergeQuantity(), readGuestCart(), stockLimit() (+3 more)

### Community 36 - "Catalog Service and HTTP Client"
Cohesion: 0.24
Nodes (7): baseUrl, CatalogService, catalogService, createRemoteCatalog(), createHttpClient(), HttpError, Product

### Community 37 - "Customer Session and Auth"
Cohesion: 0.22
Nodes (12): base, clearCustomerSessionState(), error, login(), logout(), Quote, request(), restoreSession() (+4 more)

### Community 38 - "Cart Modal Actions"
Cohesion: 0.23
Nodes (11): onGotoDeals(), backdropClose(), close(), isOpen, m, onChange(), onGotoShelf(), onPlaceOrder() (+3 more)

### Community 39 - "Checkout Voucher"
Cohesion: 0.18
Nodes (11): emit, expanded, failed, load(), loading, Promotion, props, rows (+3 more)

### Community 40 - "Vouchers and Deals Page"
Cohesion: 0.18
Nodes (9): emit, VoucherItem, saveVoucher(), voucherError, vouchers, vouchersLoading, DealsPage(), hotItems (+1 more)

### Community 41 - "TypeScript Configuration"
Cohesion: 0.17
Nodes (11): compilerOptions, lib, module, moduleResolution, noEmit, paths, skipLibCheck, strict (+3 more)

### Community 42 - "Vite Build Configuration"
Cohesion: 0.18
Nodes (8): @tailwindcss/vite@^4.3.5, vite@^6.0.0, @vitejs/plugin-vue@^5.2.0, @tailwindcss/vite, vite, @vitejs/plugin-vue, __dirname, repoRoot

### Community 43 - "Account Modal"
Cohesion: 0.25
Nodes (10): backdropClose(), close(), isOpen, m, modalTitle, onApplyCoupon(), onSaveAddress(), onSaveProfile() (+2 more)

### Community 44 - "Page Route Definitions"
Cohesion: 0.20
Nodes (8): AccountPage(), CartPage(), CatalogPage(), CheckoutPage(), GroupOrderPage(), LoginPage(), OrdersPage(), ProductDetailPage()

### Community 45 - "Transient Confirmation Hook"
Cohesion: 0.33
Nodes (7): vue, addOne(), addWithUnit(), useTransientConfirmation(), clear(), confirm(), addProduct()

### Community 46 - "Cart List Content"
Cohesion: 0.33
Nodes (7): change(), emit, itemPrice(), itemProduct(), placeOrder(), props, total

### Community 47 - "Checkout Summary and Price Display"
Cohesion: 0.31
Nodes (5): description(), priceSelectOptions, loadVouchers(), catalog, formatMoney()

### Community 48 - "Coupon Modal"
Cohesion: 0.29
Nodes (7): applyCode(), code, COUPONS, emit, isApplied, props, Coupon

### Community 49 - "Edit Profile Modal"
Cohesion: 0.29
Nodes (7): dob, email, emit, name, phone, props, save()

### Community 50 - "Shared UI Types and Components"
Cohesion: 0.29
Nodes (6): emit, props, Category, ProductVariantSibling, UserProfile, ViewName

### Community 51 - "Group Order Actions"
Cohesion: 0.29
Nodes (8): acceptSnapshot(), addSelected(), checkout(), closeGroup(), extendGroup(), joinGroup(), loadGroup(), setQuantity()

### Community 52 - "NPM Scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, preview, test, test:e2e, typecheck

### Community 53 - "Address Modal"
Cohesion: 0.33
Nodes (6): detail, emit, label, props, save(), Address

### Community 54 - "Saved Vouchers Persistence"
Cohesion: 0.62
Nodes (4): voucherDirty, normalizeVoucher(), readSavedVouchers(), writeSavedVouchers()

### Community 56 - "Discount Calculation"
Cohesion: 0.40
Nodes (4): discount, comboDeals, discount, discountPercent()

### Community 57 - "Quantity Selector"
Cohesion: 0.67
Nodes (3): change(), emit, props

### Community 58 - "Group Event Streaming"
Cohesion: 0.50
Nodes (4): refreshVisible(), startStream(), stopStream(), streamGroupEvents()

### Community 59 - "Development and Build Commands"
Cohesion: 0.67
Nodes (3): Build and verify commands (typecheck, test, build, test:e2e), Development commands (dev:api, dev:storefront), VITE_API_BASE_URL env configuration

## Knowledge Gaps
- **8 isolated node(s):** `RFC-4122`, `VITE_API_BASE_URL env configuration`, `Build and verify commands (typecheck, test, build, test:e2e)`, `Test fixtures isolated, not imported by production runtime`, `Initial DB records from apps/api/prisma/dml.sql` (+3 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 582 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vue` connect `Transient Confirmation Hook` to `Checkout and Orders`, `Banner Artwork Assets`, `Order Tracking`, `Site Header Navigation`, `Account Page`, `Router and Page Headers`, `Product Detail Page`, `Catalog Page and Filtering`, `Group Order Page`, `Select Component and Group Order`, `Cart Page`, `Group Orders Management`, `Modals and Storefront Actions`, `Package Dependencies`, `Discovery and Product UI Components`, `Product Card Component`, `Catalog Deals Filtering`, `App Bootstrap and Pinia`, `Combo Artwork and Quick Purchase`, `Toast Feedback Component`, `Shopping Journey Navigation`, `Customer Navigation`, `Cart Totals and Commerce`, `Product Artwork and Promo Carousel`, `Horizontal Carousel`, `Home Data and Hero Slides`, `Product Artwork Image and API Base`, `Runtime Dependencies`, `Login Page`, `Category Tiles and Promo Banners`, `Guest Cart Management`, `Customer Session and Auth`, `Cart Modal Actions`, `Checkout Voucher`, `Vouchers and Deals Page`, `Account Modal`, `Page Route Definitions`, `Cart List Content`, `Coupon Modal`, `Edit Profile Modal`, `Address Modal`, `Saved Vouchers Persistence`?**
  _High betweenness centrality (0.194) - this node is a cross-community bridge._
- **What connects `RFC-4122`, `VITE_API_BASE_URL env configuration`, `Build and verify commands (typecheck, test, build, test:e2e)` to the rest of the system?**
  _8 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Checkout and Orders` be split into smaller, more focused modules?**
  _Cohesion score 0.051923076923076926 - nodes in this community are weakly interconnected._
- **Why does `@lucide/vue` connect `Discovery and Product UI Components` to `Checkout and Orders`, `Order Tracking`, `Site Header Navigation`, `Account Page`, `Router and Page Headers`, `Product Detail Page`, `Catalog Page and Filtering`, `Group Order Page`, `Select Component and Group Order`, `Cart Page`, `Group Orders Management`, `Package Dependencies`, `Product Card Component`, `Combo Artwork and Quick Purchase`, `Toast Feedback Component`, `Customer Navigation`, `Product Artwork and Promo Carousel`, `Horizontal Carousel`, `Runtime Dependencies`, `Login Page`, `Category Tiles and Promo Banners`, `Checkout Voucher`, `Vouchers and Deals Page`?**
  _High betweenness centrality (0.075) - this node is a cross-community bridge._
- **Should `Banner Artwork Assets` be split into smaller, more focused modules?**
  _Cohesion score 0.0544464609800363 - nodes in this community are weakly interconnected._
- **Why does `@playwright/test` connect `Playwright E2E Tests` to `Package Dependencies`?**
  _High betweenness centrality (0.064) - this node is a cross-community bridge._
- **Should `Order Tracking` be split into smaller, more focused modules?**
  _Cohesion score 0.060496067755595885 - nodes in this community are weakly interconnected._