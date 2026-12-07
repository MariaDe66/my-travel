/* MODEL: data database, state aplikasi, dan aturan bisnis (tarif, kursi, pesanan, level member) */
let DB,S={u:null,p:'login',tab:'m',b:{}},dbRevision=0,saveQueue=Promise.resolve(),saveFailed=false;
const save=(holdToken)=>{
const state=JSON.parse(JSON.stringify(DB));
saveQueue=saveQueue.then(async()=>{
if(saveFailed)return false;
try{
const res=await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision:dbRevision,state,holdToken})});
const data=await res.json();
if(!res.ok)throw new Error(data.error||'Tidak dapat menyimpan data.');
dbRevision=data.revision;
return true;
}catch(e){saveFailed=true;console.error(e);toast('Gagal menyimpan database: '+e.message+'. Muat ulang halaman sebelum melanjutkan.');return false}
});
return saveQueue};
const taken=k=>new Set(DB.orders.filter(o=>o.key==k&&o.status!='Dibatalkan').flatMap(o=>o.seats));
function calc(b){const t=DB.tarif,n=b.seats.length,r=[];
r.push(['Tiket '+n+' kursi'+(b.seats.includes(1)?' (termasuk kursi depan)':''),b.seats.reduce((s,k)=>s+(k==1?t.depan:t.reg),0)]);
if(b.anak)r.push(['Anak di bawah 3 th ('+b.anak+')',0]);if(b.luar)r.push(['Jemput luar kota',t.jemput]);
const ex=Math.max(0,Math.ceil(b.berat-1.4*n-1e-9));if(ex)r.push(['Bagasi tambahan '+ex+' kg',ex*t.bagasi]);
if(b.kardus)r.push(['Titip paket '+b.kardus+' kardus',b.kardus*t.paket]);
return{r,total:r.reduce((s,x)=>s+x[1],0)}}
function mkOrder(b,uid,metode,status){const c=calc(b),o={...b,id:Date.now()+Math.random(),uid,metode,status,total:c.total,rows:c.r,code:'MT-'+b.date.slice(8)+b.date.slice(5,7)+b.date.slice(2,4)+'-'+String(++DB.seq).padStart(3,'0'),car:RT[b.route].t.indexOf(b.time)+1,key:b.route+b.date+b.time};DB.orders.push(o);return o}
function finish(o){o.status='Selesai';const u=DB.users.find(x=>x.id==o.uid);if(u&&u.level=='Biasa'){u.prog++;if(u.prog>=5){u.prog=5;u.level='Langganan';u.baru=true}}}
async function init(){const res=await fetch('/api/state');if(!res.ok)throw new Error('Server database tidak dapat dihubungi. Jalankan npm start.');DB=await res.json();dbRevision=DB.revision;delete DB.revision;DB.cancelledSchedules=DB.cancelledSchedules||[];
if(!DB.users.length){const mk=async(id,nama,hp,pw,role)=>({id,nama,hp,pw:await H(pw),role,level:'Biasa',prog:0});
DB={...DB,tarif:DB.tarif||{reg:120000,depan:140000,jemput:20000,bagasi:5000,paket:25000},users:[{...await mk(1,'Rina Wulandari','08111111111','123','p'),prog:3},await mk(2,'Admin','admin','admin','a'),await mk(3,'Pak Ifnu','owner','owner','o')],orders:[],bbm:[],seq:0};
const d=TD(),x={anak:0,luar:false,berat:0,kardus:0,hp:'081200000000',alamatA:'Bojonegoro',alamatB:'Surabaya',date:d};
mkOrder({...x,route:'BS',time:'04.00',seats:[2,5],names:['Budi S.','Dewi L.']},0,'Transfer','Lunas');
mkOrder({...x,route:'BS',time:'07.00',seats:[1,2,3,4],names:['Sari A.','Joko P.','Tono','Ani'],luar:true},0,'Transfer','Lunas');
DB.bbm.push({date:d,mobil:1,nominal:520000},{date:d,mobil:2,nominal:500000});await save();if(saveFailed)throw new Error('Data awal gagal disimpan ke database.')}}
