import {expect,test} from '@playwright/test';
const slides=[{theme:'brand',category:null,art:'premium-snack'},{theme:'break',category:'drinks',art:'premium-drinks'},{theme:'value',category:'noodles',art:'premium-noodles'}] as const;
for(const design of ['v1','v3'] as const){
  test('Knockout Tape '+design+' keeps each slide legible and contained',async ({page})=>{
    await page.route('**/api/**',route=>route.fulfill({json:[]}));
    await page.emulateMedia({reducedMotion:'reduce'});
    for(const width of (design==='v1' ? [320,390,430,768,960,1024,1280,1440,1920] : [320,390,768,1440])){
      await page.setViewportSize({width,height:900});
      await page.goto('/?ui='+design);
      await expect(page.locator('html')).toHaveAttribute('data-storefront-design',design);
      const hero=page.locator('#hero-section'), banner=hero.locator('.campaign-banner');
      for(const [index,slide] of slides.entries()){
        const tab=hero.locator('.campaign-tab').nth(index);
        if(index){
          if(await tab.isVisible())await tab.click();
          else await hero.getByRole('button',{name:'Slide sau',exact:true}).click();
        }
        await expect(banner).toHaveAttribute('data-theme',slide.theme);
        await expect(hero.locator('.campaign-pack')).toHaveAttribute('src',new RegExp(slide.art));
        await expect.poll(()=>hero.locator('.campaign-pack').evaluate((el:HTMLImageElement)=>el.complete&&el.naturalWidth>0)).toBe(true);
        await expect(hero.locator('.campaign-title-primary')).toBeVisible();
        await expect(hero.locator('.campaign-accent-text')).toBeVisible();
        const result=await hero.evaluate(el=>{
          const rect=(s:string)=>el.querySelector(s)!.getBoundingClientRect();
          const copy=rect('.campaign-copy');
          const headline=rect('.campaign-title-primary'),tape=rect('.campaign-accent'),pill=el.querySelector<HTMLElement>('.campaign-philosophy')!;
          const pillRect=pill.getBoundingClientRect(),pillVisible=pillRect.width>0;
          const within=(r:DOMRect)=>r.left>=copy.left-10&&r.right<=copy.right+4;
          const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
          const ctx=canvas.getContext('2d')!;
          const l=(color:string)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i]!,0);};
          const ratio=(s:string)=>{const c=getComputedStyle(el.querySelector(s)!);const a=l(c.color),b=l(c.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);};
          return { pillVisible, headline:within(headline),tape:within(tape),pill:within(pillRect),pillChildren:[...pill.children].every(child=>child.getBoundingClientRect().right<=pillRect.right+1),pillScroll:pill.scrollWidth<=pill.clientWidth+1,document:document.documentElement.scrollWidth<=innerWidth,
            tapeContrast:ratio('.campaign-accent'),eyebrowContrast:ratio('.campaign-eyebrow'),highlightContrast:ratio('.campaign-philosophy-highlight'), mobileCtaColor: getComputedStyle(el.querySelector('.campaign-mobile-cta') ?? el.querySelector('.campaign-cta')!).color, paperColor: getComputedStyle(el).getPropertyValue('--campaign-copy').trim()};
        });
        expect(result.headline,design+' '+slide.theme+' @'+width+' headline').toBe(true);
        expect(result.tape,design+' '+slide.theme+' @'+width+' tape').toBe(true);
        if (design==='v1' || width>=768) expect(result.pillVisible&&result.pill&&result.pillChildren&&result.pillScroll,design+' '+slide.theme+' @'+width+' slogan').toBe(true);
        else {expect(result.pillVisible).toBe(false);expect(result.mobileCtaColor).toBe('rgb(255, 255, 255)');}
        expect(result.document).toBe(true);
        expect(result.tapeContrast,design+' '+slide.theme+' @'+width+' tape contrast').toBeGreaterThanOrEqual(4.5);expect(result.eyebrowContrast,design+' '+slide.theme+' @'+width+' eyebrow contrast').toBeGreaterThanOrEqual(4.5);if(result.pillVisible)expect(result.highlightContrast,design+' '+slide.theme+' @'+width+' slogan contrast').toBeGreaterThanOrEqual(4.5);
        await expect(hero.locator('.campaign-pack')).toHaveCSS('animation-name','none');
      }
      await hero.locator('.campaign-cta:visible').click();
      await expect(page).toHaveURL(url=>url.pathname==='/products'&&url.searchParams.get('category')==='noodles');
    }
  });
}
