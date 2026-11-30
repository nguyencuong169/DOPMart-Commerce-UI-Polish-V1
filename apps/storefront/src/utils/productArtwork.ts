    export function makeProductSvgDataUrl(artType: string) {
      let inner = '';
      if (artType === 'coca') {
        inner = `<rect x="42" y="16" width="36" height="72" rx="7" fill="#DC2626"/><path d="M42 46 Q60 55 78 44 L78 52 Q60 63 42 54 Z" fill="#FFFFFF"/><text x="60" y="52" text-anchor="middle" fill="#DC2626" font-family="Georgia, serif" font-style="italic" font-weight="700" font-size="8.5">Coca-Cola</text>`;
      } else if (artType === 'lays') {
        inner = `<rect x="34" y="16" width="52" height="72" rx="6" fill="#FACC15" stroke="#EAB308" stroke-width="2"/><circle cx="60" cy="48" r="15" fill="#FEF08A"/><text x="60" y="52" text-anchor="middle" fill="#DC2626" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="11">Lay's</text><text x="60" y="64" text-anchor="middle" fill="#92400E" font-family="Inter, sans-serif" font-weight="700" font-size="6.5">Classic</text>`;
      } else if (artType === 'chocopie') {
        inner = `<rect x="28" y="24" width="64" height="54" rx="7" fill="#991B1B" stroke="#7F1D1D" stroke-width="2"/><rect x="34" y="30" width="52" height="42" rx="4" fill="#FFFBEB"/><text x="60" y="49" text-anchor="middle" fill="#7F1D1D" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="10.5">Choco Pie</text><ellipse cx="60" cy="61" rx="14" ry="6" fill="#451A03"/>`;
      } else if (artType === 'lavie') {
        inner = `<rect x="52" y="12" width="16" height="8" rx="2.5" fill="#1D4ED8"/><path d="M53 20 H67 L73 34 V88 H47 V34 Z" fill="#E0F2FE" stroke="#7DD3FC" stroke-width="1.8"/><rect x="48" y="46" width="24" height="20" rx="3" fill="#0284C7"/><text x="60" y="59" text-anchor="middle" fill="#FFFFFF" font-family="Inter, sans-serif" font-weight="800" font-size="7.5">LaVie</text>`;
      } else if (artType === 'haohao') {
        inner = `<ellipse cx="60" cy="28" rx="26" ry="7" fill="#FFFFFF" stroke="#E5E7EB" stroke-width="2"/><path d="M36 31 H84 L78 82 H42 Z" fill="#F43F5E"/><rect x="38" y="44" width="44" height="22" fill="#FACC15"/><text x="60" y="59" text-anchor="middle" fill="#9F1239" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="9.5">Hảo Hảo</text>`;
      } else if (artType === 'dryjar') {
        inner = `<rect x="42" y="22" width="36" height="62" rx="8" fill="#F59E0B" stroke="#B45309" stroke-width="2"/><rect x="44" y="15" width="32" height="9" rx="3" fill="#FFFFFF" stroke="#B45309" stroke-width="1.8"/><text x="60" y="56" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="9">Đậu Phộng</text>`;
      } else if (artType === 'combo_office') {
        inner = `<rect x="18" y="34" width="22" height="54" rx="5" fill="#DC2626"/><rect x="34" y="34" width="22" height="54" rx="5" fill="#B91C1C"/><rect x="52" y="18" width="38" height="68" rx="6" fill="#FACC15"/><text x="71" y="52" text-anchor="middle" fill="#DC2626" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="9">Lay's</text><path d="M74 56 H106 L101 90 H79 Z" fill="#F43F5E"/><text x="90" y="76" text-anchor="middle" fill="#FACC15" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="6.5">Hảo Hảo</text>`;
      } else if (artType === 'combo_energy') {
        inner = `<rect x="20" y="26" width="24" height="62" rx="5" fill="#1D4ED8"/><text x="32" y="60" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="6.5">PEPSI</text><rect x="46" y="26" width="24" height="62" rx="5" fill="#E11D48"/><text x="58" y="60" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="6.5">STING</text><rect x="68" y="18" width="36" height="70" rx="6" fill="#F97316"/><text x="86" y="52" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="8.5">Oishi</text>`;
      } else if (artType === 'combo_noodle') {
        inner = `<path d="M44 20 H76 L72 54 H48 Z" fill="#DC2626"/><text x="60" y="40" text-anchor="middle" fill="#FACC15" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="6.5">Omachi</text><path d="M22 48 H56 L51 88 H27 Z" fill="#18181B"/><text x="39" y="70" text-anchor="middle" fill="#FACC15" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="6.5">Omachi</text><path d="M64 48 H98 L93 88 H69 Z" fill="#16A34A"/><text x="81" y="70" text-anchor="middle" fill="#FFFFFF" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="6">Cung Đình</text>`;
      } else {
        inner = `<rect x="34" y="24" width="26" height="62" rx="6" fill="#DC2626"/><rect x="56" y="20" width="36" height="66" rx="6" fill="#FACC15"/><text x="74" y="56" text-anchor="middle" fill="#DC2626" font-family="Be Vietnam Pro, Inter, sans-serif" font-weight="800" font-size="9.5">COMBO</text>`;
      }
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 104" width="120" height="104">${inner}</svg>`;
      return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

