import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import { flushSync } from 'react-dom';
import type { PurchaseOrder, CompanySettings } from '../types';
import { PurchaseOrderDocument } from '../components/po/PurchaseOrderDocument';

/**
 * Simple browser print (falls back to plain window.print).
 */
export function printPODocument(_elementId?: string) {
  window.scrollTo(0, 0);
  setTimeout(() => window.print(), 100);
}

/**
 * Pixel-perfect PDF export strategy:
 *
 * Instead of rasterizing HTML to a PNG image (html2canvas / html-to-image),
 * we pipe the EXACT same React component — with ALL Tailwind CSS from the
 * current page inlined — into a hidden print window and call window.print().
 *
 * The browser's own PDF renderer produces:
 *  • Vector text (sharp at any zoom)
 *  • Exact colours (bg-black, custom fonts, etc.)
 *  • Identical layout to the live preview
 *
 * The user gets a standard "Save as PDF" dialog.
 */
export async function exportPOToPDF(
  po: PurchaseOrder,
  settings: CompanySettings,
  onProgress?: (msg: string) => void
): Promise<boolean> {
  if (onProgress) onProgress('Rendering document...');

  // ── 1. Render the component in an off-screen container ───────────────────
  const container = document.createElement('div');
  container.style.cssText =
    'position:fixed;top:-99999px;left:0;width:820px;opacity:0;pointer-events:none;';
  document.body.appendChild(container);
  const root = createRoot(container);

  try {
    flushSync(() => {
      root.render(
        createElement(PurchaseOrderDocument, { po, settings, id: 'pdf-export-root' })
      );
    });

    // ── 2. Wait for every image to load ──────────────────────────────────────
    if (onProgress) onProgress('Loading assets...');
    const imgs = Array.from(container.querySelectorAll<HTMLImageElement>('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) { resolve(); return; }
            img.addEventListener('load', () => resolve(), { once: true });
            img.addEventListener('error', () => resolve(), { once: true });
            setTimeout(resolve, 4000);
          })
      )
    );
    await new Promise((r) => setTimeout(r, 200));

    // ── 3. Collect ALL CSS currently loaded on the page ──────────────────────
    if (onProgress) onProgress('Collecting styles...');
    const cssBlocks: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        for (const rule of Array.from(sheet.cssRules)) {
          cssBlocks.push(rule.cssText);
        }
      } catch {
        // Cross-origin sheet — skip
      }
    }
    const allCSS = cssBlocks.join('\n');

    // ── 4. Get rendered HTML and make image URLs absolute ────────────────────
    let html = container.innerHTML;
    const origin = window.location.origin;
    // Fix relative /po/... image paths so they work in the new window
    html = html.replace(/src="\/po\//g, `src="${origin}/po/`);
    html = html.replace(/src='\/po\//g, `src='${origin}/po/`);

    // ── 5. Build a self-contained print HTML page ─────────────────────────────
    const printPage = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${po.poNumber || 'Purchase Order'} — ${po.vendorName || ''}</title>
  <style>
    /* ── Page setup ─────────────────── */
    * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      box-sizing: border-box;
    }
    @page {
      size: A4 portrait;
      margin: 8mm;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      width: 100%;
    }

    /* ── All Tailwind + app CSS ─────── */
    ${allCSS}

    /* ── Hide everything except the document when printing ── */
    @media print {
      body > *:not(#pdf-export-root) { display: none !important; }
      #pdf-export-root {
        /* Keep position, width, margin — but DO NOT strip padding, border, or box-shadow.
           The document's own p-5 / border-black / shadow-sm must be preserved
           so the header images have proper margins matching the live preview. */
        position: static !important;
        width: 820px !important;
        max-width: 100% !important;
        margin: 0 auto !important;
      }
    }
  </style>
</head>
<body>
  ${html}
  <script>
    // Auto-trigger print once all resources have loaded
    window.addEventListener('load', function () {
      // Give fonts & images a little extra time
      setTimeout(function () {
        window.focus();
        window.print();
        // Close the helper window after the dialog is dismissed
        window.addEventListener('afterprint', function () {
          window.close();
        });
      }, 600);
    });
  </script>
</body>
</html>`;

    if (onProgress) onProgress('Opening print dialog...');

    // ── 6. Open the helper window ─────────────────────────────────────────────
    const printWindow = window.open(
      'about:blank',
      '_blank',
      'width=900,height=750,scrollbars=yes,toolbar=no,menubar=no'
    );
    if (!printWindow) {
      throw new Error(
        'Popup blocked. Please allow popups for this site and try again.'
      );
    }
    printWindow.document.write(printPage);
    printWindow.document.close();

    if (onProgress) onProgress('Done!');
    return true;
  } finally {
    root.unmount();
    if (document.body.contains(container)) {
      document.body.removeChild(container);
    }
  }
}
