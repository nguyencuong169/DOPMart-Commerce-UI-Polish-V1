import { defineStore } from 'pinia'

export type FlightRect = Pick<DOMRectReadOnly,'left'|'top'|'width'|'height'>
export type Direction = 'to-detail'|'to-list'
interface Flight { productId: number; imageSrc: string; sourceRect: FlightRect; direction: Direction }

export const useSpatialMotion = defineStore('spatial-motion', {
 state: () => ({ flight: null as Flight|null, isTransitioning: false }),
})
