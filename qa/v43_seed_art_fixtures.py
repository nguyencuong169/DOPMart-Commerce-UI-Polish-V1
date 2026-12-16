"""Read the checked-in demo catalog and compare its API pack silhouettes."""
import csv
import re
from collections import defaultdict
from v43_detail_fixtures import assets

sql=(assets/"prisma/dml.sql").read_text()
product_lines=sql.split('INSERT INTO "Product"')[1].split('ON CONFLICT')[0]
products={}
for line in product_lines.splitlines():
    if not line.lstrip().startswith("('sku-"):
        continue
    v=next(csv.reader([line.strip().lstrip("(").rstrip(",) ")], quotechar="'", skipinitialspace=True))
    products[v[0]]=dict(id=v[0],name=v[1],unit=v[2],category=v[10],price=int(v[13]),imagePath="/"+v[17],inventory={"availableQuantity":40,"quantity":40})
items=defaultdict(list)
for combo,sku in re.findall(r"'ci-demo-[^']+', '(combo-demo-[^']+)', '(sku-[^']+)'",sql):
    items[combo].append({"productId":sku,"qty":1})
assert len(items)==8
names=dict(re.findall(r"'(combo-demo-[^']+)',\s*'CB-[^']+',\s*'([^']+)'",sql))
combos=[dict(id=k,name=names[k],unit="Combo",category="combo",price=49000,inventory={"availableQuantity":10},comboItems=v) for k,v in items.items()]
cats=[{"id":k,"name":k} for k in {v["category"] for v in (*products.values(),*combos)}]
payload={"/api/products":[*products.values(),*combos],"/api/categories":cats}

# Project independently sampled image pixels through the actual image box.
# Assert on the original art window, not on the intentionally masked reflection.
probe="""img=>{
 const window=img.closest('.ground-art-window').getBoundingClientRect(),r=img.getBoundingClientRect();
 const canvas=document.createElement('canvas'); const s=384; canvas.width=canvas.height=s;
 const ctx=canvas.getContext('2d'); ctx.drawImage(img,0,0,s,s);
 const data=ctx.getImageData(0,0,s,s).data;
 let minX=s,minY=s,maxX=0,maxY=0;
 for(let y=0;y<s;y++)for(let x=0;x<s;x++)if(data[(y*s+x)*4+3]>=40){
   minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x+1);maxY=Math.max(maxY,y+1);
 }
 const losses=[window.left-(r.left+r.width*minX/s),window.top-(r.top+r.height*minY/s),
              r.left+r.width*maxX/s-window.right,r.top+r.height*maxY/s-window.bottom];
 return {url:img.currentSrc,losses,footLoss:losses[3]};
}"""

def configure(page):
    page.route("**/api/**",lambda r:r.fulfill(json=payload.get(urlparse(r.request.url).path,[])))
    page.route("**/uploads/**",lambda r:r.fulfill(path=assets/urlparse(r.request.url).path.lstrip("/")))
