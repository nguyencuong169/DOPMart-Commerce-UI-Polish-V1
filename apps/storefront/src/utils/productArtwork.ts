import cocaImg from '../assets/products/cola-bottle.webp';
import laysImg from '../assets/products/lays.webp';
import chocopieImg from '../assets/products/classic44.webp';
import lavieImg from '../assets/products/water.webp';
import haohaoImg from '../assets/products/noodle.webp';
import dryjarImg from '../assets/products/peanuts.webp';
import chinsuImg from '../assets/products/chinsu.webp';
import colaBottleImg from '../assets/products/cola-bottle.webp';
import modernImg from '../assets/products/modern.webp';
import redbullImg from '../assets/products/redbull.webp';
import spicyImg from '../assets/products/spicy.webp';
import stingImg from '../assets/products/sting.webp';
import waterImg from '../assets/products/water.webp';
// Combo images
import comboImg from '../assets/products/deals/office.webp';
import comboOfficeImg from '../assets/products/deals/office.webp';
import comboEnergyImg from '../assets/products/deals/energy.webp';
import comboNoodleImg from '../assets/products/deals/noodles.webp';

const IMAGE_MAP: Record<string, string> = {
  coca: colaBottleImg,
  lays: laysImg,
  chocopie: chocopieImg,
  lavie: waterImg,
  haohao: haohaoImg,
  dryjar: dryjarImg,
  chinsu: chinsuImg,
  'cola-bottle': colaBottleImg,
  modern: modernImg,
  redbull: redbullImg,
  spicy: spicyImg,
  sting: stingImg,
  water: waterImg,
  combo: comboImg,
  combo_office: comboOfficeImg,
  combo_energy: comboEnergyImg,
  combo_noodle: comboNoodleImg,
};

export function makeProductSvgDataUrl(artType: string) {
  return IMAGE_MAP[artType] || cocaImg;
}
