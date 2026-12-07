/* Titik awal aplikasi: muat data lalu tampilkan halaman pertama */
init().then(R).catch(e=>{console.error(e);const app=$('#app');app.textContent='Database tidak tersedia. Jalankan npm start, lalu buka http://127.0.0.1:8000. Detail: '+e.message});
