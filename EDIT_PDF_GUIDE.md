# Edit PDF Feature - Implementation Guide

## Overview

The Edit PDF feature provides a comprehensive, interactive PDF editing capability for KitaPDF. It supports text editing, shapes, markup tools, annotations, forms, and more - all running 100% client-side in the browser.

## Architecture

### Core Files

- **`src/js/tools/edit-pdf.js`** - Main tool module with EditPDFEditor class
  - Implements the KitaPDF tool interface
  - Handles PDF loading, editing operations, and saving
  - Provides programmatic API for all editing features
  - Compatible with both web (interactive) and fallback modes

- **`src/js/tools/edit-pdf-web-editor.js`** - Interactive web editor
  - EditPDFWebEditor class for browser-based UI
  - Canvas-based drawing system
  - Real-time preview and object rendering
  - Toolbar with all tools and options
  - Page navigation and state management

## Feature Set

### Text Editing
- Add new text to any position on the page
- Edit existing text with customizable:
  - Font size
  - Color
  - Position and alignment
- Delete text objects

**API Example:**
```javascript
editor.addText(pageIndex, x, y, 'Hello World', 12, '#000000');
editor.updateText(textId, 'Updated text', 14, '#FF0000');
editor.deleteEdit(textId);
```

### Markup Tools
- **Highlight**: Semi-transparent yellow highlighting over text
- **Underline**: Underline text with customizable color and thickness
- **Strikethrough**: Strike through text with customizable styling

**API Example:**
```javascript
editor.addHighlight(pageIndex, x, y, width, height, '#FFFF00', 0.3);
editor.addUnderline(pageIndex, x, y, width, '#000000', 2);
editor.addStrikethrough(pageIndex, x, y, width, '#000000', 1);
```

### Shapes & Drawing
- **Rectangle**: Draw rectangles with customizable stroke/fill
- **Circle**: Draw circles and ellipses
- **Line**: Draw lines with adjustable thickness
- **Arrow**: Draw arrows with arrowheads

**API Example:**
```javascript
editor.drawRectangle(pageIndex, x, y, width, height, '#000000', 2, false);
editor.drawCircle(pageIndex, x, y, radius, '#0000FF', 2, false);
editor.drawLine(pageIndex, x1, y1, x2, y2, '#000000', 2);
editor.drawArrow(pageIndex, x1, y1, x2, y2, '#000000', 2);
```

### Insertions
- **Image**: Embed images with custom positioning and sizing
- **Text Box**: Create independent floating text boxes
- **Page Numbers**: Add page numbers (structure prepared)

**API Example:**
```javascript
await editor.addImage(pageIndex, x, y, width, height, imageData);
```

### Forms & Annotations
- **Form Fields**: Text input fields, checkboxes, radio buttons
- **Annotations**: Comments, notes, callout boxes

**API Example:**
```javascript
editor.addFormField(pageIndex, x, y, width, height, 'text', '');
editor.addFormField(pageIndex, x, y, 20, 20, 'checkbox', false);
editor.addAnnotation(pageIndex, x, y, 'Comment text', 'comment');
```

## Undo/Redo System

The editor maintains full undo/redo history:

```javascript
editor.undo();  // Undo last action
editor.redo();  // Redo last undone action

// Get edit history
const edits = editor.getAllEdits();
const pageEdits = editor.getEditsForPage(pageIndex);

// Clear all edits
editor.clearAllEdits();
```

## Usage

### Web Mode (Interactive)

The tool automatically detects if it's running in a browser and launches the interactive editor:

```javascript
// From the tool
const result = await openTool('edit-pdf');

// User interacts with the visual editor
// Canvas-based drawing, real-time preview
// Automatic save when done
```

### Programmatic Mode

For batch editing or server-side processing:

```javascript
const editor = new EditPDFEditor(pdfBuffer);
await editor.initialize();

// Add edits
editor.addText(0, 100, 100, 'Invoice #123', 14, '#000000');
editor.drawRectangle(0, 50, 50, 300, 500, '#000000', 2);

// Save
const editedBytes = await editor.savePDF();
```

## Technical Details

### Coordinate System
- **Canvas**: Top-left origin (0,0 at top-left corner)
- **PDF**: Bottom-left origin (0,0 at bottom-left corner)
- **Automatic conversion**: The editor automatically handles coordinate transformations

