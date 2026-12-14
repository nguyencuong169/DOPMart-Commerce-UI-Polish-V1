import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { newPath } from '../domain/shelf'
import { shopSections } from '../domain/catalog'
interface TourContext { viewport:HTMLElement; svg:(icon:string)=>string; isDrawerOpen:()=>boolean; shopIcons:string[] }
interface TourRange { first:number; end:number; moves:number; unit:number; visible:number; slot:number; columns:number[] }
interface Drag { id:number; x:number; y:number; group:number; start:number; moved:boolean; stop?:number }
export function useProductTour({viewport,svg,isDrawerOpen,shopIcons}:TourContext){
const $ = (sel:string,root:ParentNode=document) => root.querySelector<HTMLElement>(sel)!
const $$ = (sel:string,root:ParentNode=document) => [...root.querySelectorAll<HTMLElement>(sel)]
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
// Mobile advances in complete vertical pages. Desktop retains horizontal shelves.
const tourSections=[1,2,4]
// The outlines retain Dancing Script's Vietnamese marks. Each mask follows
// the pen across one glyph before the next stroke begins.
const tourTitles=['Sản phẩm mới','Khuyến mãi','Combo']
const signedTitles=new Set()
const outlines:Record<string,[number,string]>={"S":[54.6,"M21.3 83.7Q15.8 83.7 10.9 81.8Q5.9 79.8 2.8 75.8Q-0.3 71.7 -0.3 65.7Q-0.3 60.4 1.9 57.5Q4.1 54.5 7.3 53.3Q10.5 52.1 13.4 52.1Q10.5 55.2 9.1 58.7Q7.6 62.2 7.6 65.7Q7.6 69.3 9.2 72.4Q10.9 75.5 14.4 77.4Q17.8 79.3 23 79.3Q27.5 79.3 31.8 77.7Q36.1 76.1 38.9 72.9Q41.6 69.8 41.6 65.1Q41.6 60.9 39.4 57.8Q37.1 54.8 33.5 52.4Q30 50 26.1 47.8Q22.1 45.6 18.6 43.1Q15 40.7 12.8 37.4Q10.5 34.2 10.5 29.7Q10.5 25.5 12.5 20.9Q14.5 16.3 18.3 12.2Q22.1 8.1 27.4 5.5Q32.7 3 39.2 3Q45.4 3 47.9 5.9Q50.4 8.7 50.4 13.2Q50.4 16.8 49.1 20.9Q47.8 25.1 46 28.9Q44.2 32.7 42.6 35.3Q40.6 34.9 39.8 33.7Q38.9 32.5 38.9 30.7Q38.9 28.6 39.8 25.9Q40.7 23.3 41.8 20.4Q42.9 17.6 43.8 14.8Q44.7 12.1 44.7 10Q44.7 8.1 43.6 7Q42.4 5.9 39.2 5.9Q34.5 5.9 30.5 8Q26.5 10.2 23.5 13.6Q20.5 16.9 18.9 20.6Q17.3 24.4 17.3 27.4Q17.3 31.1 19.5 33.7Q21.7 36.3 25.2 38.5Q28.6 40.6 32.5 42.7Q36.5 44.8 40 47.4Q43.4 50.1 45.6 53.6Q47.8 57.2 47.8 62.3Q47.8 67.5 45.5 71.5Q43.2 75.4 39.3 78.2Q35.4 80.9 30.7 82.3Q26 83.7 21.3 83.7Z"],"ả":[43.9,"M5.1 79.7Q1.9 79.7 -0.3 77.6Q-2.6 75.5 -2.6 71.2Q-2.6 67.7 -1 63.5Q0.6 59.4 3.4 55.3Q6.2 51.3 9.8 48Q13.3 44.7 17.3 42.7Q21.3 40.7 25.3 40.7Q29.3 40.7 32.1 42.8Q34.8 44.9 34.8 48.4Q34.8 50.9 33.2 51.9Q31.7 52.9 29.4 52.8Q29.6 51.9 29.8 51Q29.9 50.1 29.9 49.2Q29.9 47 28.9 45.4Q27.9 43.7 25.2 43.7Q22.4 43.7 19.5 45.6Q16.6 47.6 14 50.8Q11.3 54 9.2 57.8Q7.1 61.5 5.9 65.1Q4.7 68.7 4.7 71.6Q4.7 75.3 7.2 75.3Q9.5 75.3 12.2 73.1Q15 70.9 17.9 67.6Q20.7 64.2 23.3 60.6Q25.9 57 27.9 54.2Q28.2 53.6 28.5 53.6Q29 53.7 30 54Q31 54.3 31.8 54.9Q32.6 55.5 32.6 56.4Q32.6 57.3 31.8 58.8Q30.9 60.4 29.8 62.3Q28.6 64.3 27.8 66.3Q26.9 68.3 26.9 70Q26.9 71.5 27.7 72.8Q28.4 74.2 30.1 74.2Q32.7 74.2 37.1 70.3Q41.5 66.5 46 58.4L47.3 59.7Q45.1 65.1 41.8 69.2Q38.5 73.4 34.8 75.7Q31 78 27.3 78Q23.5 78 21.6 75.7Q19.8 73.3 19.8 70.6Q19.8 70.1 19.9 69.6Q19.9 69.1 20 68.5Q15.8 74 12.3 76.8Q8.8 79.7 5.1 79.7ZM31.2 38Q30 38 29.1 37.7Q28.3 37.3 27.8 36.9Q30.4 36.6 32.5 35.5Q34.6 34.5 34.6 32.1Q34.6 29.9 32.3 29Q30 28 25.3 28Q25.3 26 26.6 24.6Q28 23.2 30.4 23.2Q33.8 23.2 36 25.5Q38.2 27.7 38.2 30.9Q38.2 34 36.2 36Q34.3 38 31.2 38Z"],"n":[46.8,"M32.8 77Q29.1 77 27.2 75.2Q25.4 73.3 25.4 70.4Q25.4 68.4 26.2 66.1Q26.9 63.8 27.6 61.4Q28.3 59 28.3 56.8Q28.3 54.2 27.2 53.2Q26.1 52.2 24.5 52.2Q21.4 52.2 18.2 54.7Q15 57.2 12.1 61.1Q9.1 65 6.5 69.1Q3.9 73.2 1.9 76.5Q0.2 76.5 -1.4 75.9Q-2.9 75.3 -3.8 74.1Q-3.8 73.6 -2.8 71Q-1.7 68.4 -0.3 64.7Q1.1 61 2.2 57Q3.2 53 3.2 49.8Q3.8 49 5.2 48.3Q6.5 47.6 8 47.6Q11 47.6 11 50.3Q11 51.8 10.2 55Q9.5 58.3 8.3 62.1Q10.9 58.2 14.2 54.5Q17.5 50.7 21.1 48.2Q24.8 45.8 28.4 45.8Q32.5 45.8 34.4 48.6Q36.2 51.5 36.2 54.9Q36.2 58 35.2 60.6Q34.2 63.2 33.2 65.6Q32.1 68 32.1 70.4Q32.1 72.4 33 73.2Q33.8 73.9 34.9 73.9Q37.4 73.9 40 71.6Q42.5 69.3 44.9 65.7Q47.2 62.1 49 58.4L50.3 59.8Q48.2 64.7 45.6 68.6Q42.9 72.4 39.8 74.7Q36.6 77 32.8 77Z"],"p":[39.8,"M-6.1 103Q-6.9 103 -7.7 102.3Q-8.5 101.6 -8.9 100.8Q-9.4 99.9 -9.5 99.6Q-7.7 93.9 -6.2 89.6Q-4.7 85.2 -3.4 81Q-2.1 76.7 -1 71.3Q0.2 66 1.5 58.4Q2.7 50.7 4.1 39.6Q4.2 38.6 4.5 38.1Q4.8 37.7 6.1 37.7Q8.9 37.7 10.1 39.2Q11.3 40.7 11.3 42.5Q11.3 43.8 10.8 47Q10.3 50.3 9.3 54.7Q11.1 51.5 13.6 48.4Q16.1 45.2 19.3 43.2Q22.5 41.1 26.3 41.1Q30.8 41.1 33.8 44.3Q36.8 47.5 36.8 52.7Q36.8 56.6 35.1 60.9Q33.3 65.3 30.1 69.2Q26.9 73 22.6 75.4Q18.2 77.8 12.9 77.8Q10.1 77.8 8.4 77.2Q6.7 76.5 6.7 75.7Q6.7 75.2 7.5 75.2Q8.2 75.1 9.2 75.1Q13.4 75 17.2 73.1Q20.9 71.2 23.8 68.1Q26.6 64.9 28.2 61.1Q29.8 57.3 29.8 53.7Q29.8 50.5 28.5 48.3Q27.1 46.1 24.1 46.1Q21.6 46.1 19.1 47.7Q16.5 49.3 14.2 51.8Q12 54.4 10.2 57.1Q8.5 59.8 7.6 61.9Q5.8 69.1 4.1 75.9Q2.4 82.8 0.8 88.4Q-0.8 94 -2.1 97.7Q-3.5 101.4 -4.7 102.4Q-5.3 103 -6.1 103Z"],"h":[48.2,"M4.7 78.8Q2.7 78.8 1.7 75.5Q0.6 72.3 0.6 68.1Q0.6 63.4 2.2 56.8Q3.7 50.2 6.3 43Q9 35.7 12.2 28.7Q15.5 21.8 18.9 16.1Q22.3 10.4 25.4 7Q28.4 3.6 30.7 3.6Q32.6 3.6 33.5 5.8Q34.3 8 34.3 10.2Q34.3 12.9 33.1 16.9Q31.8 20.9 29.6 25.4Q27.4 30 24.5 34.3Q21.6 38.7 18.2 42.3Q14.7 46 11.2 48.1Q9.9 51.2 9.1 54.6Q8.3 58 8 61.1Q7.6 64.3 7.6 66.9Q7.6 67.8 7.7 68.5Q7.7 69.3 7.7 69.9Q8.8 67 10.2 63.6Q11.6 60.2 13.4 56.9Q15.2 53.6 17.4 50.9Q19.6 48.2 22.2 46.5Q24.8 44.9 28 44.9Q31 44.9 32.7 46.3Q34.4 47.8 35.2 49.9Q36 52 36 54.2Q36 57.4 35 60.2Q33.9 63.1 32.8 65.7Q31.7 68.3 31.7 70.7Q31.7 72.7 32.5 73.5Q33.4 74.3 34.6 74.3Q36.9 74.3 39.8 72.1Q42.6 69.9 45.5 66.2Q48.3 62.6 50.4 58.3L51.8 59.7Q49.6 64.6 46.5 68.7Q43.5 72.7 39.9 75.1Q36.3 77.4 32.2 77.4Q28.7 77.4 26.9 75.6Q25 73.7 25 70.9Q25 68.8 25.8 66.2Q26.6 63.6 27.4 61Q28.1 58.3 28.1 56Q28.1 53.4 27 52.4Q25.9 51.4 24.3 51.4Q21.8 51.4 19.8 53.3Q17.8 55.3 16.2 58.5Q14.6 61.6 13.2 65.1Q11.7 68.6 10.4 71.7Q9 74.8 7.7 76.8Q6.3 78.8 4.7 78.8ZM12.7 43.4Q15.5 41.2 18.1 37.8Q20.6 34.5 22.8 30.8Q25 27.1 26.8 23.5Q28.5 20 29.5 17.1Q30.4 14.2 30.4 12.8Q30.4 12.4 30.4 12.3Q30.3 12.2 30.2 12.1Q29.5 12.1 27.4 14.7Q25.3 17.4 22.6 21.8Q19.9 26.3 17.2 31.9Q14.6 37.5 12.7 43.4Z"],"ẩ":[43.9,"M5.1 79.7Q1.9 79.7 -0.3 77.6Q-2.6 75.5 -2.6 71.2Q-2.6 67.7 -1 63.5Q0.6 59.4 3.4 55.3Q6.2 51.3 9.8 48Q13.3 44.7 17.3 42.7Q21.3 40.7 25.3 40.7Q29.3 40.7 32.1 42.8Q34.8 44.9 34.8 48.4Q34.8 50.9 33.2 51.9Q31.7 52.9 29.4 52.8Q29.6 51.9 29.8 51Q29.9 50.1 29.9 49.2Q29.9 47 28.9 45.4Q27.9 43.7 25.2 43.7Q22.4 43.7 19.5 45.6Q16.6 47.6 14 50.8Q11.3 54 9.2 57.8Q7.1 61.5 5.9 65.1Q4.7 68.7 4.7 71.6Q4.7 75.3 7.2 75.3Q9.5 75.3 12.2 73.1Q15 70.9 17.9 67.6Q20.7 64.2 23.3 60.6Q25.9 57 27.9 54.2Q28.2 53.6 28.5 53.6Q29 53.7 30 54Q31 54.3 31.8 54.9Q32.6 55.5 32.6 56.4Q32.6 57.3 31.8 58.8Q30.9 60.4 29.8 62.3Q28.6 64.3 27.8 66.3Q26.9 68.3 26.9 70Q26.9 71.5 27.7 72.8Q28.4 74.2 30.1 74.2Q32.7 74.2 37.1 70.3Q41.5 66.5 46 58.4L47.3 59.7Q45.1 65.1 41.8 69.2Q38.5 73.4 34.8 75.7Q31 78 27.3 78Q23.5 78 21.6 75.7Q19.8 73.3 19.8 70.6Q19.8 70.1 19.9 69.6Q19.9 69.1 20 68.5Q15.8 74 12.3 76.8Q8.8 79.7 5.1 79.7ZM44.8 30.1Q43.8 30.1 43 29.8Q42.1 29.5 41.6 29.1Q43.8 28.8 45.4 27.8Q47 26.8 47 24.8Q47 22.6 44.8 21.5Q42.5 20.4 37.7 20.4Q37.7 18.4 39.1 17Q40.4 15.6 42.8 15.6Q46.2 15.6 48.4 18Q50.6 20.4 50.6 23.9Q50.6 26.7 49 28.4Q47.4 30.1 44.8 30.1ZM38.4 38.8Q36.9 36 35.1 34Q33.3 32 31 29.9Q28.1 30.9 25.6 32.2Q23.2 33.5 20.8 35.4Q20.1 35 19.9 34.4Q19.7 33.7 19.7 33.2Q19.7 31.7 21 30.2Q22.4 28.7 24.4 27.4Q26.3 26.1 28.2 25.3Q30.1 24.5 31.1 24.5Q32.3 24.5 33.9 25.6Q35.5 26.7 37 28.4Q38.4 30.1 39.4 32Q40.3 33.9 40.3 35.4Q40.3 36.4 39.9 37.3Q39.4 38.2 38.4 38.8Z"],"m":[65.1,"M51 78.1Q47.4 78.1 45.7 75.9Q44 73.7 44 70.6Q44 68.2 44.8 65.8Q45.5 63.3 46.2 60.9Q46.9 58.6 46.9 56.8Q46.9 54.9 46.1 54.1Q45.3 53.4 44.2 53.4Q41.8 53.4 38.8 57.1Q35.8 60.9 31.2 67.9Q29.6 70.3 28.4 72.8Q27.2 75.3 26.2 77.2Q25.3 77.2 24.1 77Q22.8 76.8 21.8 76.3Q20.8 75.8 20.8 75Q20.8 74.3 21.8 71.7Q22.7 69 24 65.5Q25.2 62 26.2 58.5Q27.2 54.9 27.2 52.4Q27.2 50.8 26.7 49.8Q26.1 48.8 24.8 48.8Q22.6 48.8 19.6 51.4Q16.5 54 13.2 58.2Q10 62.5 7.1 67.5Q4.1 72.6 2.3 77.7Q1.4 77.7 0 77.3Q-1.4 77 -2.5 76.5Q-3.5 75.9 -3.5 75.4Q-3.5 75 -2.5 72.1Q-1.6 69.2 -0.4 65Q0.8 60.9 1.9 56.6Q3 52.3 3.2 49.1Q3.7 48.2 5.2 47.5Q6.7 46.7 8.1 46.7Q9.5 46.7 10.3 47.5Q11.1 48.3 11.1 49.6Q11.1 50.8 10.5 53.5Q9.8 56.2 8.9 59.6Q10.9 56.5 13.4 53.4Q15.9 50.2 18.6 47.6Q21.3 45 24.1 43.4Q26.8 41.8 29.4 41.8Q32.7 41.8 33.9 44.2Q35.1 46.6 35.1 49.7Q35.1 51.8 34.7 54Q34.3 56.3 33.7 58.3Q33.1 60.3 32.5 61.8Q34.5 58.3 37 55.1Q39.4 52 42.3 50Q45.2 48 48.4 48Q51.8 48 53.2 50Q54.5 52.1 54.5 54.8Q54.5 57.4 53.6 60.4Q52.7 63.4 51.8 66.2Q50.9 69 50.9 71Q50.9 72.2 51.5 73.2Q52.1 74.2 53.7 74.2Q56.5 74.2 59 71.7Q61.4 69.1 63.6 65.4Q65.7 61.8 67.2 58.4L68.5 60.1Q66.9 64.2 64.4 68.4Q61.9 72.6 58.6 75.3Q55.2 78.1 51 78.1Z"],"ớ":[36.7,"M6.8 78.2Q2.4 78.2 0.7 75.5Q-1.1 72.7 -1.1 69Q-1.1 65.9 -0.1 62.6Q0.9 59.2 2.6 56.3Q4.3 53.4 6.4 51.6Q8.5 49.9 10.6 49.9Q11.2 49.9 11.9 50Q12.5 50.2 13 50.5Q12 51.6 10.8 53.8Q9.5 55.9 8.4 58.5Q7.3 61.2 6.6 63.9Q5.9 66.5 5.9 68.4Q5.9 71.1 6.9 72.4Q7.8 73.8 9.5 73.8Q11.5 73.8 14.3 71.5Q17.1 69.3 19.8 66.1Q16.9 63.6 15.4 60Q13.9 56.3 13.9 52Q13.9 49.1 15 46.3Q16.1 43.5 18.4 41.6Q20.6 39.8 24 39.8Q28.2 39.8 29.7 42Q31.2 44.3 31.2 47.6Q31.2 51.5 29.3 56.2Q27.4 60.9 24.5 65.2Q26.1 66 28 66Q29.6 66 31.6 65.3Q33.6 64.7 35.6 63.1Q37.6 61.5 38.8 58.7L40.2 59.8Q38.1 64.7 34.5 66.8Q30.8 68.8 27.4 68.8Q26.1 68.8 24.9 68.5Q23.7 68.3 22.6 67.9Q19.2 72.2 15 75.2Q10.8 78.2 6.8 78.2ZM21.9 63.3Q24.3 59.6 26 55.6Q27.7 51.6 27.7 48Q27.7 45.3 26.9 44Q26.1 42.8 24.7 42.8Q22.8 42.8 20.7 45.6Q18.6 48.5 18.6 52.8Q18.6 55.4 19.5 58.4Q20.3 61.4 21.9 63.3ZM34.6 45.6Q32.3 45.6 30.5 44.5Q28.7 43.4 27.1 42.3Q25.5 41.3 23.6 41.3L24 39.8Q26.3 39.8 27.5 40.4Q28.7 41 29.8 41.5Q30.8 42.1 32.7 42.1Q35.7 42.1 35.7 39.5Q35.7 37.6 34.5 36.3Q33.3 35 32 34.1Q32.8 33.1 33.8 32.5Q34.9 32 36.4 32Q38.5 32 39.9 33.8Q41.3 35.7 41.3 38.5Q41.3 41.4 39.5 43.5Q37.7 45.6 34.6 45.6ZM22.4 32.6Q21.5 32.2 21.1 31.2Q20.7 30.2 20.7 29.8Q20.7 28.9 21.8 27Q22.8 25.1 24.4 22.9Q26 20.8 27.8 19.3Q29.5 17.9 31.1 17.9Q32 17.9 32.7 18.5Q33.4 19.2 33.5 21.1Q30 24.3 27.3 27Q24.6 29.7 22.4 32.6Z"],"i":[24.2,"M7.5 77.7Q3.4 77.7 1.4 75.2Q-0.6 72.7 -0.6 69.2Q-0.6 66.9 0.2 63.4Q1.1 59.9 2.5 56Q3.9 52.2 5.8 48.8Q7.6 45.4 9.8 43.2Q11.9 41.1 14 41.1Q15 41.1 15.7 41.7Q16.4 42.3 16.4 43.5Q16.4 44.7 14.9 47.4Q13.3 50.1 11.2 53.5Q9.2 57 7.7 60.8Q6.1 64.6 6.1 68Q6.1 71.5 7.2 72.7Q8.4 73.8 10.8 73.8Q14.2 73.8 18.1 70.4Q22 67 26.3 58.5L27.4 59.7Q24.3 68.3 18.9 73Q13.5 77.7 7.5 77.7ZM19.4 32.2Q17.7 32.2 16.4 31.3Q15 30.5 15 28.7Q15 26.5 17.5 24.9Q20 23.3 22.5 23.3Q24.1 23.3 25.2 24Q26.2 24.7 26.2 26.6Q26.2 28.5 24.1 30.3Q21.9 32.2 19.4 32.2Z"],"K":[60.6,"M51.1 83.7Q48.8 83.7 45.9 81.2Q42.9 78.6 39.6 74.4Q36.3 70.2 33.1 65.2Q29.9 60.3 27.2 55.3Q24.4 50.4 22.5 46.4L13 77.2Q12.3 79.5 10.7 80.5Q9 81.5 7.1 81.7Q5.2 81.9 3.4 81.9Q4.8 79 6.2 75.4Q7.5 71.8 9.3 66.8Q11.1 61.7 13.6 54.5Q16.1 47.2 19.6 37.1Q23 27 27.8 13.2Q28.1 12.4 28.6 11.1Q29.1 9.7 29.1 8.5Q29.1 7.5 28.6 6.9Q28.1 6.3 26.8 6.3Q24.4 6.3 22.2 8.2Q20 10.1 18.2 13Q16.5 15.9 15.6 19Q14.6 22.1 14.6 24.5Q14.6 26.6 15.2 28.3Q11.6 28.3 10.1 26.6Q8.6 24.9 8.6 22.4Q8.6 19 10.6 15.5Q12.6 12.1 15.8 9.2Q19 6.4 22.5 4.7Q26 3 28.9 3Q31.9 3 32.9 4.6Q33.8 6.2 33.8 8.1Q33.8 9.2 33.6 10.3Q33.4 11.4 33.1 12.3L25 38.5Q26.3 36.9 28.3 35.4Q30.3 33.9 33 31.7Q37.9 27.8 43 23Q48.2 18.2 52.8 13Q57.4 7.8 60.6 2.9Q61.3 3.7 61.6 5.2Q61.8 6.8 61.8 7.6Q61.8 10.7 59.2 14.4Q56.7 18.1 52.6 22Q48.5 26 43.6 29.8Q38.7 33.6 33.9 37Q29.1 40.4 25.3 42.9Q28.3 47.9 31.2 52.5Q34.1 57 37.5 61.4Q41 65.7 45.6 70.2Q50.2 74.8 56.7 80.1Q55.9 81.5 54.4 82.6Q52.8 83.7 51.1 83.7Z"],"u":[43.9,"M7.5 78Q4.1 78 2.1 74.9Q0 71.8 0 67.8Q0 64.9 0.9 61.1Q1.8 57.3 3.2 53.6Q4.7 50 6.2 47.6Q7.7 45.2 8.9 45.2Q9.4 45.2 10.7 45.8Q12 46.4 12.9 47.4Q11.8 49.1 10.2 52.5Q8.6 55.9 7.4 59.8Q6.2 63.8 6.2 67.1Q6.2 67.8 6.4 69.4Q6.6 71 7.3 72.3Q8.1 73.6 9.6 73.6Q11.5 73.6 13.4 71.7Q15.4 69.7 17.4 66.7Q19.5 63.6 21.5 60.1Q23.4 56.6 25 53.3Q26.6 50 27.7 47.8Q28.4 47.9 29.7 48.2Q30.9 48.6 31.9 49.1Q32.9 49.7 32.9 50.7Q32.9 51.1 31.9 53.3Q30.9 55.5 29.6 58.6Q28.3 61.8 27.3 65Q26.3 68.3 26.3 70.8Q26.3 72.5 27 73.5Q27.7 74.6 29.4 74.6Q31.5 74.6 34.5 72.7Q37.4 70.8 40.5 67.2Q43.6 63.6 46 58.5L47.4 59.5Q45.3 64.9 41.9 69.1Q38.4 73.3 34.6 75.7Q30.7 78 27 78Q24.3 78 22.8 76.9Q21.3 75.8 20.7 73.9Q20.1 72.1 20 70Q20 69 20.1 68Q20.3 67 20.5 66Q18.7 69.1 16.6 71.8Q14.6 74.6 12.3 76.3Q10 78 7.5 78Z"],"y":[39.3,"M4.5 103Q2 103 0 101.6Q-2 100.2 -2 97.3Q-2 94.1 -0.3 91.6Q1.4 89.1 4.2 86.9Q7 84.8 10.5 82.9Q14 81.1 17.6 79.4Q18.9 75.9 20.3 71.4Q21.7 66.9 22.9 62Q19.7 66.9 16.1 70.5Q12.5 74.1 8.4 74.1Q6.5 74.1 4.6 73.2Q2.7 72.4 1.5 70.6Q0.2 68.8 0.2 65.9Q0.2 63.2 1.2 59.5Q2.1 55.8 3.5 52.2Q4.9 48.7 6.5 46.4Q8 44.1 9.1 44.1Q9.6 44.1 10.7 44.4Q11.8 44.8 12.8 45.4Q13.8 46 13.9 46.7Q13 48 11.9 50.4Q10.8 52.7 9.8 55.6Q8.7 58.5 8 61.2Q7.3 63.9 7.3 65.9Q7.3 67.6 8.1 68.7Q8.8 69.8 10.7 69.8Q12.7 69.8 15.1 67.9Q17.4 66.1 19.7 63.2Q22 60.4 24 57.2Q24.2 56.3 24.5 55Q24.7 53.7 25 52.4Q25.4 50.9 26.6 49.2Q27.7 47.5 30.2 47.5Q30.8 47.5 31.4 47.5Q31.9 47.6 32.6 47.8Q32.6 49.4 31.7 53.8Q30.7 58.1 29 63.8Q27.2 69.6 24.9 75.6Q29.4 73.8 34 69.8Q38.5 65.7 41.3 58.6L42.7 59.8Q41.2 64.6 38.2 68.2Q35.1 71.8 31.3 74.4Q27.5 77 23.7 78.7Q21.1 85.1 18 90.7Q14.9 96.2 11.5 99.6Q8.1 103 4.5 103ZM3.8 99.6Q5.4 99.6 8.9 95.7Q12.4 91.7 16.3 82.4Q12.5 84.4 9.1 86.6Q5.6 88.7 3.5 91.2Q1.4 93.7 1.4 96.7Q1.4 97.6 2 98.6Q2.5 99.6 3.8 99.6Z"],"ế":[33.6,"M11.1 79.4Q4.9 79.4 1.7 76Q-1.5 72.6 -1.5 67.6Q-1.5 63.2 0.8 58.2Q3 53.2 6.8 48.8Q10.5 44.4 15.1 41.7Q19.6 39 24.1 39Q26.5 39 28.6 40.2Q30.6 41.5 30.6 45.3Q30.6 49.1 28.4 52.4Q26.2 55.7 22.5 58.3Q18.8 60.9 14.5 62.5Q10.1 64.2 5.7 64.7Q5.5 65.5 5.5 66.2Q5.4 67 5.4 67.8Q5.4 69 5.7 70.4Q5.9 71.8 6.8 73.1Q7.6 74.4 9.2 75.2Q10.7 76 13.2 76Q17.5 76 21.7 73.6Q25.9 71.2 29.6 67.2Q33.2 63.3 35.7 58.5L37.2 59.6Q34.5 65.6 30.3 70Q26.1 74.5 21.1 77Q16.2 79.4 11.1 79.4ZM6.4 62.2Q9.1 61.5 12.4 59.8Q15.7 58.1 18.8 55.8Q21.9 53.4 23.9 50.5Q25.9 47.7 25.9 44.6Q25.9 43.5 25.5 43Q25.1 42.5 23.9 42.5Q21.6 42.5 19 44.2Q16.3 46 13.9 48.9Q11.4 51.8 9.4 55.2Q7.4 58.7 6.4 62.2ZM39.6 28.4Q38.5 27.9 38 27Q37.4 26.2 37.4 25.4Q37.4 24.4 38.3 22.7Q39.2 21.1 40.6 19.4Q42 17.8 43.6 16.6Q45.2 15.5 46.5 15.5Q47.4 15.5 48.1 16.2Q48.8 16.9 49 18.7Q47.3 20.2 45.6 21.8Q43.9 23.5 42.4 25.1Q40.8 26.8 39.6 28.4ZM35.7 38Q34.2 35.2 32.4 33.2Q30.6 31.2 28.3 29.1Q25.4 30.1 23 31.4Q20.5 32.7 18.1 34.6Q17.4 34.2 17.2 33.5Q17 32.9 17 32.4Q17 30.9 18.4 29.4Q19.7 27.9 21.7 26.6Q23.6 25.3 25.5 24.5Q27.4 23.7 28.4 23.7Q29.6 23.7 31.2 24.8Q32.8 25.9 34.2 27.6Q35.7 29.3 36.7 31.2Q37.6 33.1 37.6 34.6Q37.6 35.6 37.2 36.5Q36.7 37.4 35.7 38Z"],"ã":[43.9,"M5.1 79.7Q1.9 79.7 -0.3 77.6Q-2.6 75.5 -2.6 71.2Q-2.6 67.7 -1 63.5Q0.6 59.4 3.4 55.3Q6.2 51.3 9.8 48Q13.3 44.7 17.3 42.7Q21.3 40.7 25.3 40.7Q29.3 40.7 32.1 42.8Q34.8 44.9 34.8 48.4Q34.8 50.9 33.2 51.9Q31.7 52.9 29.4 52.8Q29.6 51.9 29.8 51Q29.9 50.1 29.9 49.2Q29.9 47 28.9 45.4Q27.9 43.7 25.2 43.7Q22.4 43.7 19.5 45.6Q16.6 47.6 14 50.8Q11.3 54 9.2 57.8Q7.1 61.5 5.9 65.1Q4.7 68.7 4.7 71.6Q4.7 75.3 7.2 75.3Q9.5 75.3 12.2 73.1Q15 70.9 17.9 67.6Q20.7 64.2 23.3 60.6Q25.9 57 27.9 54.2Q28.2 53.6 28.5 53.6Q29 53.7 30 54Q31 54.3 31.8 54.9Q32.6 55.5 32.6 56.4Q32.6 57.3 31.8 58.8Q30.9 60.4 29.8 62.3Q28.6 64.3 27.8 66.3Q26.9 68.3 26.9 70Q26.9 71.5 27.7 72.8Q28.4 74.2 30.1 74.2Q32.7 74.2 37.1 70.3Q41.5 66.5 46 58.4L47.3 59.7Q45.1 65.1 41.8 69.2Q38.5 73.4 34.8 75.7Q31 78 27.3 78Q23.5 78 21.6 75.7Q19.8 73.3 19.8 70.6Q19.8 70.1 19.9 69.6Q19.9 69.1 20 68.5Q15.8 74 12.3 76.8Q8.8 79.7 5.1 79.7ZM39.4 35Q36.7 35 33.8 33.8Q30.8 32.7 27.9 31.5Q24.9 30.3 22 30.3Q20.5 30.3 19.1 30.6Q17.6 31 16.2 31.8Q17.9 28.9 20.1 27.7Q22.4 26.5 25 26.5Q27.8 26.5 30.8 27.7Q33.8 28.9 37 30.1Q40.1 31.3 43.4 31.3Q45.5 31.3 47.7 30.4Q45.9 32.8 43.9 33.9Q41.9 35 39.4 35Z"],"C":[54.6,"M22.9 83.7Q15.7 83.7 11.2 80.2Q6.6 76.6 4.6 70.9Q2.5 65.3 2.5 59.2Q2.5 51.3 4.9 43.3Q7.3 35.3 11.5 28.1Q15.7 20.9 21.1 15.2Q26.4 9.6 32.4 6.3Q38.3 3.1 44.1 3.1Q48.3 3.1 51 5.1Q53.7 7.1 53.7 11.9Q53.7 14.8 52.7 18.4Q51.7 22.1 50 25.5Q48.2 28.9 46.1 31.1Q44 33.3 41.9 33.3Q41 33.3 40 32.8Q39.1 32.2 38.4 30.7Q39.9 29 41.8 26.5Q43.6 24 45.4 21.2Q47.1 18.4 48.2 15.6Q49.2 12.9 49.2 10.9Q49.2 8.9 48.1 7.7Q47 6.6 44.4 6.6Q40.1 6.6 35.5 10Q30.8 13.4 26.5 19.1Q22.1 24.9 18.7 32Q15.2 39.1 13.2 46.5Q11.1 53.9 11.1 60.6Q11.1 65.5 12.5 69.9Q13.9 74.3 17.1 77Q20.3 79.8 25.3 79.8Q30.6 79.8 35.9 76.8Q41.2 73.8 45.7 68.9Q50.1 64 52.7 58.4L54.5 59.6Q51.1 66.2 46.4 71.7Q41.6 77.1 35.7 80.4Q29.8 83.7 22.9 83.7Z"],"b":[39.9,"M9.7 82.3Q4.3 82.3 1.6 78.8Q-1 75.4 -1 69.5Q-1 64.5 0.7 57.8Q2.4 51 5.2 43.5Q8 36.1 11.4 29Q14.9 22 18.4 16.2Q21.9 10.5 25.1 7Q28.2 3.6 30.3 3.6Q32.1 3.6 33 5.7Q33.8 7.9 33.8 10.1Q33.8 12.9 32.6 16.9Q31.4 20.9 29.2 25.4Q27 30 24.1 34.4Q21.2 38.8 17.8 42.4Q14.4 46 10.9 48.1Q10.2 49.3 9.1 52.6Q8 56 7.1 60.4Q6.2 64.7 6.2 68.9Q6.2 72.9 7.4 75.7Q8.6 78.4 11.6 78.4Q14.4 78.4 17.4 76Q20.5 73.6 22.4 70Q18.7 68.1 16.9 64.4Q15 60.8 15 57Q15 52.2 17.6 49.2Q20.1 46.3 23.7 46.3Q26.7 46.3 28.5 48.7Q30.3 51.1 30.3 55.8Q30.3 59 29.5 62.4Q28.6 65.8 27 69.1Q27.6 69.1 28.2 69.2Q28.7 69.3 29.3 69.3Q32.9 69.3 35.4 67.5Q37.8 65.7 39.5 63.2Q41.1 60.6 42.2 58.3L43.5 59.9Q40.8 66.5 37 69Q33.2 71.5 28.7 71.5Q28 71.5 27.3 71.5Q26.6 71.4 25.9 71.3Q23.1 75.9 19.1 79.1Q15.1 82.3 9.7 82.3ZM23.6 67.6Q24.7 65.4 25.2 63Q25.8 60.6 25.8 58Q25.8 54.5 24.9 52.6Q23.9 50.7 22.6 50.7Q21.2 50.7 20.1 52.6Q19 54.6 19 57.5Q19 60 20.1 63Q21.1 65.9 23.6 67.6ZM12.2 43.4Q14.9 41.2 17.4 37.9Q20 34.6 22.2 30.9Q24.5 27.3 26.2 23.7Q27.9 20.2 28.9 17.3Q29.9 14.4 30 12.9Q30 12.5 29.9 12.3Q29.8 12.2 29.7 12.1Q28.9 12.2 26.7 15Q24.5 17.8 21.8 22.3Q19.1 26.9 16.5 32.4Q13.9 37.9 12.2 43.4Z"],"o":[36.7,"M6.8 78.2Q2.4 78.2 0.7 75.5Q-1.1 72.7 -1.1 69Q-1.1 65.9 -0.1 62.6Q0.9 59.2 2.6 56.3Q4.3 53.4 6.4 51.6Q8.5 49.9 10.6 49.9Q11.2 49.9 11.9 50Q12.5 50.2 13 50.5Q12 51.6 10.8 53.8Q9.5 55.9 8.4 58.5Q7.3 61.2 6.6 63.9Q5.9 66.5 5.9 68.4Q5.9 71.1 6.9 72.4Q7.8 73.8 9.5 73.8Q11.5 73.8 14.3 71.5Q17.1 69.3 19.8 66.1Q16.9 63.6 15.4 60Q13.9 56.3 13.9 52Q13.9 49.1 15 46.3Q16.1 43.5 18.4 41.6Q20.6 39.8 24 39.8Q28.2 39.8 29.7 42Q31.2 44.3 31.2 47.6Q31.2 51.5 29.3 56.2Q27.4 60.9 24.5 65.2Q26.1 66 28 66Q29.6 66 31.6 65.3Q33.6 64.7 35.6 63.1Q37.6 61.5 38.8 58.7L40.2 59.8Q38.1 64.7 34.5 66.8Q30.8 68.8 27.4 68.8Q26.1 68.8 24.9 68.5Q23.7 68.3 22.6 67.9Q19.2 72.2 15 75.2Q10.8 78.2 6.8 78.2ZM21.9 63.3Q24.3 59.6 26 55.6Q27.7 51.6 27.7 48Q27.7 45.3 26.9 44Q26.1 42.8 24.7 42.8Q22.8 42.8 20.7 45.6Q18.6 48.5 18.6 52.8Q18.6 55.4 19.5 58.4Q20.3 61.4 21.9 63.3Z"]}
const aStroke='M31 52 C35 35 8 42 2 67 C-1 85 17 75 31 54 C13 83 31 85 49 59'
const oStroke='M12 49 C0 56 -4 82 12 76 C29 70 36 39 24 42 C10 44 15 82 41 58'
const strokes:Record<string,string[]>={
 S:['M42 35 C43 27 57 4 38 5 C21 5 -1 28 22 42 C34 49 46 51 44 66 C41 92 -12 87 4 59 L12 51'],
 'ả':[aStroke,'M25 29 C27 18 47 32 29 39'],
 n:['M8 46 L-1 76 C11 50 36 36 29 60 C21 80 38 82 51 59'],
 p:['M7 36 Q3 69 -8 104','M1 69 C12 31 43 36 33 58 Q24 82 5 76'],
 h:['M9 50 C24 40 45 0 29 9 C21 15 -3 64 5 76 C18 38 41 40 30 65 C26 82 43 77 52 59'],
 'ẩ':[aStroke,'M19 35 Q31 19 40 37','M37 20 C39 12 59 28 41 29'],
 m:['M7 45 L-1 76 C12 39 43 25 23 76 C36 43 56 41 50 61 C42 84 61 79 70 59'],
 'ớ':[oStroke,'M27 42 Q46 46 35 31','M20 32 L33 17'],
 i:['M16 41 C-5 68 0 91 29 59','M16 29 L21 26'],
 K:['M14 27 C2 20 34 -7 31 10 L9 70 L4 82','M61 1 Q56 17 22 41 Q35 70 58 82'],
 u:['M11 44 C-9 74 8 96 30 47 C11 85 37 81 48 58'],
 y:['M10 43 C-4 72 10 87 30 46 C24 69 11 114 1 100 C-7 82 40 81 43 58'],
 'ế':['M0 65 C32 60 35 30 10 48 C-14 69 7 94 38 59','M16 34 Q29 20 37 37','M38 27 L50 16'],
 'ã':[aStroke,'M15 31 C23 19 34 36 49 29'],
 C:['M39 33 C69 1 37 -7 14 29 C-10 77 24 105 56 58'],
 b:['M7 50 C28 31 38 -9 23 15 C-13 75 10 104 27 63 C33 30 3 45 23 68 Q34 74 45 58'],
 o:[oStroke]
}
function handLettering(title:string,index:number){
 let x=0,pen=0
 const script=[...title].map((char,i)=>{
  if(char===' '){x+=25;pen+=40;return ''}
  const [advance,shape]=outlines[char]
  const at=x
  x+=advance
  const id='ink-'+index+'-'+i
  const brush=strokes[char].map((d,j)=>{
   const duration=j&&char!=='K'&&char!=='p'?55:Math.round(58+advance*1.38)
   const delay=pen
   pen+=duration
   return `<path pathLength="1" d="${d}" style="--ms:${duration}ms;--delay:${delay}ms"/>`
  }).join('')
  return `<g transform="translate(${at} 0)">
   <mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-12" width="118" height="134">
    <g fill="none" stroke="white" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">${brush}</g>
   </mask>
   <path class="ink-shape" d="${shape}" style="--ink-mask:url(#${id})"/>
  </g>`
 }).join('')
 return `<svg aria-hidden="true" viewBox="-5 -2 ${x+14} 111" preserveAspectRatio="xMinYMid meet" fill="currentColor">${script}</svg>`
}
const signatures=tourTitles.map(handLettering)

// Keep existing review links, while using the combined look for normal visits.
const tourSample=new URLSearchParams(location.search).get('thu')??''
const tourPreset=new Map([['guong','mirror'],['nhip-tho','breathe'],['ket-hop','mirror breathe'],['combo','mirror breathe'],['combo-cuoi','mirror breathe'],['khuyen-mai','mirror breathe']]).get(tourSample)
const sampleStyle=tourPreset||'mirror breathe'


gsap.registerPlugin(ScrollTrigger)
function homeTour(){
 const captions=['Mới về','Khuyến mãi','Combo']
 const tabs=tourSections.map((id,i)=>
  `<button role="tab" type="button" id="tour-tab-${id}" aria-controls="tour-panel-${id}" aria-label="${captions[i]}" title="${shopSections[id][0]}" aria-selected="${i===0}" tabindex="${i?-1:0}"><span class="tab-caption">${svg(shopIcons[id])}${captions[i]}</span></button>`).join('')
 const panels=tourSections.map((id,i)=>
  `<div class="tour-panel" role="tabpanel" id="tour-panel-${id}" aria-labelledby="tour-tab-${id}" ${i?'inert hidden':''}>
     <div class="tour-frame"><div class="tour-row"></div></div>
   </div>`).join('')
 return `<section class="home-collections" aria-label="Khám phá sản phẩm">
  ${tourSections.map(()=>'<span class="tour-stop" aria-hidden="true"></span>').join('')}
  <div class="tour-stage ${sampleStyle}">
   <div class="tour-heading">
    <h2 class="tour-title"></h2><button type="button" class="tour-person" data-act="group" hidden></button>
    ${tourSections.map((id,index)=>{
     const [name,slug]=shopSections[id]
     return `<a class="tour-all" data-act="shop-section" href="#${id===1?newPath:slug}" data-id="${id}" aria-label="Xem tất cả ${name.toLocaleLowerCase('vi')}" ${index===0?'':'hidden'}>
     <svg class="brush-arrow" viewBox="0 0 166 48" aria-hidden="true"><use href="#brush-arrow"/></svg>
    </a>`
    }).join('')}
   </div>
   <div class="tour-tabs" role="tablist" aria-label="Nhóm sản phẩm">${tabs}</div>
   <div class="tour-window">${panels}</div>
  </div>
 </section>`
}
function mountTour(root:HTMLElement,restoreY=0){
 const scene=$('.tour-stage',root),track=$('.tour-window',scene),tabs=$$('[role=tab]',scene)
 const panels=$$('.tour-panel',scene),rows=$$('.tour-row',scene),cards=rows.map(row=>$$('.shop-card',row))
 const links=$$('.tour-all',scene),events=new AbortController(),signal=events.signal
 const title=$('.tour-title',scene),stops=$$('.tour-stop',root)
 let onePage=false,sideways=false
 let onScreen=false
 function sign(){
  if(!onScreen||current<0||signedTitles.has(current))return
  signedTitles.add(current)
  title.classList.remove('pending')
  if(!reduce.matches){
   title.classList.add('signing')
   // Release all masks once the last letter is complete.
   title.querySelector('svg>g:last-child mask path:last-child')?.addEventListener('animationend',()=>{
    title.classList.remove('signing')
   },{once:true})
  }
 }
 function heading(){
  title.setAttribute('aria-label',tourTitles[current])
  title.classList.remove('signing')
  title.classList.toggle('pending',!signedTitles.has(current)&&!reduce.matches)
  title.innerHTML=signatures[current]
  title.style.setProperty('--ratio',String(Number(title.firstElementChild!.getAttribute('viewBox')!.split(' ')[2])/111))
  sign()
 }
 // Observe the stable header, not the SVG whose width changes with each title.
 const inkObserver='IntersectionObserver' in window?new IntersectionObserver(records=>{
  if(signal.aborted)return
  const record=records[records.length-1]
  onScreen=record.isIntersecting&&record.intersectionRatio>=.5
  sign()
 },{threshold:.5}):null
 if(inkObserver)inkObserver.observe($('.tour-heading',scene))
 else onScreen=true
 const bound=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x))
 const state={offset:0}
 let current=-1,visible:number,slot:number,run:number,ranges:TourRange[],total:number,trigger:ScrollTrigger,instant=false,drag:Drag|null=null,entered=false,destination=-1
 function measure(){
  const width=track.getBoundingClientRect().width
  onePage=getComputedStyle(scene).getPropertyValue('--one-page').trim()==='1'
  // Stable native snap points keep a flick from skipping a collection.
  const unit=onePage?Math.round(scene.clientHeight*.53):bound(scene.clientHeight*.37,215,400)
  total=0
  ranges=cards.map((group,index)=>{
   const css=getComputedStyle(panels[index])
   const visible=Number(css.getPropertyValue('--shown'))
   const slot=width/visible
   const perColumn=Number(css.getPropertyValue('--rows'))||1
   const columns=group.map((card,n)=>onePage?n%visible:n)
   if(onePage){
    const first=unit*index
    stops[index].style.top=first+'px'
    total=first
    return {first,end:first+unit/2,moves:0,unit,visible,slot,columns}
   }
   const moves=Math.max(0,Math.ceil(group.length/perColumn)-visible)
   const start=total
   // A little room on both sides lets users read the final card before switching.
   total+=unit*(moves+.92)
   return {start,first:start+unit*.38,end:total,moves,unit,visible,slot,columns}
  })
  run=Math.round(total)
  root.style.setProperty('--run',run+'px')
 }
 // Animate only cards in view. A reversal cancels the previous entrance in place.
 const arrivals=new Map<HTMLElement,Animation>()
 function arrive(card:HTMLElement,dir:number,delay=0){
  arrivals.get(card)?.cancel()
  if(reduce.matches||!card.animate)return
  const shift=dir*Math.min(42,slot*.13)
  const vertical=onePage&&!sideways
  const entrance=card.animate([
   {opacity:0,transform:`translate3d(${vertical?0:shift}px,${vertical?dir*26:onePage?0:16}px,0)`},
   {opacity:1,transform:'translate3d(0,0,0)'}
  ],{duration:onePage?310:475,delay,fill:'backwards',easing:'cubic-bezier(.2,.76,.19,1)'})
  arrivals.set(card,entrance)
  entrance.onfinish=()=>arrivals.delete(card)
 }
 function introduce(dir:number){
  const list=cards[current].filter(el=>!el.inert)
  if(dir<0)list.reverse()
  list.forEach((card,n)=>arrive(card,dir,n*(onePage?22:90)))
 }
 // Each stop is an integral number of equal-width columns. Only the
 // in-between frames of a swipe or tween can cross a column boundary.
 function draw(){
  const offset=state.offset
  rows[current].style.transform='translate3d('+(-100*offset/visible)+'%,0,0)'
  const first=Math.round(offset)
  cards[current].forEach((card,n)=>{
   const col=ranges[current].columns[n]
   const outside=col<first||col>=first+visible
   if(card.inert!==outside)card.inert=outside
   card.classList.toggle('offstage',col+1<=offset||col>=offset+visible)
  })
 }
 function change(i:number,direction:number){
  const old=current
  current=i
  viewport.dataset.collection=String(tourSections[i])
  if(viewport.classList.contains('tour-pinned'))onScreen=true
  heading()
  tabs.forEach((tab,n)=>{
   tab.setAttribute('aria-selected',String(n===i))
   tab.tabIndex=n===i?0:-1
  })
  if(tabs.includes(document.activeElement as HTMLElement))tabs[i].focus({preventScroll:true})
  links.forEach((link,index)=>{link.hidden=index!==i})
  const moving=old>=0&&entered&&!reduce.matches
  gsap.killTweensOf(panels)
  panels.forEach((el,n)=>{
   el.inert=n!==i
   el.hidden=n!==i&&(!moving||n!==old)
   if(n!==old)gsap.set(el,{clearProps:'opacity,transform'})
  })
  if(moving){
   const vertical=onePage&&!sideways
   gsap.to(panels[old],{x:vertical?0:-direction*Math.min(48,slot*.18),y:vertical?-direction*24:0,opacity:0,duration:onePage ? .17 : .24,ease:'power2.inOut',
    onComplete:()=>{panels[old].hidden=true},clearProps:'opacity,transform'})
  }
 }
 function pinChrome(st:ScrollTrigger){
  const y=window.scrollY
  viewport.classList.toggle('tour-pinned',y>=st.start-1&&y<=st.end+1)
 }
 function render(st:ScrollTrigger,now=false){
  const distance=st.progress*total
  const index=ranges.findIndex((r,n)=>distance<r.end||n===ranges.length-1)
  const range=ranges[index]
  visible=range.visible
  slot=range.slot
  const travel=bound((distance-range.first)/range.unit,0,range.moves)
  const dragging=!onePage&&!!drag?.moved
  const offset=dragging&&!reduce.matches?travel:Math.round(travel)
  const switching=index!==current
  const dir=Math.sign(index-current)
  if(switching)change(index,dir)
  pinChrome(st)
  // Do not restart a tween on every wheel tick inside the same stop.
  if(now||switching||instant||reduce.matches||dragging){
   track.classList.toggle('is-moving',dragging)
   gsap.killTweensOf(state)
   destination=state.offset=offset
   draw()
   if(switching&&entered&&!instant)introduce(dir)
  }else if(offset!==destination){
   destination=offset
   track.classList.add('is-moving')
   gsap.to(state,{offset,duration:.46,ease:'power3.out',overwrite:true,onUpdate:draw,
    onComplete:()=>track.classList.remove('is-moving')})
  }
 }
 function seek(index:number,offset:number,immediate=false){
  if(index<0||index>=ranges.length)return
  const r=ranges[index]
  const distance=r.first+bound(offset,0,r.moves)*r.unit
  instant=immediate
  sideways=onePage&&!immediate
  window.scrollTo({top:Math.round(trigger.start+distance),behavior:'instant'})
  // Invalidate the cached scroll position before resolving a keyboard or swipe step.
  ScrollTrigger.update()
  render(trigger)
  instant=false
  sideways=false
 }
 function stepBy(dir:number){
  const n=Math.round(destination)+dir
  if(n<0&&current>0)seek(current-1,ranges[current-1].moves)
  else if(n>ranges[current].moves&&current<ranges.length-1)seek(current+1,0)
  else seek(current,n)
 }
 // After rotation the old scroll position may belong to a different collection.
 // Save the logical stop before the browser recalculates the scroll range.
 let measuredWidth=innerWidth
 let resume:{index:number; offset:number}|undefined
 window.addEventListener('resize',()=>{
  if(innerWidth===measuredWidth)return
  measuredWidth=innerWidth
  if(!resume && current>=0 && viewport.classList.contains('tour-pinned')){
   resume={index:current,offset:Math.round(destination)}
  }
 },{capture:true,passive:true,signal})
 measure()
 trigger=ScrollTrigger.create({
  trigger:root,start:'top top',end:()=>'+='+run,
  onRefreshInit:measure,onRefresh:st=>{
   if(!resume)return render(st,true)
   const {index,offset}=resume
   resume=undefined
   seek(index,offset,true)
  },
  onUpdate:st=>render(st)
 })
 render(trigger,true)
 window.addEventListener('scroll',()=>pinChrome(trigger),{passive:true,signal})
 // Observe the fixed frame. The last cards can be on screen even after
 // the translated row's original bounding box has left the viewport.
 const frames=$$('.tour-frame',scene)
 let restoring=restoreY>0
 const entry='IntersectionObserver' in window?new IntersectionObserver(records=>{
  if(signal.aborted)return
  const record=records.find(item=>item.target===frames[current])
  if(!record)return
  scene.classList.toggle('in-view',record.isIntersecting)
  if(record.isIntersecting){
   if(!entered&&!restoring)introduce(1)
   entered=true
   restoring=false
  }else if(record.boundingClientRect.top>=innerHeight){
   entered=restoring=false
  }
 },{threshold:0}) : null
 if(entry)frames.forEach(row=>entry.observe(row))
 else{entered=true;scene.classList.add('in-view')}
 track.addEventListener('focusin',e=>{
  const card=(e.target as Element).closest<HTMLElement>('.shop-card')
  if(card)arrivals.get(card)?.finish()
 },{signal})
 tabs.forEach((tab,i)=>{
  tab.addEventListener('click',()=>seek(i,0),{signal})
  tab.addEventListener('keydown',e=>{
   let next
   if(e.key==='ArrowRight')next=(i+1)%tabs.length
   else if(e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length
   else if(e.key==='Home')next=0
   else if(e.key==='End')next=tabs.length-1
   else return
   e.preventDefault();e.stopPropagation()
   seek(next,0)
   tabs[next].focus({preventScroll:true})
  },{signal})
 })
 // Vertical gestures stay with the browser, including momentum, pinch zoom
 // and leaving the tour. A horizontal swipe selects a single adjacent tab.
 function acceptGesture(e:PointerEvent){
  return onePage||track.contains(e.target as Node)
 }
 let suppress=false
 scene.addEventListener('click',e=>{
  if(!suppress||!e.detail)return
  e.preventDefault();e.stopPropagation()
  suppress=false
 },{signal,capture:true})
 scene.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||!acceptGesture(e))return
  suppress=false
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:window.scrollY,moved:false,group:current}
 },{signal})
 scene.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=drag.x-e.clientX,dy=drag.y-e.clientY
  if(onePage){
   if(!drag.moved){
    if(Math.abs(dy)>8&&Math.abs(dy)>=Math.abs(dx)){drag=null;return}
    if(Math.abs(dx)<10||Math.abs(dx)<1.25*Math.abs(dy))return
    drag.moved=suppress=true
    scene.setPointerCapture(e.pointerId)
   }
   return
  }
  if(!drag.moved){
   if(Math.abs(dx)<8||Math.abs(dx)<Math.abs(dy))return
   drag.moved=suppress=true
   track.setPointerCapture(e.pointerId)
   const r=ranges[current]
   drag.stop=Math.round(state.offset)
   drag.group=current
   drag.start=trigger.start+r.first+state.offset*r.unit
  }
  window.scrollTo({top:bound(drag.start+dx/slot*ranges[current].unit,trigger.start,trigger.end),behavior:'instant'})
 },{signal})
 function release(e:PointerEvent){
  if(!drag||drag.id!==e.pointerId)return
  const {moved,stop,group,x,y}=drag
  if(onePage){
   drag=null
   const dx=x-e.clientX,dy=y-e.clientY
   if(moved&&e.type==='pointerup'&&Math.abs(dx)>=Math.min(44,scene.clientWidth*.09)&&Math.abs(dx)>1.15*Math.abs(dy)){
    seek(group+Math.sign(dx),0)
   }
   if(moved)setTimeout(()=>{suppress=false},180)
   return
  }
  if(moved)ScrollTrigger.update()
  drag=null
  track.classList.remove('is-moving')
  if(moved){
   const distance=state.offset-stop!
   const shortSwipe=group===current&&Math.abs(distance)*slot>=Math.min(48,slot*.3)&&Math.abs(distance)<.5
   seek(current,shortSwipe?stop!+Math.sign(distance):Math.round(state.offset))
   setTimeout(()=>{suppress=false},160)
  }
 }
 scene.addEventListener('pointerup',release,{signal})
 scene.addEventListener('pointercancel',release,{signal})
 scene.addEventListener('pointerleave',e=>{if(!drag?.moved)release(e)},{signal})
 // Vertical wheel and touch scrolling stay native, including at both boundaries.
 let wheelX=0,wheelTime=0,wheelTaken=false
 scene.addEventListener('wheel',e=>{
  if(e.ctrlKey||Math.abs(e.deltaX)<=Math.abs(e.deltaY)||isDrawerOpen())return
  const y=window.scrollY
  if(y<trigger.start-1||y>trigger.end+1)return
  if(e.cancelable)e.preventDefault()
  const delta=e.deltaX*(e.deltaMode===1?16:1)
  if(!onePage){window.scrollBy(0,delta);return}
  if(e.timeStamp-wheelTime>180){wheelX=0;wheelTaken=false}
  wheelTime=e.timeStamp
  wheelX+=delta
  if(!wheelTaken&&Math.abs(wheelX)>35){
   wheelTaken=true
   seek(current+Math.sign(wheelX),0)
  }
 },{passive:false,signal})
 return {
  stepBy,
  preview(){
   const last=ranges.length-1
   if(tourSample==='combo-cuoi')seek(last,ranges[last].moves,true)
   else if(tourSample==='combo')seek(last,0,true)
   else if(tourSample==='khuyen-mai')seek(1,0,true)
   else seek(0,0,true)
  },
  reset(){ScrollTrigger.update();render(trigger,true)},
  destroy(){
   events.abort()
   trigger.kill()
   entry?.disconnect()
   inkObserver?.disconnect()
   arrivals.forEach(animation=>animation.cancel())
   arrivals.clear()
   gsap.killTweensOf([state,...panels,...cards.flat()])
   viewport.classList.remove('tour-pinned')
  }
 }
}


return {mountTour,homeTour,tourSample,tourPreset,tourSections,refresh:()=>ScrollTrigger.refresh()}
}
