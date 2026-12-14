export type ItemId = number | string

interface ProductSeed {
 name: string
 unit: string
 price: number
 cat: number
 shop: number
 desc: string
}

export interface Product extends ProductSeed {
 id: number
 theme: number
 facts: number[]
 amount: string
 originalPrice?: number
 parts?: never
}

interface ComboSeed {
 key: string
 name: string
 price?: number
 parts: number[]
}

export interface Combo extends ComboSeed {
 unit: string
 price: number
 originalPrice: number
}

const snacks: ProductSeed[] = [
 {name:'Snack khoai tây',unit:'Gói 60 g',price:12000,cat:1,shop:0,desc:'Khoai tây cắt lát gợn sóng, giòn rụm, phủ một lớp muối mỏng.'},
 {name:'Trà đào',unit:'Lon 330 ml',price:15000,cat:3,shop:1,desc:'Trà đen thơm nhẹ, có vị đào chín. Ướp lạnh rồi mở lon ngay giờ nghỉ trưa.'},
 {name:'Bánh xốp sô-cô-la',unit:'Gói 45 g',price:10000,cat:2,shop:2,desc:'Từng lớp bánh xốp xen kẽ kem ca cao, bọc ngoài bằng sô-cô-la sữa.'},
 {name:'Rong biển giòn',unit:'Gói 20 g',price:14000,cat:1,shop:0,desc:'Lá rong biển nướng giòn, rắc mè rang và một chút muối biển.'},
 {name:'Hạt điều rang',unit:'Gói 80 g',price:29000,cat:4,shop:0,desc:'Hạt điều rang vàng, bùi và hơi mặn. Túi có khóa kéo tiện để trong ngăn bàn.'},
 {name:'Cà phê sữa',unit:'Lon 250 ml',price:18000,cat:3,shop:1,desc:'Vị cà phê đậm quyện cùng sữa ngọt. Lắc nhẹ trước khi uống và dùng lạnh.'},
 {name:'Bánh quy hạt sô-cô-la',unit:'Gói 75 g',price:16000,cat:2,shop:2,desc:'Bánh quy bơ giòn với những hạt sô-cô-la nhỏ. Hợp với một ly cà phê sữa.'},
 {name:'Khô gà lá chanh',unit:'Gói 80 g',price:25000,cat:4,shop:0,desc:'Khô gà xé sợi tẩm ớt cay nhẹ, thơm sả và lá chanh.'}
]
const categories=['Tất cả','Snack','Bánh ngọt','Đồ uống','Hạt và đồ khô']
const stores=[
 {name:'Bếp Nhà Mây',cover:7,type:'Snack, hạt và đồ khô'},
 {name:'Trạm Giải Khát',cover:1,type:'Nước ngọt, trà và cà phê'},
 {name:'Tiệm Bánh Bơ',cover:6,type:'Bánh quy và bánh xốp'}
]
const samples=[
 {type:'Cần bán',title:'Giá đỡ laptop gấp gọn',body:'Mình đổi bàn làm việc nên để lại giá đỡ nhôm, còn đủ hộp. Giá 80.000đ, có thể xem vào giờ trưa.',contact:'Hà · Phòng Thiết kế, tầng 3'},
 {type:'Tặng đồ',title:'Tặng hai chậu trầu bà nhỏ',body:'Cây đã ra rễ, hợp để cạnh cửa sổ. Bạn nào muốn nhận thì ghé mình trước khi tan làm nhé.',contact:'An · Phòng Kế toán, tầng 5'},
 {type:'Cần mua',title:'Tìm mua vợt cầu lông',body:'Mình đang tìm một cây vợt nhẹ cho người mới tập. Ngân sách khoảng 300.000đ.',contact:'Nam · Phòng Kỹ thuật, tầng 2'}
]
const themes=[
 ['#16316c','#2d74bc','#398bdd','#336eba'],
 ['#111113','#343436','#cd162b','#07070a'],
 ['#4c071c','#9b3349','#c4395a','#822340'],
 ['#51545a','#a7aaaf','#d51b39','#16171a'],
 ['#102f49','#18826a','#427c29','#09614e'],
 ['#47231b','#ab704e','#aa6036','#763e28'],
 ['#17365f','#5b92b3','#e32138','#295c78'],
 ['#101833','#384486','#c72841','#1a254e']
]
const flavors: [string, number, string, number[]][] = [
 ['DOP Classic',12000,'Cola vị nguyên bản với lớp bọt ga sảng khoái. Ngon nhất khi ướp lạnh, ăn kèm khoai tây giòn.',[150,0,30,41,0]],
 ['DOP Zero Sugar',12000,'Vị cola đậm, không đường. Mở lon thật lạnh và nhâm nhi cùng đồng nghiệp trong giờ nghỉ.',[0,0,40,0,0]],
 ['DOP Cherry',14000,'Vị anh đào chua dịu kết hợp cùng cola thơm ngọt. Thêm vài viên đá để thưởng thức.',[160,0,28,40,0]],
 ['DOP Diet',12000,'Cola vị nhẹ, không đường và ít năng lượng. Thử cùng bánh xốp sô-cô-la cho bữa xế.',[1,0,35,0,0]],
 ['DOP Lime',14000,'Vị chanh xanh thanh mát trong từng ngụm cola. Hợp với một phần khô gà lá chanh.',[135,0,31,34,0]],
 ['DOP Vanilla',15000,'Hương vani mềm dịu, hậu vị caramel. Dùng lạnh cùng vài chiếc bánh quy giòn.',[145,0,32,36,0]],
 ['DOP Crystal',14000,'Soda trong veo với bọt ga nhỏ và hương cam quýt thoảng nhẹ. Uống lạnh để cảm nhận vị thanh mát.',[132,0,25,33,0]],
 ['DOP Cola',15000,'Cola đậm vị với hương caramel rang và bọt ga sảng khoái cho buổi chiều bận rộn.',[148,0,30,37,0]]
]
const snackFacts=[[310,19,300,31,4],[96,0,15,24,0],[220,12,50,25,3],[106,7,190,5,6],[454,37,210,24,14],[144,4,55,24,3],[364,18,220,47,4],[253,6,536,13,37]]
const catalog: Product[] = snacks.map((p,i)=>({...p,id:i,theme:[2,5,5,4,7,5,0,2][i],facts:snackFacts[i],amount:p.unit.substring(4)}))
const volumes=[300,330,500,1000,1500,2000],labels=['0,3','0,33','0,5','1','1,5','2']
const variantId=(i: number,s: number)=>s===1?i:16+(i-8)*6+s
flavors.forEach(([name,price,desc,facts],j)=>{
 const id=j+8
 volumes.forEach((v,s)=>{
  const amount=v+' ml'
  catalog[variantId(id,s)]={id,name,unit:(s===1?'Lon ':'Chai ')+amount,amount,price:Math.round(price*[.92,1,1.25,1.8,2.25,2.65][s]/1000)*1000,cat:3,shop:1,desc,facts:facts.map(n=>Math.round(n*v/330)),theme:j}
 })
})
// Preserve the lead row of DOP cans, then follow the base catalog order.
const ids=catalog.flatMap((p,index)=>p.id===index?[index]:[])
 .sort((a,b)=>Number(b>=8)-Number(a>=8))

