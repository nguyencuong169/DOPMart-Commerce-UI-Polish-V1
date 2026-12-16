import type { Directive } from 'vue'

type Poster = { observer?: ResizeObserver; faces: HTMLElement[] }
const posters = new WeakMap<HTMLElement, Poster>()

function fit(host: HTMLElement, faces: readonly HTMLElement[]) {
 const width = host.clientWidth
 if (!width) return
 const edge = parseFloat(getComputedStyle(host).getPropertyValue('--depth-edge-clearance')) || 0
 const available = Math.max(0, width - 2 * edge)
 if (!available) return
 // Read untransformed glyph widths first. Only write transform scales, so the
 // ResizeObserver is not fed its own changes, and cap height stays uniform.
 const widths = faces.map(face => face.offsetWidth)
 for (let i=0;i<faces.length;i++) {
  if (!widths[i]) continue
  const fitted = String((available / widths[i]).toFixed(5))
  if (faces[i].style.getPropertyValue('--depth-poster-scale') !== fitted)
   faces[i].style.setProperty('--depth-poster-scale', fitted)
 }
}

function sync(host: HTMLElement, state: Poster) {
 const nodes = Array.from(host.querySelectorAll<HTMLElement>('.depth-face'))
 for (const node of state.faces) if (!nodes.includes(node)) state.observer?.unobserve(node)
 for (const node of nodes) if (!state.faces.includes(node)) state.observer?.observe(node)
 state.faces = nodes
 fit(host, nodes)
}

export const fitDepthPoster: Directive<HTMLElement> = {
 mounted(host) {
  const state: Poster = { faces: [] }
  posters.set(host, state)
  if (typeof ResizeObserver !== 'undefined') {
   state.observer = new ResizeObserver(() => fit(host, state.faces))
   state.observer.observe(host)
  }
  sync(host, state)
  void document.fonts?.ready.then(() => {
   if (posters.get(host) === state) fit(host, state.faces)
  })
 },
 updated(host) {
  const state = posters.get(host)
  if (state) sync(host, state)
 },
 beforeUnmount(host) {
  posters.get(host)?.observer?.disconnect()
  posters.delete(host)
 },
}
