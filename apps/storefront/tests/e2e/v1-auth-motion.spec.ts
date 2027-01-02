import { expect, test, type Page } from '@playwright/test';

const toggle = '.v1-login-card .acc-action-link';
const coreChunk = /\/gsap(?:-[^/]+)?\.js(?:\?|$)/;
const profile = {id: 'motion', name: 'Minh Anh', email: 'motion@example.test', phone: null};

async function fixture(page: Page, passkey = true) {
  const writes: string[] = [];
  // Headless WebKit exposes PublicKeyCredential without a credential store.
  // Only the row layout is under test here. Never synthesize a credential.
  if (passkey) await page.addInitScript(() => {
    if (!navigator.credentials) Object.defineProperty(navigator, 'credentials', {
      value: { get: async () => null },
    });
  });
  await page.route('**/api/**', async route => {
    const request = route.request(), url = new URL(request.url());
    if (request.method() === 'POST') writes.push(url.pathname);
    if (url.pathname === '/api/customer/register') return route.abort('failed');
    const json = url.pathname === '/api/customer/auth-methods' ? { passkey, origin: url.origin }
      : url.pathname === '/api/customer/login' ? {token: 'motion-fixture'}
      : url.pathname === '/api/commerce/profile' ? profile : [];
    await route.fulfill({json});
  });
  return writes;
}

