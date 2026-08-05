// Utility functions for formatting dates, currency, and numbers into words

export function formatCurrency(amount: number, currency: string = 'INR'): string {
  if (isNaN(amount)) return '₹0.00';
  
  if (currency === 'INR') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
      minimumFractionDigits: 2,
    }).format(amount);
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency,
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(dateString: string | Date, formatType: 'display' | 'doc' | 'iso' = 'doc'): string {
  if (!dateString) return '-';
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return String(dateString);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();

  if (formatType === 'doc') {
    // DD-MM-YYYY format matching Indian PO documents
    return `${day}-${month}-${year}`;
  }

  if (formatType === 'display') {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${monthNames[d.getMonth()]} ${day}, ${year}`;
  }

  return `${year}-${month}-${day}`;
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
