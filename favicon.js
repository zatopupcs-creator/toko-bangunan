/* Ikon tab & layar utama mengikuti logo yang diunggah. Dipasang sebelum halaman tampil. */
window.setFavicon = href => {
  for (const rel of ['icon', 'apple-touch-icon']) {
    const old = document.querySelector('link[rel="' + rel + '"]');
    if (old && old.getAttribute('href') === href) continue;
    const link = document.createElement('link');   // elemen baru agar browser memuat ulang ikon
    link.rel = rel;
    link.href = href;
    if (old) old.remove();
    document.head.appendChild(link);
  }
};
try {
  const logo = JSON.parse(localStorage.getItem('figiha.brand') || 'null')?.logo;
  if (/^data:image\/(png|jpeg|webp);base64,/.test(logo || '')) setFavicon(logo);
} catch {}