const promotions={0:10000,2:8000,7:21000,8:10000,10:12000,12:12000}
for(const [id,price] of Object.entries(promotions)){
 const p=catalog[Number(id)]
 p.originalPrice=p.price
 p.price=price
}

const comboSeeds: ComboSeed[] = [
 {key:'combo-2',name:'Nghỉ giữa giờ',price:18000,parts:[0,8]},
 {key:'combo-3',name:'Bữa xế văn phòng',price:36000,parts:[2,6,5]},
 {key:'combo-4',name:'Chia cùng team',price:64000,parts:[3,4,7,12]},
 {key:'combo-5',name:'Trà chiều',parts:[6,1]},
 {key:'combo-6',name:'Giòn vị chanh',parts:[7,12]},
 {key:'combo-7',name:'Hẹn cuối giờ',parts:[0,10,3]}
]
const combos: Combo[] = comboSeeds.map(combo => {
 const originalPrice = combo.parts.reduce((sum, id) => sum + catalog[id].price, 0)
 return {...combo, unit: combo.parts.length+' sản phẩm', originalPrice, price: combo.price ?? originalPrice}
})
const comboByKey=Object.fromEntries(combos.map(combo=>[combo.key,combo]))
function itemFor(id: ItemId): Product | Combo {
 const item = typeof id === 'string' && id.startsWith('combo-') ? comboByKey[id] : catalog[Number(id)]
 if (!item) throw new RangeError('Unknown catalog item: '+id)
 return item
}
const vouchers=[
 {code:'DOP10',amount:10000,min:60000},
 {code:'TEAM20',amount:20000,min:120000}
]
const shopSections=[
 ['Danh mục sản phẩm','danh-muc','Tất cả'],
 ['Sản phẩm mới','san-pham-moi','Mới về'],
 ['Sản phẩm khuyến mãi','khuyen-mai','Khuyến mãi'],
 ['Gợi ý giờ nghỉ','ban-chay','Gợi ý'],
 ['Combo','combo','Combo'],
 ['Voucher','voucher','Voucher']
]
const newProducts=[14,15,13,12,11,10]
const suggestedBest=[8,0,5,7,9,6]
export { catalog, categories, stores, samples, themes, volumes, labels, variantId, ids,
 combos, comboByKey, itemFor, vouchers, shopSections, newProducts, suggestedBest, promotions }

export function knownItem(id: string): boolean {
 return /^\d+$/.test(id) ? String(Number(id)) === id && Boolean(catalog[Number(id)]) : Object.hasOwn(comboByKey, id)
}

export function plain(value: string): string {
 return value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('đ','d').trim()
}

export const categoryOptions = categories.map((label, value) => ({
 label, value, icon: ['grid', 'snack', 'cake', 'drink', 'nut'][value],
}))

export function findCatalog(query: string, category: number, store: number | null) {
 const text = plain(query)
 const products = ids.filter(id => {
  const p = catalog[id]
  return (!category || category === p.cat) && (store === null || store === p.shop)
    && plain(p.name+' '+categories[p.cat]+' '+stores[p.shop].name).includes(text)
 })
 const sets = store === null && (!category || category === categories.length)
  ? combos.filter(c => plain('combo '+c.name+' '+c.parts.map(id => catalog[id].name).join(' ')).includes(text)).map(c => c.key)
  : []
 return { products, sets }
}
