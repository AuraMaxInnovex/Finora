/* Demo data, generated relative to today and flagged demo:true so it can be cleared. Ported unchanged from the artifact. */
import { addD, addM, dim, pad, pd, today, uid, ym, ymd } from './dates';
import type { Goal, Note, Rec, Tx } from './types';
export function makeDemo(t: string = today()): { tx: Tx[]; rec: Rec[]; goals: Goal[]; notes: Note[] } {const k=ym(t),rnd=(()=>{let s=7;return()=>(s=(s*16807)%2147483647)/2147483647})();
  const T: Tx[]=[],R: Rec[]=[],G: Goal[]=[],N: Note[]=[];const tx=(o: Partial<Tx>)=>T.push(({id:uid(),demo:true,time:'',notes:'',method:'UPI',createdAt:Date.now()+T.length,...o} as Tx));
  for(let m=-5;m<=0;m++){const mk=addM(k,m);const D=(n: number)=>`${mk}-${pad(Math.min(n,dim(mk)))}`;
    const past=(d: string)=>d<=t;
    if(past(D(1)))tx({type:'income',title:'Salary',amount:35000,category:'Salary',date:D(1),recvDate:D(1),status:'received',method:'Bank transfer'});
    if(m<0&&m%2===0)tx({type:'income',title:'Freelance project',amount:6500+Math.round(rnd()*30)*100,category:'Freelancing',date:D(18),recvDate:D(18),status:'received',method:'Bank transfer'});
    if(past(D(5)))tx({type:'expense',title:'Rent',amount:5000,category:'Rent',date:D(5),status:'paid',method:'Bank transfer'});
    if(m<0){tx({type:'expense',title:'Bike loan EMI',amount:6000,category:'EMI and loans',date:D(10),status:'paid',method:'Bank transfer'});
      tx({type:'expense',title:'Electricity bill',amount:900+Math.round(rnd()*6)*100,category:'Electricity',date:D(12),status:'paid'});
      tx({type:'expense',title:'Broadband',amount:699,category:'Internet',date:D(15),status:'paid'});
      tx({type:'expense',title:'Mobile recharge',amount:299,category:'Mobile recharge',date:D(20),status:'paid'});
      tx({type:'expense',title:'Shopping',amount:1200,category:'Shopping',date:D(14),status:'paid',method:'Credit card'});
      tx({type:'expense',title:'Movie night',amount:499,category:'Entertainment',date:D(22),status:'paid',method:'Debit card'});
      for(const[d,a,c,ti]of([[3,1450,'Food','Groceries'],[11,1320,'Food','Groceries'],[19,1600,'Food','Groceries'],[26,980,'Food','Eating out'],[8,1150,'Travelling','Metro card top-up'],[24,860,'Travelling','Cab rides']] as [number,number,string,string][]))
        tx({type:'expense',title:ti,amount:a+Math.round(rnd()*8)*50,category:c,date:D(d),status:'paid'});
      if(m===-2)tx({type:'expense',title:'Pharmacy',amount:640,category:'Health',date:D(7),status:'paid',method:'Cash'});}
    else{for(let d=pd(k+'-01');ymd(d)<t;d.setDate(d.getDate()+1)){const s=ymd(d);
        tx({type:'expense',title:'Lunch',amount:[90,120,150,200,260][Math.floor(rnd()*5)],category:'Food',date:s,status:'paid',time:'13:10'});
        tx({type:'expense',title:'Metro & auto',amount:[60,120,180,240,410][Math.floor(rnd()*5)],category:'Travelling',date:s,status:'paid',time:'09:00'});
        if(rnd()>.6)tx({type:'expense',title:'Snacks & chai',amount:[40,60,80][Math.floor(rnd()*3)],category:'Food',date:s,status:'paid',method:'Cash',time:'17:30'})}}}
  // today: the spec's example (37,000 → 36,000)
  tx({type:'expense',title:'Travelling',amount:400,category:'Travelling',date:t,status:'paid',time:'09:15'});
  tx({type:'expense',title:'Food',amount:100,category:'Food',date:t,status:'paid',time:'13:30',method:'Cash'});
  tx({type:'expense',title:'Shopping',amount:500,category:'Shopping',date:t,status:'paid',time:'18:00',method:'Debit card'});
  const t1=addD(t,1);
  tx({type:'expense',title:'Travelling',amount:400,category:'Travelling',date:t1,status:'planned',time:'09:00'});
  tx({type:'expense',title:'Food',amount:100,category:'Food',date:t1,status:'planned',time:'13:00'});
  tx({type:'expense',title:'Shopping',amount:500,category:'Shopping',date:t1,status:'planned',time:'17:00'});
  tx({type:'expense',title:'Mobile recharge',amount:299,category:'Mobile recharge',date:t1,status:'pending',remind:t1+'T10:00'});
  const t4=addD(t,4);
  tx({type:'expense',title:'Travelling',amount:300,category:'Travelling',date:t4,status:'planned',time:'08:45'});
  tx({type:'expense',title:'Office lunch',amount:150,category:'Food',date:t4,status:'planned',time:'13:00'});
  tx({type:'activity',title:'Dentist check-up',amount:800,category:'Health',date:addD(t,3),status:'planned',time:'11:00',remind:addD(t,3)+'T09:00'});
  tx({type:'expense',title:'Electricity bill',amount:1150,category:'Electricity',date:addD(t,6),status:'pending'});
  tx({type:'income',title:'Freelance invoice',amount:8500,category:'Freelancing',date:addD(t,9),status:'expected',method:'Bank transfer'});
  const nx=(day: number)=>{const d=`${k}-${pad(Math.min(day,dim(k)))}`;return d>t?d:`${addM(k,1)}-${pad(Math.min(day,dim(addM(k,1))))}`};
  const rr=(o: Partial<Rec>)=>R.push({id:uid(),demo:true,active:true,freq:'monthly',method:'Bank transfer',skips:[],created:Date.now(),...o} as Rec);
  
  rr({type:'expense',title:'Bike loan EMI',amount:6000,category:'EMI and loans',start:nx(10)});
  rr({type:'expense',title:'Broadband',amount:699,category:'Internet',start:nx(15),method:'UPI'});
  rr({type:'expense',title:'Streaming subscription',amount:199,category:'Entertainment',start:nx(18),method:'Credit card'});
  rr({type:'income',title:'Salary',amount:35000,category:'Salary',start:nx(1)});
  const g=(n: string,i: string,c: string,tgt: number,sv: number,mo: number)=>G.push({id:uid(),demo:true,name:n,icon:i,color:c,target:tgt,saved:sv,date:`${addM(k,mo)}-28`,created:Date.now()+G.length,hist:[{d:t,a:sv}]});
  g('Emergency fund','shield','#22c55e',50000,28000,7);g('New phone','phone','#a855f7',30000,12500,5);g('Goa trip','plane','#06b6d4',40000,9000,9);g('Clear credit card','bank','#ef4444',15000,15000,1);
  const nt=(d: string,text: string,tag: string,time='')=>N.push({id:uid(),demo:true,date:d,text,tag,time,created:Date.now()+N.length});
  nt(t,'Budget review: keep food under ₹4,000 this month','money');nt(t1,'Metro to Andheri for the client meeting, carry the laptop charger','travel','08:30');nt(t1,'Buy a birthday gift for Riya (₹500 max)','buy');nt(t4,'Team lunch: office covers half','plan');
  return{tx:T,rec:R,goals:G,notes:N}}
