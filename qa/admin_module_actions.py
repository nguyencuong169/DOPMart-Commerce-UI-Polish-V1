"""Open the visible Admin module action, preserving both desktop and mobile coverage."""
import re

from playwright.sync_api import expect

def open_module_action(page, label):
    # Let resize and Vue flush before choosing between the two responsive surfaces.
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    trigger = page.locator("#pos-module-actions-trigger")
    side_action = page.locator(".pos-module-nav").get_by_role("button", name=label, exact=True)
    expect(trigger.or_(side_action)).to_be_visible()
    if trigger.is_visible():
        trigger.click()
        sheet = page.get_by_role("dialog", name=re.compile(r"^Tác vụ:"))
        sheet.get_by_role("button", name=label, exact=True).click()
        expect(sheet).to_have_count(0)
    else:
        side_action.click()
