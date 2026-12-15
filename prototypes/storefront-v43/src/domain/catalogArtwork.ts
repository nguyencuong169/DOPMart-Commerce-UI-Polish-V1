// The original seed reused regular Red Bull's pack/carton photo for Extra.
// Do not picture a single can for an unsupported multipack.
export const unitArtwork=(sku:string,source?:string)=>
 sku==='sku-07617'&&/\/uploads\/products\/sku-07617\/(?:pack.webp|carton.jpg)$/.test(source??'')?undefined:source
