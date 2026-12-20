import { describe, expect, it } from "vitest";
import { storefrontModuleId, storefrontSfcPath } from "../storefront-style-paths";

describe("Storefront build style boundaries", () => {
  it("matches Vite POSIX module IDs against a native Windows root", () => {
    const root = String.raw`C:\DOP Mart\apps\storefront\src`;
    expect(storefrontSfcPath(root, "C:/DOP Mart/apps/storefront/src/pages/CartPage.vue"))
      .toBe("pages/CartPage.vue");
    expect(storefrontSfcPath(root, "c:/dop mart/apps/storefront/src/pages/CartPage.vue"))
      .toBe("pages/CartPage.vue");
    expect(storefrontModuleId(String.raw`C:\DOP Mart\apps\storefront\src\assets\styles\main.css`))
      .toContain("/src/assets/styles/");
  });

  it("only matches Vue source inside the Storefront source tree", () => {
    const root = "/workspace/dop/apps/storefront/src";
    expect(storefrontSfcPath(root, root + "/components/SiteFooter.vue"))
      .toBe("components/SiteFooter.vue");
    expect(storefrontSfcPath(root, root + "-other/pages/CartPage.vue")).toBeUndefined();
    expect(storefrontSfcPath(root, root + "/pages/CartPage.vue?vue&type=style")).toBeUndefined();
    expect(storefrontSfcPath(root, root + "/../shared/Shelf.vue")).toBeUndefined();
  });
});
