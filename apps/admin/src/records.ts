import {ref,watch} from 'vue';
export type RecordRow={id:string; [key:string]:string|number};
export function useRecords(key:string,seed:RecordRow[]){let initial=seed;try{const raw=localStorage.getItem('dop-v12-'+key);if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed)&&parsed.every(x=>x&&typeof x.id==='string'))initial=parsed}}catch{}const rows=ref<RecordRow[]>(initial);watch(rows,v=>{try{localStorage.setItem('dop-v12-'+key,JSON.stringify(v))}catch{}},{deep:true});return rows}
