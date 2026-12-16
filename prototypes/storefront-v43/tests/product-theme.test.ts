import assert from 'node:assert/strict'
import { test } from 'node:test'
import { categoryBackdrop, presetProductTheme, themeFromPixels } from '../src/domain/productTheme.ts'

const pixels = (...samples: [number,number,number,number,number][]) => new Uint8ClampedArray(
 samples.flatMap(([count,...rgba])=>Array.from({length:count},()=>rgba).flat()),
)
test('colour extraction ignores clear pixels and merges saturated neighbours across red',()=>{
 const theme=themeFromPixels(pixels([300,0,255,0,199],[20,216,18,30,255],[30,211,22,12,255],[9,30,180,210,255]))
 assert.deepEqual(theme,{isLightBg:false,palette:{
  inner:'hsl(0, 58%, 22%)',middle:'hsl(0, 60%, 13%)',outer:'hsl(0, 62%, 8%)',stop:59,
 }})
})
test('white wrapper classification is strict over 55% and uses the secondary hue',()=>{
 const blue:[number,number,number,number]=[25,25,220,255]
 const white:[number,number,number,number]=[240,240,240,255]
 assert.deepEqual(themeFromPixels(pixels([56,...white],[44,...blue],[900,0,0,0,0])),
  {isLightBg:true,inner:'hsl(240, 48%, 92%)',outer:'hsl(240, 48%, 88%)'})
 assert.equal(themeFromPixels(pixels([55,...white],[45,...blue]))?.isLightBg,false)
 assert.equal(themeFromPixels(pixels([100,25,25,25,255])),null)
 assert.equal(themeFromPixels(pixels([100,0,0,0,0])),null)
})
test('presets identify seeded variants and use category colour when not pinned',()=>{
 assert.deepEqual(presetProductTheme({name:'TH true MILK nguyên chất'},'milk'),{tone:'milk',isLightBg:true})
 for(const [name,tone,inner] of [['Red Bull','bull','#16306B'],['Zoo Jelly','amber','#0D4B52'],
  ['Xylitol việt quất','berry','hsl(274, 58%, 22%)'],['Xylitol chanh bạc hà','lime','hsl(155, 58%, 22%)'],
  ['Xylitol dâu bạc hà','strawberry','hsl(335, 58%, 22%)']]){
  const preset=presetProductTheme({name},tone==='bull'||tone==='amber'?tone:'default')
  assert.equal(preset?.tone,tone)
  assert.equal(preset&&!preset.isLightBg&&preset.palette.inner,inner)
 }
 const bull=presetProductTheme({name:'Red Bull'},'bull')
 assert.ok(bull&&!bull.isLightBg)
 assert.deepEqual([bull.palette.middle,bull.palette.outer,bull.palette.stop],['#0B193D','#060E24',58])
 assert.equal(presetProductTheme({name:'Xylitol Cool'},'default'),null)
 assert.notEqual(categoryBackdrop('Đồ uống').inner,categoryBackdrop('Kẹo').inner)
})
