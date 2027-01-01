import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pages = new URL('../src/pages/', import.meta.url);
const source = (name: string) => readFileSync(new URL(name, pages), 'utf8');

describe('Storefront V1 responsive form sheet contract', () => {
  it('uses the shared lifecycle in every current eligible page', () => {
    const expected = ['AccountPage.vue','CatalogPage.vue','OrdersPage.vue','PrepaidCardsPage.vue','SellerConsolePage.vue'];
    const actual = readdirSync(pages).filter(name => name.endsWith('.vue') && source(name).includes('DopResponsiveFormSheet')).sort();
    expect(actual).toEqual(expected);
    for (const name of expected) {
      // Never reintroduce a raw dialog or manual showModal in a V1 form page.
      // Seller has a guarded V2/V3 dynamic legacy host, not a raw native template.
      expect(source(name)).not.toMatch(/<dialog\b|\.showModal\s*\(/);
    }
    expect(source('PrepaidCardsPage.vue')).toContain('showroomCompact && visiblePlans.length>4');
    expect(source('AccountPage.vue')).toContain(':inline="!v2" title-id="acct-address-editor-heading"');
  });

  it('keeps the deliberate page-level image dialog separate', () => {
    const raw = readdirSync(pages).filter(name => name.endsWith('.vue') && /<dialog\b|\.showModal\s*\(/.test(source(name)));
    expect(raw).toEqual(['ProductDetailPage.vue']);
  });
  it('requires a reviewed exception for any other component that owns a native dialog', () => {
    const root = new URL('../src/components/', import.meta.url);
    const files = (dir: URL): string[] => readdirSync(dir,{withFileTypes:true}).flatMap(entry => {
      if(entry.isDirectory())return files(new URL(entry.name+'/',dir)).map(name=>entry.name+'/'+name);
      return entry.name.endsWith('.vue')?[entry.name]:[];
    });
    const direct = files(root).filter(name => /<dialog\b|\.showModal\s*\(|role="dialog"/.test(readFileSync(new URL(name,root),'utf8'))).sort();
    expect(direct).toEqual([
      'ClassifiedFeed.vue','MobileBnav.vue','MobileDrawer.vue','ProductCard.vue',
      'common/CustomerNav.vue','common/DopResponsiveFormSheet.vue','common/GroupReadyDialog.vue',
      'common/NotificationInbox.vue','common/V1ConfirmationDialog.vue','home/HomeConnectPostDialog.vue',
      'seller/SellerDiscardDialog.vue','seller/SellerRulesDialog.vue',
    ].sort());
  });

});
