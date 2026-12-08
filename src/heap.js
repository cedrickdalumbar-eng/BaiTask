// Scores are integer hundredths internally to avoid floating-point comparison errors.
export const WEIGHTS = Object.freeze({ difficulty:25, importance:35, deadline:40 });
export function localDate(date=new Date()) {return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;}
function ordinal(s){return Date.parse(s+'T00:00:00Z')/86400000;}
export function daysRemaining(due,today=localDate()){return due?ordinal(due)-ordinal(today):Infinity;}
export function urgency(task,today=localDate()){
 const days=daysRemaining(task.due,today), deadline=Math.max(1,10-Math.max(0,days));
 const difficulty=Number(task.difficulty),importance=Number(task.importance);
 const points=WEIGHTS.difficulty*difficulty+WEIGHTS.importance*importance+WEIGHTS.deadline*deadline;
 return {days,deadline,difficulty,importance,points,score:points/100};
}
export function makeNode(task,today=localDate()){return {id:task.id,title:task.title,folderId:task.folderId,due:task.due||'',...urgency(task,today)};}
// Positive means a has higher priority. Ties: earlier deadline, then stable ID.
export function compare(a,b){return a.points-b.points || (a.due===b.due?0:(a.due||'9999-12-31')<(b.due||'9999-12-31')?1:-1) || (a.id===b.id?0:a.id<b.id?1:-1);}
export class MaxHeap {
 constructor(nodes=[],record=true){this.items=[];this.positions=new Map();this.steps=[];this.record=record;if(nodes.length)this.build(nodes);}
 snapshot(message,active=[]){if(this.record)this.steps.push({message,active,items:this.items.map(n=>({...n}))});}
 begin(message){this.steps=[];this.snapshot(message);}
 swap(i,j){const a=this.items;[a[i],a[j]]=[a[j],a[i]];this.positions.set(a[i].id,i);this.positions.set(a[j].id,j);this.snapshot(`Swap index ${i} (${a[j].title}) with ${j} (${a[i].title}).`,[i,j]);}
 up(i){while(i>0){const p=Math.floor((i-1)/2);this.snapshot(`Compare child ${i} with parent ${p}.`,[i,p]);if(compare(this.items[i],this.items[p])<=0)break;this.swap(i,p);i=p;}}
 down(i){const a=this.items;while(i<a.length){const l=2*i+1,r=l+1;let best=i;if(l<a.length){this.snapshot(`Compare index ${best} with left child ${l}.`,[best,l]);if(compare(a[l],a[best])>0)best=l;}if(r<a.length){this.snapshot(`Compare index ${best} with right child ${r}.`,[best,r]);if(compare(a[r],a[best])>0)best=r;}if(best===i)break;this.swap(i,best);i=best;}}
 build(nodes){this.begin('Build heap from active tasks.');this.items=nodes.map(n=>({...n}));this.positions=new Map(this.items.map((n,i)=>[n.id,i]));this.snapshot('Place nodes in a complete binary tree.');for(let i=Math.floor(this.items.length/2)-1;i>=0;i--)this.down(i);this.snapshot('Heap ready: the maximum is at index 0.');return this;}
 insert(n){if(this.positions.has(n.id))throw Error('Duplicate task ID');this.begin(`Insert ${n.title} (${n.score.toFixed(2)}).`);const i=this.items.length;this.items.push({...n});this.positions.set(n.id,i);this.snapshot(`Append node at index ${i}.`,[i]);this.up(i);this.snapshot('Insertion complete.');return this.peek();}
 update(n){const i=this.positions.get(n.id);if(i===undefined)return this.insert(n);this.begin(`Update ${n.title}: ${this.items[i].score.toFixed(2)} → ${n.score.toFixed(2)}.`);const old=this.items[i];this.items[i]={...n};this.snapshot(`Replace value at index ${i}.`,[i]);if(compare(n,old)>0)this.up(i);else this.down(i);this.snapshot('Priority update complete.');}
 remove(id){const i=this.positions.get(id);if(i===undefined)return null;const removed=this.items[i];this.begin(`Remove ${removed.title} at index ${i}.`);const last=this.items.pop();this.positions.delete(id);if(i<this.items.length){this.items[i]=last;this.positions.set(last.id,i);this.snapshot(`Move last node ${last.title} into index ${i}.`,[i]);const p=Math.floor((i-1)/2);if(i>0&&compare(this.items[i],this.items[p])>0)this.up(i);else this.down(i);}else this.snapshot('Remove last node.');this.snapshot('Removal complete.');return removed;}
 peek(){return this.items[0]||null;}
 extractMax(){return this.peek()?this.remove(this.peek().id):null;}
 sorted(){const copy=new MaxHeap([],false);copy.items=this.items.map(n=>({...n}));copy.positions=new Map(copy.items.map((n,i)=>[n.id,i]));const out=[];while(copy.items.length)out.push(copy.extractMax());return out;}
 valid(){return this.items.every((n,i)=>this.positions.get(n.id)===i&&(i===0||compare(this.items[Math.floor((i-1)/2)],n)>=0));}
}