async function settled(page: Page) {
  await expect(page.locator('.v1-login-main')).toBeVisible();
  await expect(page.locator('.v1-store-body.is-entering, .v1-login-main.is-switching')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

test('V1 entrance runs once and both mode changes keep the same controls and frame', async ({page}) => {
  const writes = await fixture(page);
  await page.addInitScript(() => {
    document.addEventListener('animationstart', event => {
      if (event.animationName === 'v1-auth-enter' && event.target instanceof HTMLElement) {
        const el = event.target;
        el.dataset.entrances = String(Number(el.dataset.entrances || 0) + 1);
        el.dataset.timing = [getComputedStyle(el).animationDuration, getComputedStyle(el).animationDelay].join('/');
      }
    });
  });
  const width = page.viewportSize()!.width;
  const sizes = width === 1440 ? [[1440, 900], [1920, 1080]]
    : width === 390 ? [[390, 900], [320, 640]] : [[768, 1024]];
  for (const [width, height] of sizes) {
    await page.setViewportSize({width, height});
    await page.goto('/login?ui=v1');
    const main = page.locator('.v1-login-main');
    await expect(main).toHaveAttribute('data-timing', width >= 960 ? '0.3s/0.06s' : '0.3s/0s');
    await expect(page.locator('.v1-passkey-submit')).toBeVisible();
    await settled(page);
    if (width >= 960) await expect(page.locator('.v1-store-window-frame')).toHaveAttribute('data-timing', '0.35s/0s');
    if (width < 768) await expect(main.locator('.v1-auth-generic-description')).toBeHidden();

    const samples = await page.evaluate(async selector => {
      const box = (e: Element) => e.getBoundingClientRect();
      const find = (s: string) => document.querySelector<HTMLElement>(s)!;
      const controls = ['#auth-contact', '#auth-pass', '.commerce-auth-submit'].map(find);
      const capture = () => {
        const card = box(find('.v1-store-facade')), grid = box(find('.v1-store-body'));
        const banner = box(find('.v1-store-window-frame')), door = box(find('.v1-store-door-bay'));
        const title = box(find('#v1-auth-heading')), end = box(find('.register-callout-box'));
        const group = box(find('.v1-login-main')), name = document.querySelector('.v1-name-row');
        const hint = document.querySelector('.dop-field-hint');
        return {
          frame: [card.x, card.y, card.width, card.height, banner.x, banner.y, banner.width, banner.height],
          controls: controls.map(el => [box(el).x, box(el).width, box(el).height]),
          sameNodes: controls.every(el => el.isConnected),
          centered: Math.abs(group.left + group.right - door.left - door.right) / 2,
          vertical: Math.abs(title.top + end.bottom - door.top - door.bottom) / 2,
          cluster: [grid.width, Math.abs(grid.left + grid.right - card.left - card.right) / 2],
          overflow: document.documentElement.scrollWidth - innerWidth,
          name: name ? box(name).height : 0,
          opacity: name ? Number(getComputedStyle(name).opacity) : 0,
          hintClear: !hint || Number(getComputedStyle(hint).opacity) === 0
            || box(hint).bottom <= box(controls[2]).top,
        };
      };
      const frames = [capture()];
      for (let i = 0; i < 2; i++) {
        find(selector).click();
        do {
          await new Promise(requestAnimationFrame);
          frames.push(capture());
        } while (document.querySelector('.v1-login-main.is-switching'));
      }
      return frames;
    }, toggle);

    const first = samples[0], last = samples.at(-1)!;
    expect(first.controls[0][1]).toBeLessThanOrEqual(420);
    if (width < 768) expect(first.controls[0].slice(0, 2)).toEqual([16, width - 32]);
    if (width >= 960) {
      expect(first.cluster[0]).toBeLessThanOrEqual(1160);
      expect(first.cluster[1]).toBeLessThanOrEqual(1);
      expect(first.frame[6] / first.frame[7]).toBeCloseTo(16 / 9, 2);
      expect(first.vertical).toBeLessThanOrEqual(1);
      expect(last.vertical).toBeLessThanOrEqual(1);
    }
    expect(samples.some(s => s.name > 0 && s.opacity > 0 && s.opacity < 1)).toBe(true);
    expect(samples.every(s => s.sameNodes && s.overflow <= 1 && s.centered <= 1)).toBe(true);
    expect(samples.every(s => s.hintClear)).toBe(true);
    for (const [index, original] of first.controls.entries()) {
      expect(samples.every(s => Math.abs(s.controls[index][0] - original[0]) <= 1
        && Math.abs(s.controls[index][1] - original[1]) <= 1 && s.controls[index][2] === 46)).toBe(true);
    }
    expect(Math.max(...samples.flatMap(s => s.frame.map((v, i) => Math.abs(v - first.frame[i]))))).toBeLessThanOrEqual(1);
    await expect(page.locator('#auth-name')).toHaveCount(0);
    await expect(page.locator('#v1-auth-heading')).toBeFocused();
    await expect(main).toHaveAttribute('data-entrances', '1');
  }
  expect(writes).toEqual([]);
});

test('A short checkout viewport keeps its frame and scroll range when the return link wraps below the form', async ({page}) => {
  const project = page.viewportSize()!.width;
  const writes = await fixture(page, project !== 768);
  await page.setViewportSize(project === 1440 ? {width: 375, height: 667} : {width: 320, height: 640});
  await page.goto('/login?ui=v1&redirect=%2Fcheckout');
  await settled(page);
  const back = page.locator('.commerce234-login-back');
  await expect(back).toHaveAttribute('href', '/cart');
  const geometry = () => page.locator('.v1-store-facade').evaluate(card => [
    card.getBoundingClientRect().height, document.documentElement.scrollHeight,
    card.querySelector('form')!.getBoundingClientRect().height,
  ]);
  const before = await geometry();
  for (const mode of ['register', 'login']) {
    await page.locator(toggle).click();
    await expect(page).toHaveURL(u => u.pathname === '/' + mode && u.searchParams.get('redirect') === '/checkout');
    await settled(page);
    const after = await geometry();
    expect(after.every((size, i) => Math.abs(size - before[i]) <= 1)).toBe(true);
    await page.evaluate(() => window.scrollTo({top: document.documentElement.scrollHeight, behavior: 'instant'}));
    await expect.poll(() => back.evaluate(link => {
      const dock = document.querySelector('.mobile-bnav')!.getBoundingClientRect();
      return link.getBoundingClientRect().bottom - dock.top;
    })).toBeLessThanOrEqual(0);
    await back.click({trial: true});
  }
  expect(writes).toEqual([]);
});

test('Rapid reversals and live reduced motion settle to the selected route and preserve intent', async ({page}) => {
  const writes = await fixture(page, false);
  await page.goto('/login?ui=v1&redirect=%2Fprepaid%23nhan-the&intent=prepaid-claim');
  await settled(page);
  await page.locator('#auth-contact').fill(profile.email);
  await page.locator('#auth-pass').fill('fixture-password');
  await page.locator('.login-eye-btn').click();
  await expect(page.locator('#auth-pass')).toBeFocused();
  await page.evaluate(async selector => {
    for (let i = 0; i < 7; i++) {
      document.querySelector<HTMLButtonElement>(selector)!.click();
      await new Promise(requestAnimationFrame);
    }
  }, toggle);
  await expect(page).toHaveURL(url => url.pathname === '/register' && url.searchParams.get('intent') === 'prepaid-claim'
    && url.searchParams.get('redirect') === '/prepaid#nhan-the');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await settled(page);
  await expect(page.locator('#auth-name')).toHaveCount(1);
  await expect(page.locator('#auth-contact')).toHaveValue(profile.email);
  await expect(page.locator('#auth-pass')).toHaveValue('');
  await expect(page.locator('#auth-pass')).toHaveAttribute('type', 'password');
  await expect(page.locator('#register-password-requirement')).toHaveText('Tối thiểu 12 ký tự (chỉ kiểm tra độ dài).');
  await page.keyboard.press('Tab');
  await expect(page.locator('#auth-name')).toBeFocused();
  await page.locator(toggle).click();
  await expect(page.locator('#auth-name')).toHaveCount(0);
  await expect(page.locator('.v1-login-card .dop-field-error')).toHaveCount(0);
  await expect(page.locator('.login-description')).toBeVisible();
  await expect(page.locator('#auth-contact')).toHaveCSS('transition-duration', '0s');
  expect(await page.locator('.v1-login-main').evaluate(el => el.getAnimations({subtree: true}).length)).toBe(0);
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await expect(page.locator('.v1-login-main')).toHaveCSS('animation-name', 'none');
  expect(writes).toEqual([]);
});

test('Cold GSAP cannot block Enter or replay a lost registration on recovery', async ({page}) => {
  const writes = await fixture(page, false);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let chunks = 0;
  await page.route(coreChunk, async route => { chunks++; await gate; await route.continue(); });
  try {
    await page.goto('/register?ui=v1&redirect=%2Fcheckout', {waitUntil: 'domcontentloaded'});
    await expect.poll(() => chunks).toBe(1);
    await page.locator('#auth-name').fill(profile.name);
    await page.keyboard.press('Enter');
    await expect(page.locator('#auth-contact')).toBeFocused();
    await page.keyboard.type(profile.email);
    await page.keyboard.press('Enter');
    await expect(page.locator('#auth-pass')).toBeFocused();
    await page.locator('#auth-pass').fill('motion-test-password');
    await page.keyboard.press('Enter');
    const submit = page.locator('.commerce-auth-submit');
    await expect(submit).toHaveAttribute('data-phase', 'recovery');
    await submit.click();
    // Firefox can hold the load event until the blocked GSAP request finishes.
    // Verify the route and the usable recovery form while the gate is still shut.
    await expect.poll(() => {
      const url = new URL(page.url());
      return [url.pathname, url.searchParams.get('redirect')];
    }).toEqual(['/login', '/checkout']);
    await expect(page.locator('#v1-auth-heading')).toHaveText('Đăng nhập');
    await expect(submit).toBeEnabled();
    await expect(page.locator('#auth-contact')).toHaveValue(profile.email);
    await expect(page.locator('#auth-pass')).toHaveValue('');
  } finally {
    release();
  }
  await settled(page);
  await expect(page.locator('.v1-login-main')).toHaveCSS('opacity', '1');
  expect(writes).toEqual(['/api/customer/register']);
});

test('Reduced motion on entry skips GSAP, including the first mode switch', async ({page}) => {
  const writes = await fixture(page);
  await page.emulateMedia({reducedMotion: 'reduce'});
  const chunks: string[] = [];
  page.on('request', request => { if (coreChunk.test(request.url())) chunks.push(request.url()); });
  await page.goto('/register?ui=v1');
  const root = page.locator('.v1-store-body');
  await settled(page);
  await page.locator(toggle).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#v1-auth-heading')).toBeFocused();
  await expect(page.locator('#v1-auth-heading')).toHaveCSS('transition-property', 'none');
  await expect(page.locator('.v1-passkey-submit')).toBeVisible();
  await expect(page.locator('.v1-name-row, .is-switching, .is-entering')).toHaveCount(0);
  expect(await root.evaluate(el => el.getAnimations({subtree: true}).length)).toBe(0);
  expect(chunks).toEqual([]);
  expect(writes).toEqual([]);
});

test('A late Passkey response expands one row and a focused field immediately ends the transition', async ({page}) => {
  const writes = await fixture(page);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/customer/auth-methods', async route => { await gate; await route.fallback(); });
  await page.goto('/login?ui=v1', {waitUntil: 'domcontentloaded'});
  await settled(page);
  await expect(page.locator('.v1-passkey-row')).toHaveCount(0);
  await page.evaluate(() => {
    const root = document.querySelector<HTMLElement>('.v1-login-main')!;
    const track = () => {
      const row = root.querySelector<HTMLElement>('.v1-passkey-row');
      if (row && row.offsetHeight > 0 && row.offsetHeight < row.scrollHeight) {
        root.dataset.reflow = 'true';
        return;
      }
      if (root.isConnected) requestAnimationFrame(track);
    };
    track();
  });
  release();
  await expect(page.locator('.v1-login-main')).toHaveAttribute('data-reflow', 'true');
  await expect(page.locator('.v1-passkey-row')).toHaveCSS('opacity', '1');
  await page.evaluate(async selector => {
    document.querySelector<HTMLButtonElement>(selector)!.click();
    await new Promise(requestAnimationFrame);
    document.querySelector<HTMLInputElement>('#auth-name')!.focus();
  }, toggle);
  await expect(page.locator('#auth-name')).toBeFocused();
  await expect(page.locator('.v1-passkey-row, .v1-login-main.is-switching')).toHaveCount(0);
  await expect(page.locator('.v1-name-row')).toHaveCSS('opacity', '1');
  await expect(page.locator('.v1-name-row')).toHaveCSS('overflow', 'visible');
  expect(writes).toEqual([]);
});

test('A late Passkey never takes over an existing password or registration target', async ({page}) => {
  const writes = await fixture(page);
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({reducedMotion});
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/customer/auth-methods', async route => { await pending; await route.fallback(); }, {times: 1});
    await page.goto('/login?ui=v1', {waitUntil: 'domcontentloaded'});
    await settled(page);
    await expect(page.locator('.v1-passkey-submit')).toHaveCount(0);
    const link = page.locator(toggle);
    const box = (await link.boundingBox())!;
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('.v1-login-main')!;
      const targets = Array.from(root.querySelectorAll('#auth-contact, #auth-pass, .commerce-auth-submit, .acc-action-link'));
      const top = targets.map(el => el.getBoundingClientRect().top);
      const track = () => {
        const delta = Math.max(...targets.map((el, i) => Math.abs(el.getBoundingClientRect().top - top[i])));
        root.dataset.shift = String(Math.max(delta, Number(root.dataset.shift || 0)));
        const row = root.querySelector<HTMLElement>('.v1-passkey-row');
        if (root.isConnected && (!row || row.style.height || getComputedStyle(row).opacity !== '1')) {
          requestAnimationFrame(track);
        } else root.dataset.tracked = 'true';
      };
      track();
    });
    release();
    await expect(page.locator('.v1-passkey-submit')).toBeEnabled();
    const main = page.locator('.v1-login-main');
    await expect(main).toHaveAttribute('data-tracked', 'true');
    expect(Number(await main.getAttribute('data-shift'))).toBeLessThanOrEqual(1);
    // A locator click would silently follow a moving link.
    await page.mouse.click(x, y);
    await expect(page.locator('#auth-name')).toBeVisible();
    expect(writes).toEqual([]);
  }
});

