/* Konfigurasi dan fungsi bantu: rute, format rupiah/tanggal, hash kata sandi, notifikasi */
const $=s=>document.querySelector(s),rp=n=>'Rp'+Number(n).toLocaleString('id-ID');
const RT={BS:{a:'Bojonegoro',b:'Surabaya',t:['04.00','07.00','10.00','13.00','16.00']},SB:{a:'Surabaya',b:'Bojonegoro',t:['07.00','10.00','13.00','16.00','19.00']}};
const H=async s=>{try{const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}catch(e){return s}};
const TD=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);
const dt=(d,t)=>new Date(d+'T'+t.replace('.',':')+':00'),hrs=o=>(dt(o.date,o.time)-Date.now())/36e5;
const fd=d=>new Date(d+'T00:00').toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'short',year:'numeric'});
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const toast=t=>{const e=$('#ts');e.textContent=t;e.style.display='block';clearTimeout(toast.h);toast.h=setTimeout(()=>e.style.display='none',3500)};
