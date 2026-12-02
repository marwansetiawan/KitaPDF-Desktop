export default {
  id: 'compare', 
  title: 'Compare PDF', 
  desc: 'Compare text from 2 versions of a PDF document.', 
  category: 'security', 
  multiple: true, 
  accept: 'application/pdf', 
  icon: '⚖️', 
  badge: 'New',
  async run({ files }) {
    if (files.length < 2) throw new Error("Two PDF files are required for comparison.");
    
    const getText = async (buf) => {
      const p = await pdfjsLib.getDocument({ data: buf }).promise;
      let t = ''; 
      for (let i=1; i<=p.numPages; i++) {
        t += (await (await p.getPage(i)).getTextContent()).items.map(x=>x.str).join(' ');
      }
      return t;
    };
    
    const text1 = await getText(files[0].buffer);
    const text2 = await getText(files[1].buffer);
    
    const result = text1 === text2 
      ? "IDENTICAL: Both PDFs have exactly the same text content." 
      : "DIFFERENT: There are text differences between the two PDFs.";
      
    return { bytes: new TextEncoder().encode(result), name: 'Compare_Result.txt' };
  }
};
