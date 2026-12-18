"""API-shaped test fixtures; checked-in artwork, no real orders."""
import os
from pathlib import Path
from urllib.parse import urlparse

root = os.getenv("V43_URL", "http://127.0.0.1:5175")
assert urlparse(root).hostname in ("localhost", "127.0.0.1", "::1")
assets = Path(__file__).resolve().parents[1] / "apps/api"
shots = Path(os.getenv("V43_DETAIL_SHOTS", "/tmp/v43-detail-shots"))
def image(sku, file):
    return f"/uploads/products/{sku}/{file}"
def row(sku,name,unit,file,price,category="drinks",units=None,stock=4):
    return dict(id=sku,name=name,unit=unit,desc=f"{unit}.",price=price,category=category,
                imagePath=image(sku,file),units=units or [],inventory={"availableQuantity":stock})
def drinkunit(name,file,price,m):
    return dict(id=f"rb-{m}",name=name,price=price,multiplier=m,isDefault=m==1,imagePath=image("sku-04990",file))
products = [
    row("sku-00355","TH true MILK ít đường","Hộp 180ml","box.webp",9200),
    row("sku-04990","Red Bull","Lon 250ml","can.webp",15000,
        units=[drinkunit("Lon 250ml","can.webp",15000,1),drinkunit("Lốc 3 lon 250ml","pack.webp",42500,3),
               drinkunit("Lốc 6 lon 250ml","pack.webp",84000,6)]),
    row("sku-00362","TH true MILK ít đường","Hộp 110ml","box.webp",6700),
    row("sku-03188","Kẹo dẻo Zoo Jelly","Gói 100g","packshot.webp",10700,"candy"),
]


def choose_unit(scope, name):
    """Pick a sale unit on Detail: a dropdown on phones, option cards on wide screens."""
    select = scope.locator(".sale-unit-select select")
    if select.is_visible():
        label = next(t for t in select.locator("option").all_inner_texts() if name in t)
        select.select_option(label=label)
    else:
        scope.locator(".sale-unit-options").get_by_role("button", name=name, exact=False).click()
