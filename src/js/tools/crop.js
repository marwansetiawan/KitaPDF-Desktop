import { parsePageRanges } from '../page-ranges.js';

const { PDFDocument } = PDFLib;
const pointsPerMillimeter = 72 / 25.4;

export default {
  id: 'crop',
  title: 'Crop PDF',
  desc: 'Crop all or selected pages with independent top, right, bottom, and left margins.',
  category: 'edit',
  multiple: false,
  accept: 'application/pdf',
  icon: '✂️',
  async run({ files, options = {}, onProgress = () => {} }) {
    if (!files?.[0]?.buffer) throw new Error('Choose a PDF to crop.');
    const uniformMargin = options.margin === undefined ? 10 : Number(options.margin);
    const margins = {
      top: Number(options.topMarginMm ?? uniformMargin),
      right: Number(options.rightMarginMm ?? uniformMargin),
      bottom: Number(options.bottomMarginMm ?? uniformMargin),
      left: Number(options.leftMarginMm ?? uniformMargin)
    };
    if (Object.values(margins).some(margin => !Number.isFinite(margin) || margin < 0 || margin > 500)) {
      throw new Error('Crop margins must be between 0 and 500 mm.');
    }

    const pdf = await PDFDocument.load(files[0].buffer, { ignoreEncryption: true });
    const pages = pdf.getPages();
    const indices = options.cropPages
      ? parsePageRanges(options.cropPages, pages.length)
      : pages.map((_page, index) => index);
    const points = Object.fromEntries(
      Object.entries(margins).map(([side, margin]) => [side, margin * pointsPerMillimeter])
    );

    for (let index = 0; index < indices.length; index += 1) {
      const page = pages[indices[index]];
      const box = page.getCropBox();
      const width = box.width - points.left - points.right;
      const height = box.height - points.top - points.bottom;
      if (width <= 0 || height <= 0) {
        throw new Error(`Crop margins are too large for page ${indices[index] + 1}.`);
      }
      page.setCropBox(
        box.x + points.left,
        box.y + points.bottom,
        width,
        height
      );
      onProgress(((index + 1) / indices.length) * 90);
    }

    const bytes = await pdf.save({ useObjectStreams: true });
    onProgress(100);
    return { bytes, name: 'Cropped_Document.pdf' };
  }
};
