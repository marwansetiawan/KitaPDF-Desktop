export default {
  id: 'compare', title: 'Compare PDF', desc: 'Bandingkan teks dari 2 dokumen PDF versi lama & baru.', category: 'security', multiple: true, accept: 'application/pdf', icon: '⚖️', badge: 'Baru',
  async run({ files }) {
    if (files.length < 2) throw new Error("Butuh 2 file PDF untuk dibandingkan.");
    const getText = async (buf) => {
      const p = await pdfjsLib.getDocument({ data: buf }).promise;
      let t = ''; for (let i=1; i<=p.numPages; i++) t += (await (await p.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ');
      return t;
    };
    const result = await getText(files[0].buffer) === await getText(files[1].buffer) ? "SAMA: Kedua PDF identik secara teks." : "BEDA: Ada perbedaan teks antara kedua PDF.";
    return { bytes: new TextEncoder().encode(result), name: 'Hasil_Compare.txt' };
  }
};