test('A negative reply preserves the aimed action and releases unused space after pointer exit', async ({page}) => {
  const writes = await fixture(page);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/customer/auth-methods', async route => {
    await pending;
    await route.fulfill({json: {passkey: false}});
  });
  await page.goto('/login?ui=v1', {waitUntil: 'domcontentloaded'});
  await settled(page);
  const link = page.locator(toggle);
  await link.hover();
  const box = (await link.boundingBox())!;
  const response = page.waitForResponse('**/customer/auth-methods');
  release();
  await (await response).finished();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expect(page.locator('.v1-passkey-submit')).toHaveCount(0);
  expect(Math.abs((await link.boundingBox())!.y - box.y)).toBeLessThanOrEqual(1);
  await page.mouse.move(1, 1);
  await expect(page.locator('.v1-passkey-slot')).toHaveCount(0);
  await expect(page.locator('.commerce-auth-submit')).toBeEnabled();
  expect(writes).toEqual([]);
});

test('Name, email and password examples are lighter than typed values and still readable', async ({page}) => {
  await fixture(page, false);
  await page.goto('/login?ui=v1');
  for (const ids of [['auth-contact', 'auth-pass'], ['auth-name', 'auth-contact']]) {
    await settled(page);
    const samples = await page.locator('.v1-login-card input[placeholder]').evaluateAll(inputs => {
      const ctx = document.createElement('canvas').getContext('2d')!;
      const luminance = (color: string) => {
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b] = Array.from(ctx.getImageData(0, 0, 1, 1).data, v => v / 255)
          .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      return inputs.map(el => {
        const style = getComputedStyle(el), hint = getComputedStyle(el, '::placeholder');
        const example = luminance(hint.color) + 0.05;
        return {id: el.id, opacity: hint.opacity, contrast: (luminance(style.backgroundColor) + 0.05) / example,
          separation: example / (luminance(style.color) + 0.05)};
      });
    });
    expect(samples.map(x => x.id)).toEqual(ids);
    for (const sample of samples) {
      expect(sample.opacity).toBe('1');
      expect(sample.contrast).toBeGreaterThanOrEqual(4.5);
      expect(sample.separation).toBeGreaterThan(2);
    }
    if (ids[0] === 'auth-contact') await page.locator(toggle).click();
  }
});

