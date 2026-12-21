"""Check that V3 deal art paints only the pack against its card color."""
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

db = urlsplit(os.environ["DATABASE_URL"])
assert db.hostname == "127.0.0.1" and db.path.startswith("/dopmart_qa_")
out = Path(os.environ["DOP_DEAL_PREVIEW"])
out.mkdir(parents=True, exist_ok=True)

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ["CHROME"],
        args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width in (320, 390, 1440):
        page = browser.new_page(viewport={"width": width, "height": 930}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        for path, name, cards, art, badge in (
            ("/deals", "uu-dai", "#deals-hot-shelf .commerce-product-card[data-v2-tone]:not(.loading,.commerce-combo-card)", ".product-media", ".badge-sale"),
            ("/", "dop-deals", '.v2-stage-card[data-kind="deal"]', ".v2-card-stage", ".v2-card-tag"),
        ):
            page.goto(f"http://127.0.0.1:5173{path}?ui=v3")
            expect(page.locator("html")).to_have_attribute("data-storefront-design", "v3")
            card = page.locator(cards).first
            expect(card).to_be_visible()
            expect(card.locator(badge)).to_be_visible()
            card.scroll_into_view_if_needed()
            pack = card.locator(f"{art} img").first
            expect(pack).to_be_visible()
            pack.evaluate("img => img.decode()")
            treatment = card.evaluate("""(card, artSelector) => {
              const art = card.querySelector(artSelector);
              const photo = art.querySelector('img');
              const elements = [art.parentElement === card ? null : art.parentElement, art,
                ...art.querySelectorAll('.v2-card-photos,.v2-card-slot')].filter(Boolean);
              const painted = elements.flatMap(element => {
                const style = getComputedStyle(element);
                return [
                  ...(style.backgroundImage !== 'none' || style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.boxShadow !== 'none' ? [element.className] : []),
                  ...['::before','::after'].filter(pseudo => {
                    const effect = getComputedStyle(element, pseudo);
                    return effect.content !== 'none' && effect.content !== 'normal' && effect.display !== 'none';
                  }).map(pseudo=>element.className+pseudo)
                ];
              });
              return {painted, photoFilter:getComputedStyle(photo).filter,
                ground:getComputedStyle(card).backgroundColor,
                groundLayers:getComputedStyle(card).backgroundImage};
            }""", art)
            assert treatment["painted"] == [], treatment
            assert treatment["photoFilter"] == "none", treatment
            assert treatment["groundLayers"] == "none" and treatment["ground"] != "rgba(0, 0, 0, 0)", treatment
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
            if width in (390, 1440):
                grid = card.locator("..")
                for image in grid.locator("img").all():
                    image.evaluate("img => { img.loading='eager'; return img.decode().catch(()=>{}); }")
                if path == "/":
                    grid = grid.locator("..")
                grid.screenshot(path=str(out / f"{name}-{width}.png"))
            if path == "/":
                new = page.locator('#new-shelf .v2-stage-card[data-kind="new"]').first
                expect(new).to_be_visible()
                assert new.locator('.v2-card-stage').evaluate("el => getComputedStyle(el, '::before').backgroundImage.includes('radial-gradient')")
            else:
                expect(card.locator(".wish-btn")).to_have_count(1)
                if width == 1440:
                    expect(card.locator(".wish-btn")).to_be_visible()
                slots = page.locator("#deals-hot-shelf .commerce-combo-card .commerce223-combo-slot")
                if slots.count() > 1:
                    assert slots.nth(1).evaluate("""el => !!el.querySelector('img') &&
                      getComputedStyle(el).backgroundImage === 'none' &&
                      getComputedStyle(el, '::after').content === 'none' &&
                      getComputedStyle(el.querySelector('img')).filter === 'none' &&
                      getComputedStyle(el, '::before').content === '"+"'""")
                expect(card.locator(".cart-add-btn")).to_be_visible()
            print(f"PASS {name} {width}px: flat card, no artwork layers, controls intact", flush=True)
        assert not errors, errors
        page.close()
    v2 = browser.new_page(viewport={"width": 1440, "height": 930}, reduced_motion="reduce")
    v2.goto("http://127.0.0.1:5173/deals?ui=v2")
    expect(v2.locator("html")).to_have_attribute("data-storefront-design", "v2")
    original = v2.locator("#deals-hot-shelf .commerce-product-card:not(.loading,.commerce-combo-card) .product-media").first
    expect(original.locator("img")).to_be_visible()
    assert original.evaluate("""art => getComputedStyle(art).backgroundColor !== 'rgba(0, 0, 0, 0)'""")
    print("PASS V2 Deals keeps its original image tile", flush=True)
    v2.close()
    browser.close()