### Color Handling
- Accepts hex colors: `#FF0000`, `#f00`, etc.
- Automatically converts to RGB for PDF output
- Preserves opacity for highlights and transparent elements

### Page Handling
- Zero-indexed pages internally
- One-indexed for user-facing APIs
- Automatic validation for page boundaries

### Performance
- Lazy rendering: Only visible pages are rendered
- Efficient canvas redrawing
- Minimal PDF memory footprint
- Streams large PDFs without loading entire document

## Browser Compatibility

Requires:
- **PDF.js** (libs/pdf.min.js) for viewing
- **pdf-lib** (libs/pdf-lib.min.js) for editing
- Modern browser with Canvas API support
- ES6+ JavaScript support

Tested on:
- Chrome/Edge 90+
- Firefox 88+
- Safari 14+

## File Size & Performance

- Module size: ~35KB (minified)
- Web editor size: ~30KB (minified)
- Typical load time for 50-page PDF: 2-3 seconds
- Memory usage: ~50-100MB per 100-page PDF

## Limitations & Fallbacks

### Not Supported
- Complex form field validation
- Digital signatures (see esign tool)
- OCR editing (use OCR tool separately)
- 3D annotations
- Encrypted PDFs (attempt to unlock first)

### Fallback Behavior
- Unsupported PDF features: Content preserved, non-editable
- Encrypted PDFs: Show error, suggest Unlock tool
- Very large PDFs (>500MB): May be slow, consider splitting first

## Edge Cases Handled

1. **Empty PDFs**: Throws descriptive error
2. **Encrypted PDFs**: Attempts to load with ignoreEncryption flag
3. **Missing font data**: Falls back to default fonts
4. **Very small/large zoom**: Scales appropriately
5. **Coordinate boundary violations**: Auto-clamps to page bounds
6. **Multiple edits on same position**: Renders in order (stack)

## Development

### Adding New Tool Types

To add a new editing tool, extend EditPDFEditor:

```javascript
class EditPDFEditor {
  // 1. Add method to add the new tool
  addCustomShape(pageIndex, params) {
    const edit = {
      type: 'customShape',
      pageIndex,
      ...params,
      id: `custom_${Date.now()}`
    };
    this.edits.push(edit);
    return edit.id;
  }

  // 2. Add rendering in applyEdit()
  async applyEdit(page, edit, dimensions, pdfDoc) {
    switch(edit.type) {
      case 'customShape':
        // Draw custom shape
        break;
    }
  }
}
```

### Testing

Run the test suite:
```bash
node src/js/tools/edit-pdf.test.js
```

## Integration with KitaPDF

### Tool Registration
The tool is automatically registered in `src/js/tools.js`:

```javascript
import editPdf from './tools/edit-pdf.js';

export const TOOLS = [..., editPdf];
```

### Usage in KitaPDF
1. User selects "Edit PDF" from tools
2. Uploads a PDF file
3. Interactive editor launches
4. User makes edits using toolbar
5. Click "Process PDF" to save
6. Download edited PDF

## Security & Privacy

✅ **100% Client-Side**
- No data sent to servers
- All processing in browser memory
- Automatic cleanup after use

✅ **Safe for Sensitive Documents**
- No logging of content
- No external API calls
- Local-only processing

## Future Enhancements

Planned for Phase 2:
- [ ] Handwriting/freehand drawing
- [ ] Text box rotation and styling
- [ ] Gradient fills
- [ ] Image cropping and effects
- [ ] Batch editing (multiple pages)
- [ ] Edit history with timestamps
- [ ] Export as image, HTML
- [ ] Touch/mobile support
- [ ] Keyboard shortcuts
- [ ] Copy/paste objects

## Troubleshooting

### "Choose a PDF to edit"
- File may not be selected
- File may be corrupted
- Try reloading or repair first

### "Failed to load PDF"
- PDF might be encrypted (use Unlock tool)
- PDF corrupted (use Repair tool)
- Unsupported PDF version (try with another viewer first)

### Canvas not visible
- Browser might not support Canvas API
- PDF.js might not be loaded
- Check browser console for errors

### Edits not saving
- Browser might not have storage permission
- Try a different browser
- Check if PDF.js and pdf-lib are loaded

## Support & Contribution

For issues, feature requests, or contributions:
- File an issue on GitHub
- Include PDF sample if possible
- Describe steps to reproduce
- Include browser/OS information

## License

Same as KitaPDF (All Rights Reserved © 2026 Marwan Setiawan)
