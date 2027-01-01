import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const git = (...args) => execFileSync('git', args, {encoding:'utf8',maxBuffer:32*1024*1024});
const root='apps/storefront/src/';

const v2Root = root + 'assets/styles-v2/';
const v3Root = root + 'assets/styles-v3/';
const v1UnifiedTokens = root + 'assets/styles/design-tokens.css';
// Approved V1 consolidation: these exact legacy sheets are removed, not copied.
const v1LegacyTokens = ['tokens/design-tokens.css','overrides/commerce-v27.css','overrides/commerce-v218.css',
  'overrides/commerce-v228.css','overrides/commerce-v235.css'].map(path=>root+'assets/styles/'+path);

// A one-time move may retain only the exact existing token name and value.
// Consume individually so a second declaration or a new raw color still fails.
function removeMigratedV1Declarations(sources, after) {
  const declaration = /^([ \t]*)(--[\w-]+)\s*:\s*([^;{}]+);/gm;
  const normalize = value => value.toLowerCase().replace(/\s+/g,'');
  const inherited = new Map();
  for (const source of sources) {
    const clean = source.replace(/\/\*[\s\S]*?\*\//g,'');
    for (const match of clean.matchAll(declaration)) inherited.set(match[2],normalize(match[3]));
  }
  return after.replace(declaration,(line,indent,name,value)=>{
    if(!colors(value).length || inherited.get(name)!==normalize(value))return line;
    inherited.delete(name);
    return indent+name+': var(--relocated-v1-token);';
  });
}

const stageTokens = new Map([['--v2-stage-navy', '#13306b'], ['--v2-stage-night', '#0f2e66'], ['--v2-stage-yellow', '#f2b81a'], ['--v2-stage-sun', '#ffd21f'], ['--v2-stage-orange', '#f26a1b'], ['--v2-stage-purple', '#6b2e8f'], ['--v2-stage-ice', '#cfe6ff'], ['--v2-stage-cloud', '#dce9ff'], ['--v2-stage-sky', '#c9dbfa'], ['--v2-stage-cream', '#fff6e6'], ['--v2-stage-cream-dark', '#ffe7b0'], ['--v2-stage-coral', '#ffb38a'], ['--v2-stage-rose', '#ffb3cf'], ['--v2-stage-blush', '#fff0ec'], ['--v2-stage-green', '#1f7a3a'], ['--v2-stage-forest', '#145a2a'], ['--v2-stage-red-bull-gold', '#de9804'], ['--v2-stage-sprite-green', '#016605'], ['--v2-stage-mint', '#eaf7ef'], ['--v2-stage-mint-deep', '#cdebd8'], ['--v2-stage-olive', '#9bbe6a'], ['--v2-stage-wine', '#6e1520'], ['--v2-stage-dop-red', '#a8222d'], ['--v2-stage-deals', '#9e1b27'], ['--v2-stage-beam', '#c9343f'], ['--v2-stage-deep-red', '#a20d25'], ['--v2-stage-cocoa', '#2a1f1a'], ['--v2-stage-pepper', '#2a1205'], ['--v2-stage-gold', '#ffc531'], ['--v2-stage-primary', '#c8102e'], ['--v2-stage-deals-paper', '#fff1c9'], ['--v2-stage-green-paper', '#dcf1e3'], ['--v2-stage-news-paper', '#d3e2fd'], ['--v2-stage-community', '#c2364f'], ['--v2-stage-community-shadow', '#b02d45'], ['--v2-stage-community-paper', '#ffe4e0'], ['--v2-stage-line', '#d9cbbe'], ['--v2-stage-group-light', '#25884a'], ['--v2-stage-combo-outline', '#b5dcc3'], ['--v2-stage-sweet-ink', '#173d1e'], ['--v2-stage-shelf-paper', '#ffe9dc'], ['--v2-stage-shelf-word', '#dc560a'], ['--v2-stage-shelf-sun', '#ffc531'], ['--v2-stage-shelf-leaf', '#1c7a45'], ['--v2-stage-shelf-milk', '#fff4e8'], ['--v2-stage-shelf-line', '#e8b89a']]);
const packStageTokens = new Map([
  ['--v2-stage-pack-can-gold-top', '#ffc234'],
  ['--v2-stage-pack-can-gold-base', '#e59008'],
  ['--v2-stage-pack-tomato-top', '#ea4a39'],
  ['--v2-stage-pack-tomato-base', '#b82326'],
  ['--v2-stage-pack-dairy-blue-top', '#318ddd'],
  ['--v2-stage-pack-dairy-blue-base', '#1e51a8'],
  ['--v2-stage-pack-olive-top', '#7fa12a'],
  ['--v2-stage-pack-olive-base', '#58741f'],
  ['--v2-stage-pack-zoo-blue-top', '#07a1bc'],
  ['--v2-stage-pack-zoo-blue-base', '#0778a6'],
  ['--v2-stage-pack-corn-top', '#a3cd31'],
  ['--v2-stage-pack-corn-base', '#5e9b28'],
  ['--v2-stage-pack-pumpkin-top', '#fb903d'],
  ['--v2-stage-pack-pumpkin-base', '#ef681f'],
  ['--v2-stage-pack-emerald-top', '#18a76d'],
  ['--v2-stage-pack-emerald-base', '#08714a'],
  ['--v2-stage-pack-squid-top', '#9250b0'],
  ['--v2-stage-pack-squid-base', '#63328c'],
  ['--v2-stage-pack-peach-top', '#fa933c'],
  ['--v2-stage-pack-peach-base', '#e66439'],
  ['--v2-stage-pack-strawberry-top', '#e85072'],
  ['--v2-stage-pack-strawberry-base', '#bb2e52'],
  ['--v2-stage-pack-grape-top', '#9850cd'],
  ['--v2-stage-pack-grape-base', '#622ba0'],
  ['--v2-stage-pack-cheese-top', '#ffda3d'],
  ['--v2-stage-pack-cheese-base', '#ffb514'],
  ['--v2-stage-pack-nori-top', '#127081'],
  ['--v2-stage-pack-nori-base', '#075361'],
  ['--v2-stage-pack-cobalt-top', '#335fbc'],
  ['--v2-stage-pack-cobalt-base', '#164494'],
  ['--v2-stage-pack-rice-top', '#ffe07e'],
  ['--v2-stage-pack-rice-base', '#f3b944'],
  ['--v2-stage-pack-milk-top', '#80c7f2'],
  ['--v2-stage-pack-milk-base', '#e4f6ff'],
  ['--v2-stage-market', '#ffe8c8'],
  ['--v2-stage-bulletin', '#e2edff'],
  ['--v2-stage-office-paper', '#fff7ed'],
  ['--v2-stage-sky-ink', '#123e64'],
]);
const v1GiftTokens = new Map([
  ['--v1-gift-jade-deep','#075b56'], ['--v1-gift-jade-light','#137e70'],
  ['--v1-gift-sapphire-deep','#204880'], ['--v1-gift-sapphire-light','#3568a7'],
  ['--v1-gift-ruby-deep','#851d30'], ['--v1-gift-ruby-light','#b93448'],
  ['--v1-gift-gold-deep','#d0a14d'], ['--v1-gift-gold-light','#ffdc86'],
  ['--v1-gift-gold-ink','#442b10'],
  ['--v1-gift-amethyst-deep','#28234a'], ['--v1-gift-amethyst-light','#63518f'],
]);
// Existing V1 campaign shades moved verbatim from HeroBanner's local palette.
const v1HeroTokens = new Map([
  ['--v1-hero-brand-light','#ff922e'], ['--v1-hero-brand-accent','#ffdc49'], ['--v1-hero-brand-muted','#fff5e8'],
]);
// Existing campaign artwork moved verbatim out of HeroBanner.vue into the
// three independently built token sheets. Only each exact declaration once
// per sheet is grandfathered; other names, values, paths and duplicates fail.
const heroCampaignTokens = new Map([
  ['--hero-campaign-brand-deep', '#78090e'],
  ['--hero-campaign-brand-mid', '#c51019'],
  ['--hero-campaign-brand-light', '#ff922e'],
  ['--hero-campaign-brand-accent', '#ffdc49'],
  ['--hero-campaign-brand-muted', '#fff5e8'],
  ['--hero-campaign-value-deep', '#821c17'],
  ['--hero-campaign-value-mid', '#c93613'],
  ['--hero-campaign-value-light', '#ff9e32'],
  ['--hero-campaign-value-accent', '#ffe393'],
  ['--hero-campaign-value-muted', '#fff0da'],
  ['--hero-campaign-break-deep', '#a73b08'],
  ['--hero-campaign-break-stop', '#c34c0a'],
  ['--hero-campaign-break-stop-mobile', '#bb480a'],
  ['--hero-campaign-break-mid', '#f39b13'],
  ['--hero-campaign-break-end', '#ffb62a'],
  ['--hero-campaign-break-light', '#fff0ad'],
  ['--hero-campaign-break-accent', '#fff0a3'],
  ['--hero-campaign-break-muted', '#fff8e7'],
  ['--hero-campaign-ink-white', '#ffffff'],
  ['--hero-campaign-mask-opaque', '#000000'],
  ['--hero-campaign-title-shadow', '#0002'],
  ['--hero-campaign-cta-shadow', '#22112129'],
  ['--hero-campaign-floor-shadow', '#0005'],
  ['--hero-campaign-pack-shadow', '#0003'],
  ['--hero-campaign-ice-shadow', '#072c2755'],
  ['--hero-campaign-drop-highlight', '#ffffffda'],
  ['--hero-campaign-drop-tint', '#dffffa9e'],
  ['--hero-campaign-drop-mid', '#ffffff32'],
  ['--hero-campaign-drop-edge', '#162d363b'],
  ['--hero-campaign-drop-inset', '#fff8'],
  ['--hero-campaign-drop-shadow', '#05272c8c'],
  ['--hero-campaign-drop-trail-mid', '#ffffff52'],
  ['--hero-campaign-drop-trail-end', '#ffffffa0'],
  ['--hero-campaign-nav-bg', '#00193255'],
  ['--hero-campaign-nav-border', '#fff4'],
  ['--hero-campaign-dot-border', '#fffc'],
  ['--hero-campaign-nav-hover', '#ffffff2b'],
]);
const heroCampaignSheets = new Set([v1UnifiedTokens,v2Root+'tokens/design-tokens.css',v3Root+'tokens/design-tokens.css']);
function removeApprovedHeroCampaignDeclarations(path, source){
  if(!heroCampaignSheets.has(path))return source;
  const remaining=new Map(heroCampaignTokens);
  return source.replace(/^([ \t]*)(--hero-campaign-[\w-]+):\s*(#[\da-f]{3,8});[ \t]*$/gim,(line,indent,name,value)=>{
    if(remaining.get(name)!==value.toLowerCase())return line;
    remaining.delete(name);
    return indent+name+': var(--approved-hero-campaign-color);';
  });
}
function removeApprovedStageDeclarations(path, source){
  source=removeApprovedHeroCampaignDeclarations(path,source);
  if(path===root+'assets/styles/tokens/design-tokens.css')return source.replace(/^([ \t]*)(--v1-(?:gift|hero)-[\w-]+):\s*(#[\da-f]{6});[ \t]*$/gim,
    (line,indent,name,value)=>(v1GiftTokens.get(name)??v1HeroTokens.get(name))===value.toLowerCase()?indent+name+': var(--approved-v1-gift-color);':line);
  if(path!==v2Root+'tokens/stage-v2.css'&&path!==v3Root+'tokens/stage-v2.css')return source;
  return source.replace(/^([ \t]*)(--v2-stage-[\w-]+):\s*(#[\da-f]{6});[ \t]*$/gim,
    (line,indent,name,value)=>(stageTokens.get(name) ?? packStageTokens.get(name))===value.toLowerCase()?indent+name+': var(--approved-stage-color);':line);
}
// A copied sheet inherits only the literals of the sheet it was copied from.
function copiedSheet(path){
  if(path.startsWith(v3Root))return v2Root+path.slice(v3Root.length);
  if(path.startsWith(root+'design-v3/'))return root+'design-v2/'+path.slice((root+'design-v3/').length);
  if(!path.startsWith(v2Root))return undefined;
  const rel=path.slice(v2Root.length);
  return rel.startsWith('sfc/') ? root+rel.slice(4).replace(/\.css$/i,'.vue') : root+'assets/styles/'+rel;
}

function colors(source) {
  const clean=source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g,'').replace(/url\([^)]*\)/gi,'').replace(/(?:href|id)\s*=\s*["'][^"']*["']/gi,'');
  const found=[];
  const pattern= /#[\da-f]{8}\b|#[\da-f]{6}\b|#[\da-f]{4}\b|#[\da-f]{3}\b|\b(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\([^()]*(?:\([^()]*\)[^()]*)*\)/gi;
  for(const m of clean.matchAll(pattern)) {
    const tail=clean.slice(m.index+m[0].length);
    if(m[0][0]==='#' && /^\s*(?:[.{:#>~+]|\[)/.test(tail)) continue;
    found.push(m[0].toLowerCase().replace(/\s+/g,''));
  }
  return found;
}
function additions(before,after){
 const counts=new Map();for(const c of colors(before))counts.set(c,(counts.get(c)||0)+1);
 return colors(after).filter(c=>{const n=counts.get(c)||0;if(n){counts.set(c,n-1);return false;}return true;});
}
function main(){
 if(process.argv[2]==='--self-test'){
  assert.deepEqual(additions('a{color:#abc}','a{color:#abc;padding:2px}'),[]);
  assert.deepEqual(additions('','a{color:#abc;background:rgb(1, 2, 3)}'),['#abc','rgb(1,2,3)']);
  assert.deepEqual(additions('','a{color:var(--commerce-action);background:color-mix(in srgb,var(--commerce-action),transparent)}'),[]);
  assert.deepEqual(additions('a{color:#abc}','a{color:#abc}b{color:#abc}'),['#abc']);
  assert.deepEqual(additions('','#abc:hover{color:currentColor} a{fill:url(#abc)}'),[]);
  assert.deepEqual(additions('','a{color:rgb(\n1,2,3)}'),['rgb(1,2,3)']);
  assert.deepEqual(colors(removeApprovedStageDeclarations(root+'assets/styles/tokens/design-tokens.css','--v1-hero-brand-light:#ff922e;')),[]);
  assert.deepEqual(colors(removeApprovedStageDeclarations(root+'assets/styles/tokens/design-tokens.css','--v1-hero-brand-light:#ff922f;')),['#ff922f']);
  const old=['--brand:#abc; --unused:#fff;','--brand:#def;'];
  assert.deepEqual(colors(removeMigratedV1Declarations(old,'--brand:#def;')),[]);
  assert.deepEqual(colors(removeMigratedV1Declarations(old,'--brand:#abc;')),['#abc']);
  assert.deepEqual(colors(removeMigratedV1Declarations(old,'--other:#def;')),['#def']);
  assert.deepEqual(colors(removeMigratedV1Declarations(old,'--brand:#def;\n--brand:#def;')),['#def']);
  assert.deepEqual(colors(removeMigratedV1Declarations(old,'--brand:#def;\na{color:#def}')),['#def']);
  const hero='--hero-campaign-brand-deep:#78090e;';
  for(const path of [v1UnifiedTokens,v2Root+'tokens/design-tokens.css',v3Root+'tokens/design-tokens.css']){
    assert.deepEqual(colors(removeApprovedStageDeclarations(path,hero)),[]);
    assert.deepEqual(colors(removeApprovedStageDeclarations(path,hero+'\n'+hero)),['#78090e']);
    assert.deepEqual(colors(removeApprovedStageDeclarations(path,'--hero-campaign-brand-deep:#78090f;')),['#78090f']);
    assert.deepEqual(colors(removeApprovedStageDeclarations(path,'--other-token:#78090e;')),['#78090e']);
  }
  assert.deepEqual(colors(removeApprovedStageDeclarations(root+'components/home/HeroBanner.vue',hero)),['#78090e']);
  console.log('Color guard self-tests passed (26).');return;
 }
 const [base,head='HEAD']=process.argv.slice(2);if(!base)throw new Error('Usage: lint:colors -- <base> <head>');
 const paths=git('diff','--no-renames','--name-only','--diff-filter=AM','-z',base,head,'--',root).split('\0').filter(p=>/\.(css|scss|vue|ts|tsx|js|jsx|html|svg)$/.test(p));
 const oldPaths=new Set(git('ls-tree','-r','--name-only','-z',base,'--',root).split('\0'));
 const deletedPaths=new Set(git('diff','--no-renames','--name-only','--diff-filter=D','-z',base,head,'--',root).split('\0'));
 const isV1Consolidation=v1LegacyTokens.every(path=>oldPaths.has(path)&&deletedPaths.has(path));
 const failures=[];
 for(const p of paths){
   const inherited=copiedSheet(p);
   const source=oldPaths.has(p)?p:inherited&&oldPaths.has(inherited)?inherited:undefined;
   const before=source?removeApprovedStageDeclarations(source,git('show',base+':'+source)):'';
   let after=removeApprovedStageDeclarations(p,git('show',head+':'+p));
   if(p===v1UnifiedTokens && isV1Consolidation)
     after=removeMigratedV1Declarations(v1LegacyTokens.map(path=>git('show',base+':'+path)),after);
   for(const color of additions(before,after))failures.push(p+' — '+color);
 }
 if(failures.length){console.error('New raw Storefront colors detected:\n'+failures.join('\n'));process.exitCode=1;}else console.log('Storefront color token check passed ('+paths.length+' changed files).');
}
main();
