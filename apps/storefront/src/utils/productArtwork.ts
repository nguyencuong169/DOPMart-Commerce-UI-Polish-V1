import colaImg from '../assets/products/cola.webp';
import pepsi330Img from '../assets/products/pepsi-330.webp';
import oreo100Img from '../assets/products/oreo-100.webp';
import chocoPie12Img from '../assets/products/choco-pie-12.webp';
import danisa200Img from '../assets/products/danisa-200.webp';
import laysImg from '../assets/products/lays.webp';
import classicImg from '../assets/products/classic44.webp';
import waterImg from '../assets/products/water.webp';
import haohaoImg from '../assets/products/noodle.webp';
import peanutsImg from '../assets/products/peanuts.webp';
import chinsuImg from '../assets/products/chinsu.webp';
import colaBottleImg from '../assets/products/cola-bottle.webp';
import modernImg from '../assets/products/modern.webp';
import redbullImg from '../assets/products/redbull.webp';
import spicyImg from '../assets/products/spicy.webp';
import stingImg from '../assets/products/sting.webp';
import comboOfficeImg from '../assets/products/deals/office.webp';
import comboEnergyImg from '../assets/products/deals/energy.webp';
import comboNoodleImg from '../assets/products/deals/noodles.webp';
import colaImgCard from '../assets/products/compact/cola-card.webp';
import pepsi330ImgCard from '../assets/products/compact/pepsi-330-card.webp';
import oreo100ImgCard from '../assets/products/compact/oreo-100-card.webp';
import chocoPie12ImgCard from '../assets/products/compact/choco-pie-12-card.webp';
import danisa200ImgCard from '../assets/products/compact/danisa-200-card.webp';
import laysImgCard from '../assets/products/compact/lays-card.webp';
import classicImgCard from '../assets/products/compact/classic44-card.webp';
import waterImgCard from '../assets/products/compact/water-card.webp';
import haohaoImgCard from '../assets/products/compact/noodle-card.webp';
import peanutsImgCard from '../assets/products/compact/peanuts-card.webp';
import chinsuImgCard from '../assets/products/compact/chinsu-card.webp';
import colaBottleImgCard from '../assets/products/compact/cola-bottle-card.webp';
import modernImgCard from '../assets/products/compact/modern-card.webp';
import redbullImgCard from '../assets/products/compact/redbull-card.webp';
import spicyImgCard from '../assets/products/compact/spicy-card.webp';
import stingImgCard from '../assets/products/compact/sting-card.webp';
import comboOfficeImgCard from '../assets/products/compact/combo-office-card.webp';
import comboEnergyImgCard from '../assets/products/compact/combo-energy-card.webp';
import comboNoodleImgCard from '../assets/products/compact/combo-noodles-card.webp';
import type { Product } from '../types';

const THUMBNAILS=new Map<string,string>([
  [colaImg,colaImgCard],
  [pepsi330Img,pepsi330ImgCard],
  [oreo100Img,oreo100ImgCard],
  [chocoPie12Img,chocoPie12ImgCard],
  [danisa200Img,danisa200ImgCard],
  [laysImg,laysImgCard],
  [classicImg,classicImgCard],
  [waterImg,waterImgCard],
  [haohaoImg,haohaoImgCard],
  [peanutsImg,peanutsImgCard],
  [chinsuImg,chinsuImgCard],
  [colaBottleImg,colaBottleImgCard],
  [modernImg,modernImgCard],
  [redbullImg,redbullImgCard],
  [spicyImg,spicyImgCard],
  [stingImg,stingImgCard],
  [comboOfficeImg,comboOfficeImgCard],
  [comboEnergyImg,comboEnergyImgCard],
  [comboNoodleImg,comboNoodleImgCard],
]);