test('The auth dock clears checkout registration on a short phone, including validation', async ({page}) => {
  const writes = await fixture(page);
  const width = page.viewportSize()!.width;
  await page.setViewportSize(width === 1440 ? {width: 320, height: 568}
    : width === 768 ? {width: 360, height: 600} : {width: 390, height: 640});
  await page.goto('/register?ui=v1&redirect=%2Fcheckout');
  await settled(page);
  const submit = page.locator('.commerce-auth-submit');
  const check = () => submit.evaluate(el => {
    const r = el.getBoundingClientRect(), dock = document.querySelector('.mobile-bnav')!.getBoundingClientRect();
    return r.height === 46 && r.bottom <= Math.min(innerHeight, dock.top)
      && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
  expect(await check()).toBe(true);
  await submit.click();
  await expect(page.locator('#auth-contact-error')).toBeVisible();
  await page.evaluate(() => window.scrollTo({top: document.documentElement.scrollHeight, behavior: 'instant'}));
  await expect.poll(check).toBe(true);
  await expect(page.locator('.commerce234-login-back')).toBeInViewport({ratio: 1});
  const dock = page.locator('.mobile-bnav--auth');
  const bounds = await dock.evaluate(el => {
    const r = el.getBoundingClientRect();
    return {
      endGap: Math.abs(r.bottom - innerHeight),
      clear: document.querySelector('.commerce234-login-back')!.getBoundingClientRect().bottom <= r.top,
      allVisible: [...el.querySelectorAll('.bnav-item')].every(item => {
        const b = item.getBoundingClientRect();
        return b.bottom <= innerHeight && item.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
      }),
    };
  });
  expect(bounds.endGap).toBeLessThanOrEqual(1);
  expect(bounds.clear && bounds.allVisible).toBe(true);
  expect(writes).toEqual([]);
});

test.describe('Touch and the visual viewport', () => {
  test.use({hasTouch: true, isMobile: true});
  test('Blur cannot swallow submit and the fixed CTA clears the focused password and its hint', async ({page}) => {
    const writes = await fixture(page);
    const projectWidth = page.viewportSize()!.width;
    const width = projectWidth === 390 ? 320 : projectWidth === 768 ? 390 : 540;
    await page.setViewportSize({width, height: width === 320 ? 640 : 844});
    await page.goto('/register?ui=v1');
    await settled(page);
    const email = page.locator('#auth-contact'), password = page.locator('#auth-pass');
    const submit = page.locator('.commerce-auth-submit');
    await page.locator('#auth-name').fill(profile.name);
    await email.fill('invalid');
    const before = (await submit.boundingBox())!;
    await submit.tap();
    await expect(email).toBeFocused();
    await expect(page.locator('#auth-contact-error')).toBeVisible();
    await expect(page.locator('#auth-pass-error')).toBeVisible();
    await email.fill(profile.email);
    await email.press('Enter');
    await expect(password).toBeFocused();
    await password.fill('short');
    await page.evaluate(() => {
      const visual = window.visualViewport!;
      Object.defineProperty(visual, 'height', {configurable: true, get: () => 370});
      visual.dispatchEvent(new Event('resize'));
    });
    await expect(submit).toHaveCSS('position', 'fixed');
    await expect.poll(() => page.evaluate(() => {
      const box = (s: string) => document.querySelector(s)!.getBoundingClientRect();
      const field = box('.dop-password-field'), button = box('.commerce-auth-submit');
      return field.bottom < button.top && field.top >= box('.commerce-header').bottom
        && button.bottom <= window.visualViewport!.height;
    })).toBe(true);
    const after = (await submit.boundingBox())!;
    expect(Math.abs(after.width - before.width)).toBeLessThanOrEqual(1);
    expect(after.height).toBe(46);
    const eye = page.locator('.login-eye-btn');
    await eye.tap();
    await expect(password).toBeFocused();
    await expect(password).toHaveAttribute('type', 'text');
    await expect(eye).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Tab');
    await expect(eye).toBeFocused();
    await page.keyboard.press('Space');
    await expect(password).toHaveAttribute('type', 'password');
    await expect(eye).toBeFocused();
    expect(writes).toEqual([]);
  });
});
