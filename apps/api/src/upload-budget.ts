export class UploadBudget {
  private readonly counts = new Map<string, number>();
  private total = 0;
  private readonly perActor:number;
  private readonly global:number;
  constructor(perActor=2, global=16) {this.perActor=perActor;this.global=global;}
  acquire(actor: string): (() => void) | undefined {
    const count=this.counts.get(actor)??0;
    if(count>=this.perActor||this.total>=this.global)return;
    this.counts.set(actor,count+1);this.total++;
    let released=false;
    return ()=>{
      if(released)return;released=true;this.total--;
      const left=(this.counts.get(actor)??1)-1;
      if(left)this.counts.set(actor,left);else this.counts.delete(actor);
    };
  }
}
