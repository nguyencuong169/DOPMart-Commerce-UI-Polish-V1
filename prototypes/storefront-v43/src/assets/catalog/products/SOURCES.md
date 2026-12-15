# Products photo treatment (Vue v43)

Product photography is framed inside the existing v43 picture slot. Use the same bottom baseline, maximum silhouette width and height, with the packaging aspect ratio unchanged. Background masks are rendered by the UI; labels and artwork are not redrawn or regenerated. Default database photos remain the fallback and are not changed by this feature.

| SKU | Replacement source |
| --- | --- |
| 00341, 00334, 00457, 20219 | [LOTTE Việt Nam](https://lotte.com.vn/product/xylitol/), official 55.1 g Lime Mint, Blueberry Mint, Strawberry Mint and Super Cool jar products, respectively. |
| 05823 | [Vinamilk, 100 g không đường](https://www.vinamilk.com.vn/products/sua-chua-an-vinamilk-khong-duong?pack=100g&size=Th%C3%B9ng+48+h%E1%BB%99p+%2812+v%E1%BB%89%29), matched photographed 4-pack with barcode 8934673605823 ([retail photo](https://product.hstatic.net/1000288770/product/sua_chua_khong_duong_vinamilk_loc_4_hop_x_100g_6eb78eff23fc480b88591fde9d3b2755_master.jpg)). |
| 13828 | [Vinamilk, 100 g ít đường](https://www.vinamilk.com.vn/products/sua-chua-an-vinamilk-it-duong), matched photographed 4-pack with barcode 8934673613828 ([Kingfoodmart photo](https://storage.googleapis.com/onelife-public/8934673613828.jpg)). |
| 09943 | [Ichi Shouyu mật ong, 100 g](https://amthucdinhduong.com.vn/san-pham/banh-gao-nhat-vi-shouyu-mat-ong-ichi-goi-100g/), matched retail package image for barcode 8936074609943 ([Genshai photo](https://product.hstatic.net/200000352097/product/image_195509_1_35228_1_8e22d1262f334feda3468ba70d3766d0_1024x1024.jpg)). |
| 27976, 27990, 27983 | Kingfoodmart exact [đào](https://kingfoodmart.com/keo-deo-keo-mem/keo-deo-vi-dao-boom-goi-52-5g-1-goi), [dâu](https://kingfoodmart.com/keo-deo-keo-mem/keo-deo-vi-dau-boom-goi-52-5g-1-goi) and [nho](https://kingfoodmart.com/keo-deo-keo-mem/keo-deo-vi-nho-boom-goi-52-5g-1-goi) 52.5 g packages. Do not substitute the 25 g art from similarly named products. |
| 80022 | [FujiMart Cool Air bạc hà khuynh diệp 55.4 g](https://fujimart.vn/san-pham/keo-cao-su-cool-air-bac-ha-khuynh-diep-55-4g/), exact product photo. |

Three TH true MILK manufacturer images are documented in the parent SOURCES.md; this change aligns their frames without replacing the source. The remaining 15 seeded packshots keep their existing images with aligned frames; those existing package labels were not independently authenticated. A changed or new DB image path automatically falls back to standard, uncropped rendering until the exact photo is reviewed.

In the single-unit catalog, the base variant supplies one sellable pack, not the multipack photo. The base Red Bull 250 ml can (04990) and the two 100 g Vinamilk cups (05823, 13828) reuse the single-unit photographs already assigned by the catalog seed in `apps/api/uploads/products`. Their neutral studio backgrounds are clipped in CSS using the audited silhouette. The three TH cartons use the existing manufacturer-sourced single-carton artwork when the seeded box image is selected. Red Bull Extra (07617) uses its original can; the seed’s larger pack and case photos are shared with a different Red Bull SKU and should not be used for Extra.

## Live mode (API only)
The 11 previously bundled artwork variants above are served as transparent WebP from the API.
The database points to these files only through the guarded catalog image update.
The frontend frames known paths without replacing them. Merchant-uploaded images, missing images,
and manual overrides remain authoritative. The TH 110 ml carton uses the existing verified
manufacturer packaging reference documented in the parent SOURCES.md.
