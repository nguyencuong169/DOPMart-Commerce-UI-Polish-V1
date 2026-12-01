import cocaImg from '../assets/products/cola.webp';
import laysImg from '../assets/products/lays.webp';
import chocopieImg from '../assets/products/classic44.webp';
import lavieImg from '../assets/products/water.webp';
import haohaoImg from '../assets/products/noodle.webp';
import dryjarImg from '../assets/products/peanuts.webp';
// Combo images from deals folder (thư mục 'deads' không tồn tại, dùng 'deals')
import comboImg from '../assets/products/deals/office.webp';
import comboOfficeImg from '../assets/products/deals/office.webp';
import comboEnergyImg from '../assets/products/deals/energy.webp';
import comboNoodleImg from '../assets/products/deals/noodles.webp';

const IMAGE_MAP: Record<string, string> = {
  coca: cocaImg,
  lays: laysImg,
  chocopie: chocopieImg,
  lavie: lavieImg,
  haohao: haohaoImg,
  dryjar: dryjarImg,
  combo: comboImg,
  combo_office: comboOfficeImg,
  combo_energy: comboEnergyImg,
  combo_noodle: comboNoodleImg,
};

export function makeProductSvgDataUrl(artType: string) {
  return IMAGE_MAP[artType] || cocaImg;
}

