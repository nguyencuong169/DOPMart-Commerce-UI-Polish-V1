"""Interleaved ZIP/Storefront mood-transition timing; use only loopback fixtures.
RAF gaps measure main-thread frame opportunities, not physical display frames.
"""
import json
import math
import os
from statistics import median
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

assert os.environ.get("DOP_STOREFRONT_DESIGN_FIXTURE") == "1"
urls = {k: os.environ["DOP_MOTION_" + k.upper()] for k in ("mock", "before", "after")
        if os.environ.get("DOP_MOTION_" + k.upper())}
assert urls and all(urlsplit(url).hostname == "127.0.0.1" for url in urls.values())
runs = int(os.environ.get("DOP_MOTION_RUNS", "7"))
modes = [(1440,1),(390,4)]
labels = {"mock":(('[aria-label="Chọn mood"]'),".swap"), "before":(".v2-mood-tabs",".v2-mood-pack"),
          "after":(".v2-mood-tabs",".v2-mood-pack")}
sample_js = """([tabsSel, artSel])=>{
  const wrap=document.querySelector(tabsSel);
  const layer=document.querySelectorAll(artSel)[1];
  let end, rafTimes=[], eventClock, first;
  const frame=(t)=>{
    rafTimes.push(t);
    if(t<eventClock+360 || (end===undefined && t<eventClock+1400)) requestAnimationFrame(frame);
  };
  const onEnd=event=>{
    if(event.target===layer && event.propertyName==='transform' && eventClock!==undefined) end=performance.now()-eventClock;
  };
  const onStart=event=>{
    if(event.target===layer && event.propertyName==='transform' && eventClock!==undefined) first=performance.now()-eventClock;
  };
  layer.addEventListener('transitionstart',onStart);
  layer.addEventListener('transitionend',onEnd);
  window.moodBenchmark=new Promise(resolve=>{
    wrap.addEventListener('click',()=>{
      eventClock=performance.now();
      performance.mark('v2-mood-click');
      requestAnimationFrame(frame);
      const finish=()=>{
        if (end===undefined && performance.now()-eventClock<1600) {setTimeout(finish,35);return;}
        const gaps=rafTimes.slice(1).map((t,i)=>t-rafTimes[i]).filter(delta=>delta>0);
        resolve({start:first??null,end:end??null,gaps,frames:rafTimes.length});
      };
      setTimeout(finish,440);
    },{once:true,capture:true});
  });
}"""

def percentile(values, pct):
    return sorted(values)[max(0,math.ceil(len(values)*pct)-1)]

with sync_playwright() as p:
    gpu = os.environ.get("DOP_MOTION_GPU") == "1"
    browser=p.chromium.launch(executable_path=os.environ["CHROME"],
                              args=["--no-sandbox","--disable-dev-shm-usage","--no-proxy-server"] + ([] if gpu else ["--disable-gpu"]))
    sys=browser.new_browser_cdp_session().send("SystemInfo.getInfo")
    print(json.dumps({"gpu_requested":gpu,"compositing":sys["gpu"].get("featureStatus",{}).get("gpu_compositing")}),flush=True)
    for width, throttle in modes:
        groups={key:[] for key in urls}
        for i in range(runs):
            turns=list(urls)
            turns=turns[i%len(turns):]+turns[:i%len(turns)]
            for key in turns:
                context=browser.new_context(viewport={"width":width,"height":900},has_touch=width<600,
                                            is_mobile=width<600,service_workers="block")
                page=context.new_page()
                cdp=context.new_cdp_session(page)
                cdp.send("Emulation.setCPUThrottlingRate", {"rate":throttle})
                if key == "mock" and width < 600:
                    page.add_init_script("""new MutationObserver((_,o)=>{if(!document.head)return;o.disconnect();const meta=document.createElement('meta');meta.name='viewport';meta.content='width=device-width,initial-scale=1';document.head.prepend(meta) }).observe(document,{childList:true,subtree:true})""")
                page.goto(urls[key],wait_until="domcontentloaded")
                tabs, art=labels[key]
                target=page.get_by_role("button",name="Chạy deadline",exact=True)
                expect(target).to_be_visible(timeout=12000)
                target.evaluate("""(el,y)=>{const stage=el.closest('section');window.scrollTo({top:scrollY+stage.getBoundingClientRect().top-y,behavior:'instant'})}""",70)
                target.scroll_into_view_if_needed()
                # Same input state for both: first click on a fresh page, font loaded and the target pack decoded.
                page.wait_for_function("s=>[...document.querySelectorAll(s+' img')].slice(0,2).length===2 && [...document.querySelectorAll(s+' img')].slice(0,2).every(i=>i.complete && i.naturalWidth>0)",arg=art)
                page.evaluate("async s=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll(s+' img')].slice(0,2).map(i=>i.decode()));}",art)
                page.wait_for_timeout(250)
                page.evaluate(sample_js,[tabs,art])
                target.click()
                value=page.evaluate("window.moodBenchmark")
                assert value["end"] is not None and value["start"] is not None and value["gaps"], (key,width,value)
                groups[key].append(value)
                context.close()
        for key, samples in groups.items():
            gaps=[g for x in samples for g in x["gaps"]]
            print(json.dumps(dict(width=width,cpu=throttle,build=key,samples=runs,
                    start_ms=round(median(x["start"] for x in samples)),
                    settle_ms=round(median(x["end"] for x in samples)),
                    gap_p95_ms=round(percentile(gaps,.95),1),
                    long_pct=round(100*sum(g>25 for g in gaps)/len(gaps),1),
                    frames=len(gaps))),flush=True)
    browser.close()
