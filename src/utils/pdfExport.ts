import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import type { PurchaseOrder } from '../types';

/**
 * Trigger crisp browser printing for the target Purchase Order element.
 */
export function printPODocument(elementId: string = 'po-print-root') {
  const elem = document.getElementById(elementId);
  if (!elem) {
    window.print();
    return;
  }
  // Ensure window scroll position is zeroed before printing
  window.scrollTo(0, 0);
  setTimeout(() => {
    window.print();
  }, 100);
}

/**
 * Generate and download a pixel-to-pixel exact replica PDF file of the Purchase Order.
 */
export async function exportPOToPDF(
  po: PurchaseOrder,
  elementId: string = 'po-print-root',
  onProgress?: (msg: string) => void
): Promise<boolean> {
  let cloneContainer: HTMLDivElement | null = null;
  try {
    const elem = document.getElementById(elementId);
    if (!elem) {
      throw new Error(`Element with id '${elementId}' not found.`);
    }

    if (onProgress) onProgress('Preparing pixel-perfect replica...');

    // 1. Create an off-screen clone container at 1:1 native 820px scale
    cloneContainer = document.createElement('div');
    cloneContainer.style.position = 'fixed';
    cloneContainer.style.left = '-9999px';
    cloneContainer.style.top = '0';
    cloneContainer.style.width = '820px';
    cloneContainer.style.zIndex = '-9999';
    cloneContainer.style.background = '#ffffff';
    cloneContainer.style.margin = '0';
    cloneContainer.style.padding = '0';

    // Clone exact DOM structure
    const clonedNode = elem.cloneNode(true) as HTMLElement;
    clonedNode.style.transform = 'none';
    clonedNode.style.margin = '0 auto';
    clonedNode.style.width = '820px';
    clonedNode.style.boxSizing = 'border-box';
    clonedNode.style.boxShadow = 'none';

    cloneContainer.appendChild(clonedNode);
    document.body.appendChild(cloneContainer);

    // Wait for images & fonts to settle
    await new Promise((resolve) => setTimeout(resolve, 300));

    if (onProgress) onProgress('Capturing high-resolution document...');

    // 2. Ultra-high DPI canvas capture (scale: 3 for crisp 300+ DPI vector-like clarity)
    const canvas = await html2canvas(clonedNode, {
      scale: 3,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      logging: false,
      width: 820,
      height: clonedNode.offsetHeight,
      windowWidth: 820,
    });

    if (onProgress) onProgress('Generating PDF page...');

    const imgData = canvas.toDataURL('image/png', 1.0);
    
    // 3. A4 Portrait dimensions: 210mm x 297mm
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pdfWidth = pdf.internal.pageSize.getWidth(); // 210mm
    const pdfHeight = pdf.internal.pageSize.getHeight(); // 297mm

    // Calculate height in mm to preserve exact 1:1 aspect ratio
    const imgHeight = (canvas.height * pdfWidth) / canvas.width;

    if (imgHeight <= pdfHeight) {
      pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, imgHeight, undefined, 'FAST');
    } else {
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pdfHeight;

      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pdfHeight;
      }
    }

    const safeVendor = (po.vendorName || 'Vendor').replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `${po.poNumber || 'PO'}_${safeVendor}.pdf`;
    pdf.save(filename);

    if (onProgress) onProgress('Pixel-perfect PDF downloaded successfully!');
    return true;
  } catch (err) {
    console.error('Failed to export PDF:', err);
    throw err;
  } finally {
    if (cloneContainer && document.body.contains(cloneContainer)) {
      document.body.removeChild(cloneContainer);
    }
  }
}
