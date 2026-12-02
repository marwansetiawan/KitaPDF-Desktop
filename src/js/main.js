// ... (Bagian import dan deklarasi variabel tetap sama)

// Di dalam fungsi renderCategories(), renderTools(), dll, teks tidak perlu diubah
// karena sudah di-handle oleh tools.js

// Ubah teks pada form options (renderOptions)
function renderOptions(toolId) {
  const box = document.getElementById('ws-options');
  box.innerHTML = '';

  if (toolId === 'merge') {
    box.innerHTML = `<p class="text-xs text-gray-500">Use the up/down arrows to arrange the merging order of PDF files.</p>`;
  } else if (['split', 'remove', 'extract'].includes(toolId)) {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Pages (e.g., 1-3, 5)</label>
      <input type="text" id="opt-pages" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="1" />`;
  } else if (toolId === 'organize-pages') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">New Order (e.g., 3,1,2)</label>
      <input type="text" id="opt-order" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="3,1,2" />`;
  } else if (toolId === 'rotate') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Rotation Angle</label>
      <select id="opt-angle" class="w-full p-2.5 rounded-lg border dark:bg-slate-700">
        <option value="90">90°</option><option value="180">180°</option><option value="270">270°</option>
      </select>`;
  } else if (toolId === 'watermark') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Watermark Text</label>
      <input type="text" id="opt-text" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="CONFIDENTIAL" />`;
  } else if (toolId === 'crop') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Margin (mm)</label>
      <input type="number" id="opt-margin" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="10" />`;
  } else if (toolId === 'metadata') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">PDF Title</label>
      <input type="text" id="opt-title" class="w-full p-2.5 rounded-lg border dark:bg-slate-700 mb-2" value="My Document" />
      <label class="block text-sm font-bold mb-2">Author</label>
      <input type="text" id="opt-author" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="Anonymous" />`;
  } else if (toolId === 'protect') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Password</label>
      <input type="password" id="opt-password" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="123456" />`;
  } else if (toolId === 'esign') {
    box.innerHTML = `<label class="block text-sm font-bold mb-2">Signature Text</label>
      <input type="text" id="opt-signature" class="w-full p-2.5 rounded-lg border dark:bg-slate-700" value="Your Signature" />`;
  } else {
    box.innerHTML = `<p class="text-xs text-gray-500">This tool does not require additional settings.</p>`;
  }
}

// Di dalam runTool()
async function runTool() {
  if (!activeTool) return;
  if (!activeTool.directEditor && uploadedFiles.length === 0) return;
  
  // ... (kode tombol proses)
  label.textContent = 'Processing...';
  
  if (activeTool.directEditor) {
    options.text = document.getElementById('direct-textarea').value;
    if (!options.text) { 
      alert("Text cannot be empty!"); // English
      btn.disabled = false; 
      spinner.classList.add('hidden'); 
      return; 
    }
  }

  try {
    const result = await activeTool.run({
      files: uploadedFiles,
      options: options,
      onProgress: (pct) => updateProgress(pct)
    });
    
    // ... (logika hasil)
    let metaText = `File ready to download (${sizeKB} KB)`; // English
    if (activeTool.id === 'merge') metaText = `${uploadedFiles.length} PDF files merged into ${sizeKB} KB`;
    
    // ... (render hasil)

  } catch (err) {
    alert('Failed to process: ' + err.message); // English
    trackEvent('tool_error', activeTool.id);
  } finally {
    // ... (reset tombol)
    label.textContent = activeTool.title;
  }
}
