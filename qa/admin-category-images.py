"""Category image recovery on seeded local test DB and a private copy of uploads.

Point CATEGORY_IMAGES_ROOT at a temporary copy of apps/api/uploads/categories
before starting the API. Never run against the real image directory.
"""
import io
import os
import re
from pathlib import Path
from PIL import Image
from playwright.sync_api import expect, sync_playwright
from admin_module_actions import open_module_action

assert re.fullmatch(r"postgresql://[^@]+@127\.0\.0\.1:\d+/dopmart_qa_[a-z_]+", os.environ["DATABASE_URL"])
root = Path(os.environ["CATEGORY_IMAGES_ROOT"]).resolve()
assert root.parent == Path("/tmp") and root.name.startswith("dop-category-audit-images.")
out = Path(os.environ.get("CATEGORY_QA_OUTPUT", "/tmp/dop-categories-after"))
out.mkdir(parents=True, exist_ok=True)
base = "http://127.0.0.1:5174"
api = "http://127.0.0.1:3000/api"
category = "qa-cat-audit"
name = "Danh mục QA Ảnh"
stream = io.BytesIO()
Image.new("RGBA", (48, 48), (106, 209, 130, 255)).save(stream, format="PNG")
asset = {"name": "fixture.png", "mimeType": "image/png", "buffer": stream.getvalue()}

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ["CHROME"], args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto(base + "/login")
    page.locator("input[type=email]").fill(os.environ["DOP_QA_STAFF_EMAIL"])
    page.locator("input[type=password]").fill(os.environ["DOP_QA_STAFF_PASSWORD"])
    page.locator("button[type=submit]").click()
    page.wait_for_url(base + "/")
    auth = {"Authorization": "Bearer " + page.evaluate("localStorage.dopmart_access")}

    def fetch(method, path, status=200, data=None):
        r = page.request.fetch(api + path, method=method, headers=auth, data=data)
        assert r.status == status, (r.status, r.text())
        return r.json()

    def lookup(id_=category):
        return next(c for c in fetch("GET", "/admin/categories") if c["id"] == id_)

    def file_at(path):
        return root / path.lstrip("/").removeprefix("uploads/categories/")

    def button(title):
        return page.get_by_role("button", name=title, exact=True).filter(visible=True)

    def open_edit(title=name):
        button("Sửa danh mục " + title).click()
        expect(page.get_by_role("dialog", name="Sửa danh mục", exact=True)).to_be_visible()

    def finished():
        expect(page.get_by_role("dialog", name="Sửa danh mục", exact=True)).to_have_count(0)

    def fail_image(route):
        route.fulfill(status=503, json={"message": "Kho ảnh tạm thời không phản hồi"})

    page.goto(base + "/categories")
    expect(page.get_by_role("heading", name="Danh sách danh mục")).to_be_visible()
    writes = []
    page.on("request", lambda r: writes.append((r.method, r.url)) if "/admin/categories" in r.url and r.method != "GET" else None)
    page.set_viewport_size({"width": 390, "height": 844})
    open_module_action(page, "Thêm danh mục")
    page.get_by_label("Tên danh mục", exact=True).fill(name)
    page.get_by_label("Mã danh mục", exact=True).fill(category)
    page.locator("#category-edit-form input[type=file]").set_input_files(asset)
    image_route = "**/api/admin/categories/" + category + "/images"
    page.route(image_route, fail_image)
    button("Lưu danh mục").click()
    expect(page.get_by_text("Đã lưu thông tin danh mục. Chưa xác nhận được ảnh đã tải lên.", exact=False)).to_be_visible()
    assert lookup()["name"] == name and not lookup().get("icon")
    expect(page.get_by_label("Tên danh mục", exact=True)).to_be_disabled()
    page.screenshot(path=out / "01-Thu-lai-anh-mobile.png", animations="disabled")

    page.unroute(image_route)
    button("Thử tải ảnh lại").click()
    finished()
    assert [(m, url.split("/admin/")[-1]) for m, url in writes] == [
        ("POST", "categories"), ("POST", f"categories/{category}/images"), ("POST", f"categories/{category}/images"),
    ], writes
    old_path = lookup()["icon"]
    assert file_at(old_path).is_file()

    # An acknowledged metadata write must not clear the icon before DELETE.
    writes.clear()
    open_edit()
    button("Xóa ảnh").click()
    page.route(image_route, fail_image)
    button("Lưu danh mục").click()
    expect(page.get_by_text("Chưa xác nhận được ảnh đã xóa.", exact=False)).to_be_visible()
    assert lookup()["icon"] == old_path and file_at(old_path).is_file()
    page.unroute(image_route)
    button("Thử xóa ảnh lại").click()
    finished()
    assert [method for method, _ in writes] == ["PATCH", "DELETE", "DELETE"], writes
    assert lookup()["icon"] == "" and not file_at(old_path).exists()
    assert page.request.get("http://127.0.0.1:3000/" + old_path).status == 404

    # Replacement, reference aliases, and final reference deletion.
    open_edit()
    page.locator("#category-edit-form input[type=file]").set_input_files(asset)
    button("Lưu danh mục").click()
    finished()
    shared = lookup()["icon"]
    fetch("POST", "/admin/categories", 201, {"id": "qa-shared-category", "name": "QA chia sẻ ảnh", "icon": "/" + shared + "?cache=qa"})
    open_edit()
    page.locator("#category-edit-form input[type=file]").set_input_files(asset)
    button("Lưu danh mục").click()
    finished()
    new_path = lookup()["icon"]
    assert new_path != shared and file_at(shared).is_file() and file_at(new_path).is_file()
    fetch("DELETE", "/admin/categories/qa-shared-category")
    assert not file_at(shared).exists()
    fetch("POST", "/admin/categories", 400, {"id": "qa-missing-image", "name": "QA ảnh đã bị xóa", "icon": shared})
    assert file_at(new_path).is_file()

    # Canonical assets are never deleted even when their last DB reference is gone.
    canonical = "uploads/categories/drinks.webp"
    assert file_at(canonical).is_file(), canonical
    fetch("POST", "/admin/categories", 201, {"id": "qa-canonical-category", "name": "QA ảnh mẫu", "icon": canonical})
    fetch("DELETE", "/admin/categories/qa-canonical-category/images")
    assert file_at(canonical).is_file()
    fetch("DELETE", "/admin/categories/qa-canonical-category")

    for width in (320, 375, 768, 1440):
        page.set_viewport_size({"width": width, "height": 900})
        open_edit()
        dialog = page.get_by_role("dialog", name="Sửa danh mục", exact=True)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        expect(button("Lưu danh mục")).to_be_in_viewport()
        if width == 1440:
            expect(dialog.locator(".cat-thumb--preview img")).to_be_visible()
            page.screenshot(path=out / "02-Anh-da-luu-desktop.png", animations="disabled")
        page.keyboard.press("Escape")
        finished()
        expect(button("Sửa danh mục " + name)).to_be_focused()

    # Archived SKUs still block deleting the category and its installed image.
    fetch("POST", "/admin/products", 201, {"id":"qa-cat-linked","name":"SKU QA danh mục","category":category,"price":1000,"active":True})
    fetch("DELETE", "/admin/products/qa-cat-linked")
    fetch("DELETE", "/admin/categories/" + category, 409)
    assert file_at(new_path).is_file() and lookup()["icon"] == new_path
    browser.close()
print("PASS: image-only upload/removal retries, genuine cleanup, shared/seed safety, archived SKU protection, and 5 layouts")
