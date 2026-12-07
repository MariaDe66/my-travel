/* CONTROLLER: menerima aksi pengguna, memanggil Model, lalu menampilkan View */
const cmp=(f,cb)=>{if(!f)return;if(!/^image\/(jpeg|png)$/.test(f.type))return toast('Hanya JPG atau PNG');const im=new Image();im.onload=()=>{const k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);cb(c.toDataURL('image/jpeg',.6))};im.src=URL.createObjectURL(f)};
const newHoldToken=()=>`${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
const holdRequest=async(url,options)=>{const res=await fetch(url,options),body=await res.text();let data={};
try{data=body?JSON.parse(body):{}}catch{const e=new Error(res.status==404?'API penahanan kursi tidak ditemukan. Jalankan ulang server dengan npm start.':`Respons server tidak valid (HTTP ${res.status}).`);e.status=res.status;throw e}
if(!res.ok){const e=new Error(data.error||`Permintaan kursi gagal (HTTP ${res.status}).`);e.status=res.status;throw e}
return data};
const ticketPng=async order=>{
const response=await fetch(`/api/tickets/${encodeURIComponent(order.code)}/qr`);
if(!response.ok)throw new Error(`Barcode tiket tidak dapat dimuat (HTTP ${response.status}).`);
const svg=await response.text(),imageUrl=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
try{
const qr=new Image();
await new Promise((resolve,reject)=>{qr.onload=resolve;qr.onerror=()=>reject(new Error('Barcode tiket tidak dapat dibaca.'));qr.src=imageUrl});
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
canvas.width=1200;canvas.height=760;
ctx.fillStyle='#eef4ff';ctx.fillRect(0,0,canvas.width,canvas.height);
ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(35,35,1130,690,28);ctx.fill();
ctx.fillStyle='#0a2a66';ctx.beginPath();ctx.roundRect(35,35,1130,125,[28,28,0,0]);ctx.fill();
ctx.fillStyle='#fff';ctx.font='800 44px Arial';ctx.fillText('MY.TRAVEL',75,95);
ctx.font='600 25px Arial';ctx.fillText('KARCIS PERJALANAN',75,133);
ctx.fillStyle='#0a2a66';ctx.font='800 40px Arial';ctx.fillText(`${RT[order.route].a} → ${RT[order.route].b}`,75,235);
ctx.fillStyle='#34508a';ctx.font='600 25px Arial';
ctx.fillText(`${fd(order.date)} · ${order.time}`,75,292);
ctx.fillText(`Mobil ${order.car} · Kursi ${order.seats.join(', ')}`,75,340);
const passengers=(order.names||[]).filter(Boolean).join(', ');
ctx.fillText(`Penumpang: ${passengers.slice(0,48)}${passengers.length>48?'…':''}`,75,388);
ctx.fillText(`Telepon: ${order.hp||'-'}`,75,436);
ctx.fillStyle='#0a2a66';ctx.font='800 30px Arial';ctx.fillText(`Total ${rp(order.total)}`,75,505);
ctx.fillStyle=order.status=='Lunas'||order.status=='Bayar tunai'?'#14803f':'#a45a00';
ctx.font='700 23px Arial';ctx.fillText(order.status=='Lunas'||order.status=='Bayar tunai'?'TIKET AKTIF':`BELUM AKTIF · ${order.status}`,75,555);
ctx.fillStyle='#34508a';ctx.font='600 20px Arial';ctx.fillText(`Kode tiket: ${order.code}`,75,620);
ctx.fillStyle='#fff';ctx.fillRect(795,195,310,310);ctx.drawImage(qr,810,210,280,280);
ctx.fillStyle='#34508a';ctx.font='600 18px Arial';ctx.textAlign='center';ctx.fillText('Pindai QR untuk kode tiket',950,540);ctx.textAlign='left';
ctx.fillStyle='#5a6f93';ctx.font='500 17px Arial';
ctx.fillText(order.status=='Lunas'||order.status=='Bayar tunai'?'Tunjukkan QR ini saat keberangkatan.':'Menunggu verifikasi Admin. Tiket belum berlaku untuk keberangkatan.',75,675);
return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Gambar karcis tidak dapat dibuat.')),'image/png'));
}finally{URL.revokeObjectURL(imageUrl)}
};
const ticketPhone=order=>{const digits=String(order.hp||'').replace(/\D/g,'');if(!digits)return'';return digits.startsWith('0')?'62'+digits.slice(1):digits};
const downloadBlob=(blob,name)=>{const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
const C={
async auth(){const hp=$('#hp').value.trim(),raw=$('#pw').value,pw=await H(raw);
if(S.tab=='d'){const nama=$('#nm').value.trim();if(!nama||hp.length<5||raw.length<4)return toast('Isi nama, nomor HP atau email, dan kata sandi minimal 4 karakter');if(DB.users.some(u=>u.hp==hp))return toast('Nomor atau email sudah terdaftar');const u={id:Date.now(),nama,hp,pw,role:'p',level:'Biasa',prog:0};DB.users.push(u);if(!await save()){DB.users=DB.users.filter(x=>x.id!=u.id);return}S.u=u}
else{const u=DB.users.find(u=>u.hp==hp&&u.pw==pw);if(!u)return toast('Nomor atau kata sandi salah');S.u=u}
nav(S.u.role=='p'?'home':S.u.role=='a'?'adm':'own')},
demo(){$('#hp').value='08111111111';$('#pw').value='123';$('#pw').focus()},
route(code){S.b.route=code;const destination=$('#destination');if(destination)destination.value=RT[code].b},
cari(){const b=S.b;if(!S.u){toast('Masuk atau buat akun untuk melihat jadwal.');document.querySelector('#masuk')?.scrollIntoView({behavior:'smooth'});return}S.b={route:b.route||'BS',date:b.date||TD(),n:Math.min(6,Math.max(1,b.n||1)),anak:b.anak||0,seats:[]};nav('jdw')},
async pilihJ(t){const b=S.b;if(DB.cancelledSchedules.includes(b.route+b.date+t))return toast('Jadwal ini sudah dibatalkan. Silakan pilih jadwal lain.');b.time=t;b.seats=[];b.holdToken=b.holdToken||newHoldToken();b.holdExpiresAt=0;
try{const q=new URLSearchParams({route:b.route,date:b.date,time:b.time,token:b.holdToken}),data=await holdRequest('/api/seat-holds?'+q);S.heldSeats=data.seats;nav('kursi')}
catch(e){toast(e.message)}},
async seat(x){const b=S.b;let seats=b.seats.includes(x)?b.seats.filter(s=>s!=x):b.seats.length<b.n?[...b.seats,x]:null;
if(!seats)return toast('Jumlah kursi sudah sesuai penumpang');
try{const data=await holdRequest('/api/seat-holds',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({route:b.route,date:b.date,time:b.time,token:b.holdToken,seats})});b.seats=seats;b.holdExpiresAt=data.expiresAt;S.heldSeats=data.seats;R()}
catch(e){toast(e.message);if(e.status!==409)return;try{const q=new URLSearchParams({route:b.route,date:b.date,time:b.time,token:b.holdToken}),data=await holdRequest('/api/seat-holds?'+q);S.heldSeats=data.seats;R()}catch(refreshError){console.error(refreshError)}}},
lanjutK(){const b=S.b;b.seats.sort((a,c)=>a-c);b.names=b.seats.map((_,i)=>b.names?.[i]||(i?'':S.u.nama));b.hp=b.hp||(/^\d+$/.test(S.u.hp)?S.u.hp:'');b.berat=b.berat||'';b.kardus=b.kardus||'';b.luar=!!b.luar;nav('data')},
gps(point='A'){if(!['A','B'].includes(point))return toast('Titik lokasi tidak dikenal.');
if(!navigator.geolocation)return toast('Lokasi tidak didukung perangkat ini.');
navigator.geolocation.getCurrentPosition(p=>{const lat=p.coords.latitude,lng=p.coords.longitude,key=point=='A'?'alamatA':'alamatB';
S.b[`lat${point}`]=lat;S.b[`lng${point}`]=lng;S.b[key]=`Lokasi GPS ${lat.toFixed(6)}, ${lng.toFixed(6)}`;R();
toast(point=='A'?'Lokasi jemput diperbarui. Buka Google Maps untuk melihat titiknya.':'Lokasi tujuan diperbarui. Buka Google Maps untuk melihat titiknya.')},
()=>toast('Izin lokasi ditolak. Isi alamat secara manual.'),{enableHighAccuracy:true,timeout:10000,maximumAge:0})},
async mapDestination(){const panel=$('#destination-map-picker');if(!panel)return toast('Panel pemilih lokasi tidak ditemukan.');
panel.hidden=false;$('#destination-map-status').textContent='Klik titik tujuan pada peta. Alamatnya akan terisi otomatis.';$('#destination-map-status').classList.remove('map-error');
try{await GoogleMapPicker.open('destination-map',{lat:S.b.latB,lng:S.b.lngB,address:S.b.alamatB,route:S.b.route},point=>{
S.b.latB=point.lat;S.b.lngB=point.lng;S.b.alamatB=point.address;
$('#alamatB').value=point.address;updateMapLink();
$('#destination-map-status').textContent=`Lokasi dipilih: ${point.address}`;
})}catch(error){console.error(error);panel.hidden=false;$('#destination-map-status').textContent=error.message||'Peta tujuan gagal dibuka.';$('#destination-map-status').classList.add('map-error');toast(error.message||'Peta tujuan gagal dibuka.')}},
rincian(){const b=S.b;b.berat=Math.max(0,+b.berat||0);b.kardus=Math.max(0,Math.floor(+b.kardus||0));
if(!b.holdExpiresAt||Date.now()>=b.holdExpiresAt){b.seats=[];b.holdExpiresAt=0;nav('kursi');return toast('Waktu penahanan kursi habis. Pilih kursi kembali.')}
if(b.names.some(n=>!n.trim()))return toast('Isi nama semua penumpang');if(!/^(\+62|62|0)8\d{7,12}$/.test((b.hp||'').replace(/[\s-]/g,'')))return toast('Nomor telepon tidak valid, contoh 08123456789');if(!(b.alamatA||'').trim()||!(b.alamatB||'').trim())return toast('Alamat jemput dan alamat tujuan wajib diisi');nav('bayar')},
file(el){cmp(el.files[0],d=>{S.b.bukti=d;R()})},
file2(el,id){cmp(el.files[0],d=>{const o=DB.orders.find(x=>x.id==id);o.bukti=d;o.status='Menunggu verifikasi';save();R();toast('Bukti dikirim ulang')})},
async downloadTicket(id){const order=DB.orders.find(x=>x.id==id);if(!order)return toast('Data tiket tidak ditemukan.');
try{downloadBlob(await ticketPng(order),`karcis-${order.code}.png`);toast('Karcis berhasil diunduh.')}
catch(error){console.error(error);toast(error.message||'Karcis gagal diunduh.')}},
async shareTicket(id){const order=DB.orders.find(x=>x.id==id),phone=order&&ticketPhone(order);if(!order)return toast('Data tiket tidak ditemukan.');
if(!phone)return toast('Nomor telepon tiket belum tersedia.');
const message=`Karcis My.Travel ${order.code}\n${RT[order.route].a} ke ${RT[order.route].b}\n${fd(order.date)} pukul ${order.time}\nMobil ${order.car} · Kursi ${order.seats.join(', ')}\nStatus: ${order.status}\nTotal: ${rp(order.total)}${order.status=='Lunas'||order.status=='Bayar tunai'?'':'\nTiket berlaku setelah pembayaran diverifikasi Admin.'}`;
window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`,'_blank','noopener,noreferrer');
try{downloadBlob(await ticketPng(order),`karcis-${order.code}.png`);toast('WhatsApp dibuka dan karcis diunduh. Lampirkan file PNG di chat, lalu tekan Kirim.')}
catch(error){console.error(error);toast('WhatsApp dibuka, tetapi karcis gagal diunduh: '+(error.message||'kesalahan tidak diketahui.'))}},
async kirim(){const{bukti,pm,holdToken,holdExpiresAt,...b}=S.b,L=S.u.level=='Langganan',tn=L&&pm=='tunai';if(!tn&&!bukti)return toast('Unggah foto bukti transfer dulu');
if(!holdToken||!holdExpiresAt||Date.now()>=holdExpiresAt){S.b.seats=[];S.b.holdExpiresAt=0;nav('kursi');return toast('Waktu penahanan kursi habis. Pilih kursi kembali.')}
if(b.seats.some(s=>taken(b.route+b.date+b.time).has(s))){toast('Kursi sudah terisi, pilih ulang');return nav('kursi')}
const o=mkOrder(b,S.u.id,tn?'Tunai':'Transfer',tn?'Bayar tunai':'Menunggu verifikasi');o.bukti=tn?null:bukti;
if(!await save(holdToken)){DB.orders=DB.orders.filter(x=>x.id!=o.id);return}
S.b={};S.heldSeats=[];nav('tiket');toast('Pesanan '+o.code+' dibuat')},
ajukan(){const o=DB.orders.find(x=>x.id==S.oid),m=document.querySelector('input[name=aj]:checked')?.value,h=hrs(o),pct=h>6?100:h>=1?50:0;
if(m=='p'){const t=$('#nt').value,k=o.route+o.date+t,tk=taken(k);let ss=o.seats.every(s=>!tk.has(s))?o.seats:[1,2,3,4,5,6,7,8,9,10,11,12,13,14].filter(s=>!tk.has(s)).slice(0,o.seats.length);if(ss.length<o.seats.length)return toast('Kursi jadwal baru tidak cukup');Object.assign(o,{time:t,seats:ss,car:RT[o.route].t.indexOf(t)+1,key:k});toast('Jadwal dipindah ke '+t)}
else{o.refund=o.status=='Lunas'?Math.round(o.total*pct/100):0;o.refundStatus=o.refund?'Menunggu transfer':'Tidak ada pembayaran yang perlu dikembalikan';o.status='Dibatalkan';o.alasan=$('#al').value;const u=S.u;if(u.level=='Biasa')u.prog=0;toast('Pesanan dibatalkan. Uang kembali '+rp(o.refund))}
save();nav('tiket')},
ap(id,a){const o=DB.orders.find(x=>x.id==id);if(a=='setuju')o.status='Lunas';if(a=='tolak')o.status='Ditolak';if(a=='selesai')finish(o);if(a=='refund')o.refundStatus='Sudah ditransfer';save();R();toast(a=='refund'?'Refund ditandai sudah ditransfer':'Status: '+o.status)},
cancelSchedule(key){const affected=DB.orders.filter(o=>o.key==key&&!['Dibatalkan','Selesai'].includes(o.status));if(!affected.length)return toast('Tidak ada tiket aktif pada jadwal ini');
if(dt(affected[0].date,affected[0].time)<=Date.now())return toast('Jadwal yang sudah berangkat tidak dapat dibatalkan.');
const refundTotal=affected.filter(o=>o.status=='Lunas').reduce((n,o)=>n+o.total,0);
if(!confirm(`Batalkan jadwal untuk ${affected.length} pesanan? Refund penuh ${rp(refundTotal)} akan dicatat untuk ditransfer Admin secara manual.`))return;
affected.forEach(o=>{o.refund=o.status=='Lunas'?o.total:0;o.refundStatus=o.refund?'Menunggu transfer':'Tidak ada pembayaran yang perlu dikembalikan';o.status='Dibatalkan';o.alasan='Jadwal dibatalkan oleh operator'});
if(!DB.cancelledSchedules.includes(key))DB.cancelledSchedules.push(key);
save();R();toast('Jadwal dibatalkan. Refund lunas menunggu transfer Admin.')},
gabung(k){const os=DB.orders.filter(o=>o.key==k&&!['Dibatalkan','Selesai'].includes(o.status)),o0=os[0],ts=RT[o0.route].t,nx=ts[ts.indexOf(o0.time)+1],nk=o0.route+o0.date+nx;
os.forEach(o=>{const tk=taken(nk),ss=o.seats.every(s=>!tk.has(s))?o.seats:[1,2,3,4,5,6,7,8,9,10,11,12,13,14].filter(s=>!tk.has(s)).slice(0,o.seats.length);o.note='Jadwal digabung dari '+o.time+' ke '+nx+'. Pemberitahuan dikirim paling lambat 2 jam sebelum jadwal semula.';Object.assign(o,{time:nx,seats:ss,car:ts.indexOf(nx)+1,key:nk})});save();R();toast('Digabung ke '+nx+'. Penumpang diberi tahu.')},
tarif(){Object.keys(DB.tarif).forEach(k=>DB.tarif[k]=Math.max(0,+$('#t_'+k).value||0));save();toast('Tarif disimpan. Berlaku untuk pesanan baru.')},
bbm(d){const n=+$('#bn').value;if(!(n>0))return toast('Isi nominal BBM');DB.bbm.push({date:d,mobil:+$('#bm').value,nominal:n});save();R()}};