const IMAGE_MAP: Record<string, string> = {
  coca: colaImg, cola: colaImg, 'cola-bottle': colaBottleImg,
  'pepsi-330': pepsi330Img, 'oreo-100': oreo100Img,
  'choco-pie-12': chocoPie12Img, 'danisa-200': danisa200Img,
  lays: laysImg, classic44: classicImg, lavie: waterImg, water: waterImg,
  haohao: haohaoImg, modern: modernImg, dryjar: peanutsImg, peanuts: peanutsImg,
  chinsu: chinsuImg, redbull: redbullImg, spicy: spicyImg, sting: stingImg,
  combo: comboOfficeImg, combo_office: comboOfficeImg, combo_energy: comboEnergyImg, combo_noodle: comboNoodleImg,
};

export const NO_PRODUCT_ARTWORK = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240"><g fill="none" stroke="#b9afa3" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M77 95l43-23 43 23v48l-43 23-43-23zM77 95l43 24 43-24m-43 24v47M98 84l43 24"/><path d="M105 132l-12-7"/></g><text x="120" y="195" font-family="sans-serif" font-size="11" fill="#71695e" text-anchor="middle">Chưa có ảnh</text></svg>'
);

export function makeProductSvgDataUrl(artType: string): string {
  return IMAGE_MAP[artType] || NO_PRODUCT_ARTWORK;
}

/** Legacy catalog art codes are not always accurate. Resolve known mismatches without changing inventory. */
function productImageUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
  const apiOrigin = apiBase.replace(/\/api\/?$/i, '').replace(/\/$/, '');
  return apiOrigin + (path.startsWith('/') ? path : '/' + path);
}

export function getProductArtwork(product?: Pick<Product, 'name' | 'unit' | 'artType' | 'imageData' | 'imagePath'> | null): string {
  if (!product) return NO_PRODUCT_ARTWORK;
  if (product.imagePath && product.imagePath.startsWith('/uploads/products/')) return productImageUrl(product.imagePath);
  if (product.imageData && /^data:image\/(jpeg|png|webp);base64,/.test(product.imageData)) return product.imageData;
  const name = (product.name || '').toLowerCase();
  const unit = (product.unit || '').toLowerCase();
  // Legacy API fixtures reuse Coca-Cola and Choco Pie art codes for other brands.
  // Resolve these exact retail sizes from the product name/unit before using the code.
  const label = name + ' ' + unit;
  if (/pepsi/.test(name)) return /330\s*ml/.test(label) && !/zero|black|không đường|chanh/.test(name) ? pepsi330Img : NO_PRODUCT_ARTWORK;
  if (/oreo/.test(name)) return /100\s*g/.test(label) && !/dâu|socola|sô cô la|matcha|double/.test(name) ? oreo100Img : NO_PRODUCT_ARTWORK;
  if (/choco[\s-]*pie/.test(name)) return /12\s*cái|396\s*g/.test(label) ? chocoPie12Img : NO_PRODUCT_ARTWORK;
  if (/danisa/.test(name)) return /200\s*g/.test(label) ? danisa200Img : NO_PRODUCT_ARTWORK;
  if (/lay['’]?s/.test(name) && /classic/.test(name) && product.artType !== 'combo') return classicImg;
  if (/coca.cola/.test(name) && !name.startsWith('combo')) return unit.includes('chai') ? colaBottleImg : colaImg;
  if (product.artType === 'chocopie') return NO_PRODUCT_ARTWORK;
  if (product.artType === 'combo') {
    // Combo: compose image from component product images via THUMBNAILS map
    // The product list should include combos with component SKUs; if not available,
    // fall back to the generic combo office image
    return comboOfficeImg;
  }
  return makeProductSvgDataUrl(product.artType);
}


// Keep original artwork for detail/zoom; compact assets share the same brand mapping.
export function compactProductArtwork(source:string):string {
  return THUMBNAILS.get(source)??source;
}
export function getProductThumbnail(product?:Pick<Product,'name'|'unit'|'artType'|'imageData'|'imagePath'>|null):string {
  return compactProductArtwork(getProductArtwork(product));
}
export function makeProductThumbnailUrl(artType:string):string {
  return compactProductArtwork(makeProductSvgDataUrl(artType));
}
