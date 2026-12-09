// Utility functions for formatting dates, currency, and numbers into words

export function formatIndianNumber(amount: number, decimals: number = 2): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return decimals > 0 ? `0.${'0'.repeat(decimals)}` : '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatCurrency(amount: number, currency: string = 'INR'): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return currency === 'INR' ? '₹0.00' : '0.00';

  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(num);
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(num);
}

export function formatDate(dateString: string | Date, formatType: 'display' | 'doc' | 'iso' = 'doc'): string {
  if (!dateString) return '-';

  if (typeof dateString === 'string') {
    const trimmed = dateString.trim();
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymdMatch) {
      const [, y, m, day] = ymdMatch;
      return formatType === 'iso' ? `${y}-${m}-${day}` : `${day}-${m}-${y}`;
    }
    const dmyMatch = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
    if (dmyMatch) {
      const [, day, m, y] = dmyMatch;
      return formatType === 'iso' ? `${y}-${m}-${day}` : `${day}-${m}-${y}`;
    }
  }

  const d = new Date(dateString);
  if (isNaN(d.getTime())) return String(dateString);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();

  if (formatType === 'iso') {
    return `${year}-${month}-${day}`;
  }

  // DD-MM-YYYY across both UI and printable PO documents
  return `${day}-${month}-${year}`;
}

export function formatDateTime(dateString: string | Date): string {
  if (!dateString) return '-';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return String(dateString);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');

  return `${day}-${month}-${year} ${hours}:${minutes}`;
}

export function numberToWordsIndian(num: number): string {
  if (num === 0) return 'Rupees Zero Only.';

  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const integerPart = Math.floor(num);
  const decimalPart = Math.round((num - integerPart) * 100);

  function convertGroup(n: number): string {
    if (n < 20) return a[n];
    if (n < 100) return b[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + a[n % 10] : '');
    if (n < 1000) return a[Math.floor(n / 100)] + ' Hundred' + (n % 100 !== 0 ? ' ' + convertGroup(n % 100) : '');
    return '';
  }

  function convertNumber(n: number): string {
    if (n === 0) return '';

    let str = '';

    // Crore (1,00,00,000)
    const crore = Math.floor(n / 10000000);
    n %= 10000000;
    if (crore > 0) {
      str += convertGroup(crore) + ' Crore ';
    }

    // Lakh (1,00,000)
    const lakh = Math.floor(n / 100000);
    n %= 100000;
    if (lakh > 0) {
      str += convertGroup(lakh) + ' Lakh ';
    }

    // Thousand (1,000)
    const thousand = Math.floor(n / 1000);
    n %= 1000;
    if (thousand > 0) {
      str += convertGroup(thousand) + ' Thousand ';
    }

    // Remaining (<1000)
    if (n > 0) {
      str += convertGroup(n);
    }

    return str.trim();
  }

  let result = 'Rupees ' + convertNumber(integerPart);
  if (decimalPart > 0) {
    result += ' and ' + convertGroup(decimalPart) + ' Paise';
  }
  result += ' Only.';

  return result;
}
