import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfTextItem {
  str: string;
  x: number;
  y: number; // top-down coordinate (0 at top of page)
  width: number;
  height: number;
}

export interface PdfPageData {
  pageNumber: number;
  width: number;
  height: number;
  items: PdfTextItem[];
}

export async function extractPdfPages(buffer: Uint8Array): Promise<PdfPageData[]> {
  const doc = await getDocument({
    data: buffer,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  }).promise;

  const pages: PdfPageData[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items: PdfTextItem[] = [];

    for (const rawItem of tc.items) {
      if (!('str' in rawItem)) continue;
      const str = rawItem.str.replace(/\u00a0/g, ' ').trim();
      if (!str) continue;
      const transform = rawItem.transform as number[];
      const x = transform[4];
      const y = vp.height - transform[5];
      items.push({
        str,
        x,
        y,
        width: rawItem.width || 0,
        height: rawItem.height || Math.abs(transform[3]) || 10,
      });
    }

    // Sort top-to-bottom, then left-to-right
    items.sort((a, b) => (Math.abs(a.y - b.y) <= 2.5 ? a.x - b.x : a.y - b.y));
    pages.push({
      pageNumber: i,
      width: vp.width,
      height: vp.height,
      items,
    });
  }

  return pages;
}

export interface TextRow {
  y: number;
  items: PdfTextItem[];
  text: string;
}

export function groupItemsIntoRows(items: PdfTextItem[], yTolerance = 4): TextRow[] {
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: TextRow[] = [];

  for (const item of sorted) {
    let placed = false;
    for (const row of rows) {
      if (Math.abs(row.y - item.y) <= yTolerance) {
        row.items.push(item);
        // keep average y
        row.y = row.items.reduce((s, it) => s + it.y, 0) / row.items.length;
        placed = true;
        break;
      }
    }
    if (!placed) {
      rows.push({ y: item.y, items: [item], text: '' });
    }
  }

  rows.sort((a, b) => a.y - b.y);
  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
    row.text = row.items.map((it) => it.str).join(' ');
  }
  return rows;
}
