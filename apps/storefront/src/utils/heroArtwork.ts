import snackArtwork from '../assets/banner/premium-snack.webp';
import snackCompact from '../assets/banner/compact/premium-snack-mobile.webp';

// Use identical candidates and sizes for the preload and the rendered image.
export const heroArtworkSizes='(max-width: 767px) calc(100vw - 32px), (min-width: 1600px) 900px, 60vw';
export function responsiveHeroSrcset(full:string,compact?:string){
  return compact?`${compact} 768w, ${full} 1448w`:undefined;
}
export function canWarmHero(connection?:{saveData?:boolean;effectiveType?:string}){
  return !connection?.saveData&&!['slow-2g','2g','3g'].includes(connection?.effectiveType??'');
}

/** Run before initial route loading, only on the storefront landing page. */
export function preloadLandingHero(path:string,doc:Document=document){
  if(path!=='/'||doc.querySelector('link[data-dop-hero-preload]'))return;
  const link=doc.createElement('link');
  link.rel='preload';link.as='image';link.setAttribute('fetchpriority','high');
  link.setAttribute('data-dop-hero-preload','');
  // Don't provide an href fallback that could initiate a second, desktop-sized
  // request in older browsers. They can fetch the normal image when it renders.
  link.setAttribute('imagesrcset',responsiveHeroSrcset(snackArtwork,snackCompact)!);
  link.setAttribute('imagesizes',heroArtworkSizes);
  doc.head.append(link);
}
