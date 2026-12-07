const GoogleMapPicker=(()=>{
let loadPromise;
let authFailed=false;
const authError='Google Maps menolak API key. Pastikan key valid, Maps JavaScript API dan Geocoding API aktif, billing Google Cloud aktif, dan HTTP referrer '+location.origin+'/* diizinkan.';
window.gm_authFailure=()=>{authFailed=true;window.dispatchEvent(new CustomEvent('mytravel:google-maps-auth-failure',{detail:{message:authError}}))};
async function load(){
if(authFailed)throw new Error(authError);
if(window.google?.maps?.Map)return;
if(!loadPromise){
loadPromise=(async()=>{
const response=await fetch('/api/config');
if(!response.ok)throw new Error(`Konfigurasi peta gagal dimuat (HTTP ${response.status}).`);
const config=await response.json();
if(!config.googleMapsApiKey)throw new Error('Google Maps API key belum diatur pada server.');
await new Promise((resolve,reject)=>{
const script=document.createElement('script');
const params=new URLSearchParams({key:config.googleMapsApiKey,v:'weekly'});
script.src=`https://maps.googleapis.com/maps/api/js?${params}`;
script.async=true;
script.onload=resolve;
script.onerror=()=>reject(new Error('Google Maps gagal dimuat. Periksa koneksi dan pembatasan API key.'));
document.head.append(script);
});
if(!window.google?.maps?.Map||!window.google?.maps?.Geocoder)throw new Error('Google Maps atau Geocoding API belum aktif untuk API key ini.');
})().catch(error=>{loadPromise=null;throw error});
}
await loadPromise;
}
async function open(containerId,options,onSelect){
await load();
const container=document.getElementById(containerId);
if(!container)throw new Error('Panel pemilih lokasi tidak ditemukan.');
if(authFailed)throw new Error(authError);
const showAuthError=event=>{
const message=document.createElement('p');
message.className='map-auth-error';
message.setAttribute('role','alert');
message.textContent=event.detail.message;
container.replaceChildren(message);
container.removeAttribute('aria-busy');
const status=document.getElementById('destination-map-status');
if(status){status.textContent=event.detail.message;status.classList.add('map-error')}
};
window.addEventListener('mytravel:google-maps-auth-failure',showAuthError,{once:true});
const geocoder=new google.maps.Geocoder();
const fallback=options.route==='SB'?{lat:-7.2575,lng:112.7521}:{lat:-7.150975,lng:111.881};
const hasCoordinates=Number.isFinite(options.lat)&&Number.isFinite(options.lng);
let center=hasCoordinates?{lat:options.lat,lng:options.lng}:fallback;
const map=new google.maps.Map(container,{center,zoom:hasCoordinates?16:12,mapTypeControl:false,streetViewControl:false,fullscreenControl:true});
const marker=new google.maps.Marker({map,position:center,draggable:true});
const geocode=request=>new Promise((resolve,reject)=>{
geocoder.geocode(request,(results,status)=>{
if(status==='OK'&&results?.length)return resolve(results);
reject(new Error(`Alamat tidak dapat dicari (${status}).`));
});
});
const initialAddress=String(options.address||'').trim();
if(!hasCoordinates&&initialAddress&&!initialAddress.startsWith('Lokasi GPS ')){
try{
const results=await geocode({address:initialAddress});
center=results[0].geometry.location;
map.setCenter(center);
marker.setPosition(center);
map.setZoom(16);
}catch(error){console.warn(error.message)}
}
const pick=async position=>{
const point=typeof position.toJSON==='function'?position.toJSON():position;
marker.setPosition(point);
container.setAttribute('aria-busy','true');
try{
const results=await geocode({location:point});
onSelect({lat:point.lat,lng:point.lng,address:results[0].formatted_address});
}catch(error){
console.warn(error.message);
onSelect({lat:point.lat,lng:point.lng,address:`${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`});
}finally{container.removeAttribute('aria-busy')}
};
map.addListener('click',event=>pick(event.latLng));
marker.addListener('dragend',event=>pick(event.latLng));
}
return{open};
})();
