import assert from 'node:assert/strict'
import { test } from 'node:test'
import { categoryProductTheme, detailAccentForTheme, detailAccentUsesDarkInk, themeFromPixels } from '../src/domain/productTheme.ts'

type Sample=[number,number,number,number,number]
const pixels=(...samples:Sample[])=>new Uint8ClampedArray(
 samples.flatMap(([count,...rgba])=>Array.from({length:count},()=>rgba).flat()),
)
function hue(...samples:Sample[]){
 const theme=themeFromPixels(pixels(...samples))
 assert.ok(theme&&!theme.isLightBg)
 return Number(theme.palette.inner.match(/^hsl\((\d+)/)?.[1])
}
test('transparent pixels do not vote and the red cluster wraps around 360°',()=>{
 const result=hue([300,0,255,0,199],[20,216,18,30,255],[30,211,22,12,255],[9,30,180,210,255])
 assert.ok(result<=10||result>=350)
})
test('dominant package area wins over saturated logo and side accents',()=>{
 const golden=hue([71,222,157,56,255],[16,242,8,9,255],[13,0,176,36,255])
 const yellow=hue([72,246,225,23,255],[10,219,22,17,255],[18,44,124,49,255])
 assert.ok(golden>=31&&golden<=41)
 assert.ok(yellow>=51&&yellow<=60)
})
test('white wrappers use a light theme; pure dark neutrals use the category fallback',()=>{
 const blue=[25,25,220,255] as const
 const white=[240,240,240,255] as const
 assert.deepEqual(themeFromPixels(pixels([56,...white],[44,...blue],[900,0,0,0,0])),
  {hue:240,isLightBg:true,inner:'hsl(240, 48%, 93%)',outer:'hsl(240, 48%, 89%)',depthTint:'hsl(240, 66%, 45%)'})
 assert.equal(themeFromPixels(pixels([55,...white],[45,...blue]))?.isLightBg,false)
 assert.equal(themeFromPixels(pixels([100,25,25,25,255])),null)
 assert.equal(themeFromPixels(pixels([100,0,0,0,0])),null)
 assert.notEqual(categoryProductTheme('Đồ uống').hue,categoryProductTheme('Kẹo').hue)
})
test('an icy pastel package uses the existing light chrome without any SKU input',()=>{
 const theme=themeFromPixels(pixels([25,242,244,246,255],[67,125,198,226,255],[8,25,31,47,255]))
 assert.ok(theme?.isLightBg)
 assert.equal(theme.inner,'')
 assert.equal(theme.outer,'')
 assert.match(theme.depthTint??'',/^hsl\(\d+, 66%, 45%\)$/)
})

test('glass tint follows pack hue without making dark backgrounds brighter',()=>{
 const mint=themeFromPixels(pixels([75,20,151,73,255],[25,236,174,22,255]))
 const berry=themeFromPixels(pixels([75,147,38,178,255],[25,236,174,22,255]))
 assert.ok(mint&&!mint.isLightBg&&berry&&!berry.isLightBg)
 assert.notEqual(mint.depthTint,berry.depthTint)
 for(const t of [mint,berry]){
  assert.equal(t.depthTint?.match(/^hsl\((\d+)/)?.[1],t.palette.inner.match(/^hsl\((\d+)/)?.[1])
  assert.match(t.depthTint??'',/70%\)$/)
 }
})

test('solid detail accents choose readable ink for blue, red, amber and ordinary brown packaging',()=>{
 for(const accent of ['#398bdd','#ffcf65','#facc15'])assert.equal(detailAccentUsesDarkInk(accent),true)
 for(const accent of ['#125d9f','#aa6036','#e32138','#427c29'])assert.equal(detailAccentUsesDarkInk(accent),false)
})

test('shared accent follows artwork and category fallback, with readable ink at every hue',()=>{
 const warm=themeFromPixels(pixels([80,230,165,20,255]))
 const green=themeFromPixels(pixels([80,25,170,75,255]))
 assert.ok(warm&&green)
 assert.notEqual(detailAccentForTheme(warm),detailAccentForTheme(green))
 assert.notEqual(detailAccentForTheme(categoryProductTheme('Đồ uống')),detailAccentForTheme(categoryProductTheme('Kẹo')))
 assert.ok(detailAccentUsesDarkInk(detailAccentForTheme({hue:45,isLightBg:false})))
 assert.ok(!detailAccentUsesDarkInk(detailAccentForTheme({hue:202,isLightBg:true})))
 const decode=(n:number)=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4
 for(const isLightBg of [true,false])for(let hue=0;hue<360;hue++){
  const accent=detailAccentForTheme({hue,isLightBg})
  const luminance=[.2126,.7152,.0722].reduce((sum,w,i)=>sum+w*decode(parseInt(accent.slice(1+2*i,3+2*i),16)/255),0)
  const contrast=detailAccentUsesDarkInk(accent)?(luminance+.05)/.05:1.05/(luminance+.05)
  assert.ok(contrast>=4.5, `Hue ${hue}: ${contrast}`)
 }
})
