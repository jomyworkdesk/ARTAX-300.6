const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 36;

const hasValue = (value) => value !== null && value !== undefined && value !== '';

const cleanText = (value) => {
  if (!hasValue(value)) return '';
  return String(value)
    .replace(/[^\x00-\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const escapePdfText = (value) => cleanText(value)
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

const formatAmount = (amount) => {
  if (!hasValue(amount)) return '';
  const number = Number(amount);
  if (Number.isNaN(number)) return cleanText(amount);
  return number.toLocaleString('en-AE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const getCurrencyCode = (...sources) => {
  for (const source of sources) {
    const value = source?.TaxAccountCurrency
      || source?.tax_account_currency
      || source?.InvoiceCurrencyCode
      || source?.invoice_currency_code;
    if (hasValue(value)) return cleanText(value).toUpperCase();
  }
  return 'AED';
};

const formatCurrencyAmount = (amount, currency) => {
  const formattedAmount = formatAmount(amount);
  if (!formattedAmount) return '';
  return `${currency} ${formattedAmount}`;
};

const makeFileSafe = (value) => cleanText(value)
  .replace(/[^a-zA-Z0-9._-]+/g, '-')
  .replace(/-+/g, '-')
  .replace(/^-|-$/g, '');

const wrapText = (value, maxWidth, fontSize) => {
  const text = cleanText(value);
  if (!text) return [''];

  const words = text.split(' ');
  const lines = [];
  let line = '';
  const maxChars = Math.max(8, Math.floor(maxWidth / (fontSize * 0.60)));

  words.forEach((word) => {
    if (word.length > maxChars) {
      if (line) {
        lines.push(line);
        line = '';
      }
      for (let index = 0; index < word.length; index += maxChars) {
        lines.push(word.slice(index, index + maxChars));
      }
      return;
    }

    const nextLine = line ? `${line} ${word}` : word;
    if (nextLine.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = nextLine;
    }
  });

  if (line) lines.push(line);
  return lines.length ? lines : [''];
};

const createPage = () => {
  const commands = [];

  const setColor = (hex) => {
    const clean = hex.replace('#', '');
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    commands.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
  };

  const text = (value, x, y, size = 10, font = 'F1', color = '#111827') => {
    if (!hasValue(value)) return;
    setColor(color);
    commands.push('BT');
    commands.push(`/${font} ${size} Tf`);
    commands.push(`${x.toFixed(2)} ${y.toFixed(2)} Td`);
    commands.push(`(${escapePdfText(value)}) Tj`);
    commands.push('ET');
  };

  const rect = (x, y, width, height, fillColor, strokeColor = null) => {
    if (fillColor) setColor(fillColor);
    commands.push(`${x.toFixed(2)} ${y.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re`);
    commands.push(fillColor && strokeColor ? 'B' : fillColor ? 'f' : 'S');
  };

  const line = (x1, y1, x2, y2, color = '#d1d5db', width = 0.6) => {
    setColor(color);
    commands.push(`${width.toFixed(2)} w`);
    commands.push(`${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`);
  };

  const rightText = (value, rightX, y, size = 10, font = 'F1', color = '#111827') => {
    if (!hasValue(value)) return;
    const str = String(value);
    let width = 0;
    const isBold = font === 'F2';
    for (let i = 0; i < str.length; i += 1) {
      const c = str.charCodeAt(i);
      if (c >= 48 && c <= 57) width += 0.556;
      else if (c === 46 || c === 44 || c === 32) width += 0.278;
      else if (c === 45) width += 0.333;
      else if (c >= 65 && c <= 90) width += isBold ? 0.7 : 0.667;
      else if (c >= 97 && c <= 122) width += isBold ? 0.6 : 0.5;
      else width += isBold ? 0.6 : 0.556;
    }
    const x = rightX - (width * size);
    text(value, x, y, size, font, color);
  };

  const centerText = (value, centerX, y, size = 10, font = 'F1', color = '#111827') => {
    if (!hasValue(value)) return;
    const str = String(value);
    let width = 0;
    const isBold = font === 'F2';
    for (let i = 0; i < str.length; i += 1) {
      const c = str.charCodeAt(i);
      if (c >= 48 && c <= 57) width += 0.556;
      else if (c === 46 || c === 44 || c === 32) width += 0.278;
      else if (c === 45) width += 0.333;
      else if (c >= 65 && c <= 90) width += isBold ? 0.7 : 0.667;
      else if (c >= 97 && c <= 122) width += isBold ? 0.6 : 0.5;
      else width += isBold ? 0.6 : 0.556;
    }
    const x = centerX - ((width * size) / 2);
    text(value, x, y, size, font, color);
  };

  const textBlock = (value, x, y, maxWidth, options = {}) => {
    const size = options.size || 9;
    const lineHeight = options.lineHeight || size + 3;
    const maxLines = options.maxLines || 6;
    const lines = wrapText(value, maxWidth, size).slice(0, maxLines);
    lines.forEach((lineText, index) => {
      text(lineText, x, y - (index * lineHeight), size, options.font || 'F1', options.color || '#111827');
    });
    return lines.length * lineHeight;
  };

  return { commands, text, rightText, centerText, rect, line, textBlock };
};

const writeLabelValue = (page, label, value, x, y, width, align = 'left') => {
  page.text(label, x, y, 8, 'F2', '#6b7280');
  if (align === 'right') {
    page.rightText(value || '-', x + width, y - 12, 9, 'F1', '#111827');
  } else {
    page.textBlock(value || '-', x, y - 12, width, { size: 9, lineHeight: 11, maxLines: 2, color: '#111827' });
  }
};

const getPercentColumns = (x, y, width, height, percents, padding = 10) => {
  let currentX = x;
  return percents.map((percent) => {
    const colWidth = width * (percent / 100);
    const col = {
      x: currentX,
      y,
      w: colWidth,
      h: height,
      padding
    };

    currentX += colWidth;
    return col;
  });
};

const drawDetailRows = (page, rows, x, y, width, rowHeight = 18, labelPercent = 36) => {
  const labelWidth = width * (labelPercent / 100);

  rows.forEach((row, index) => {
    const textY = y - (index * rowHeight);
    page.text(row.label, x, textY, 7.5, 'F2', '#6b7280');
    page.textBlock(row.value || '-', x + labelWidth, textY + 1, width - labelWidth, {
      size: 8,
      lineHeight: 9,
      maxLines: 2,
      color: '#111827'
    });
  });
};

const drawHeader = (page, data) => {
  page.rect(0, PAGE_HEIGHT - 6, PAGE_WIDTH, 6, '#4f46e5');
  page.rightText(data.title, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 48, 18, 'F2', '#111827');
  page.rightText(`Invoice No. ${data.invoiceNumber}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 66, 9, 'F1', '#6b7280');
  page.line(MARGIN, PAGE_HEIGHT - 86, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 86, '#e5e7eb');
};

const drawInvoiceHeader = (page, data, parties, details, invoice) => {
  page.rect(0, PAGE_HEIGHT - 6, PAGE_WIDTH, 6, '#4f46e5');

  const contentWidth = PAGE_WIDTH - (MARGIN * 2);
  const topY = PAGE_HEIGHT - 24;
  const firstRowHeight = 82;
  const secondRowHeight = 132;
  const gap = 10;
  const [sellerCol, titleCol] = getPercentColumns(MARGIN, topY, contentWidth, firstRowHeight, [58, 42]);
  const [customerCol, invoiceCol] = getPercentColumns(MARGIN, topY - firstRowHeight - gap, contentWidth, secondRowHeight, [52, 48]);

  const sellerX = sellerCol.x + sellerCol.padding;
  const sellerWidth = sellerCol.w - (sellerCol.padding * 2);
  page.text(parties.seller.name || '-', sellerX, sellerCol.y - 18, 12, 'F2', '#111827');
  page.textBlock(parties.seller.address || '-', sellerX, sellerCol.y - 33, sellerWidth, { size: 8.5, lineHeight: 11, maxLines: 3, color: '#374151' });
  if (parties.seller.taxId) {
    page.text(`TRN: ${parties.seller.taxId}`, sellerX, sellerCol.y - sellerCol.h + 18, 8.5, 'F2', '#111827');
  }

  const titleRightX = titleCol.x + titleCol.w - titleCol.padding;
  page.rightText(data.title, titleRightX, titleCol.y - 28, 22, 'F2', '#111827');
  page.rightText(`Invoice No. ${data.invoiceNumber || '-'}`, titleRightX, titleCol.y - 48, 10, 'F1', '#6b7280');

  const customerX = customerCol.x + customerCol.padding;
  const customerWidth = customerCol.w - (customerCol.padding * 2);
  page.text('CUSTOMER DETAILS', customerX, customerCol.y - 18, 8, 'F2', '#4f46e5');
  drawDetailRows(page, [
    { label: 'Name', value: parties.buyer.name || '-' },
    { label: 'Address', value: parties.buyer.address || '-' },
    { label: 'TRN', value: parties.buyer.taxId || '-' }
  ], customerX, customerCol.y - 42, customerWidth, 24, 25);

  const invoiceX = invoiceCol.x + invoiceCol.padding;
  const invoiceWidth = invoiceCol.w - (invoiceCol.padding * 2);
  page.text('INVOICE DETAILS', invoiceX, invoiceCol.y - 18, 8, 'F2', '#4f46e5');
  drawDetailRows(page, [
    { label: 'Invoice Date', value: data.invoiceDate },
    { label: 'Due Date', value: data.dueDate },
    { label: 'Currency', value: data.currency || 'AED' },
    { label: 'Payment Means', value: details?.PaymentType || '-' },
    { label: 'Status', value: data.status || '-' },
    { label: 'Reference No.', value: details?.ReferenceNumber || invoice?.ReferenceNumber || '-' }
  ], invoiceX, invoiceCol.y - 42, invoiceWidth, 15, 45);

  return customerCol.y - secondRowHeight - 26;
};

const drawSummaryBox = (page, data, x, y, width) => {
  let currentY = y;
  const rows = [
    ['Subtotal', formatCurrencyAmount(data.subtotal, data.currency)],
    ['VAT', formatCurrencyAmount(data.taxTotal, data.currency)],
    ['Total', formatCurrencyAmount(data.total, data.currency)]
  ];

  rows.forEach(([label, value]) => {
    page.text(label, x, currentY, 9, 'F1', '#4b5563');
    page.rightText(value || '-', x + width - 10, currentY, 9, 'F1', '#111827');
    currentY -= 18;
  });

  currentY -= 4;
  page.rect(x - 8, currentY - 8, width + 16, 26, '#f8fafc', '#e5e7eb');
  page.text('Amount Due', x, currentY, 10, 'F2', '#111827');
  page.rightText(formatCurrencyAmount(data.amountDue, data.currency) || '-', x + width - 10, currentY, 10, 'F2', '#111827');
};

const getTableColumns = () => {
  const aw = PAGE_WIDTH - (MARGIN * 2);
  let currentX = MARGIN;
  const cols = [
    { label: '#', w: aw * 0.05, align: 'left' },
    { label: 'DESCRIPTION', w: aw * 0.38, align: 'left' },
    { label: 'QTY', w: aw * 0.09, align: 'right' },
    { label: 'UNIT', w: aw * 0.13, align: 'center' },
    { label: 'NET', w: aw * 0.13, align: 'right' },
    { label: 'VAT', w: aw * 0.10, align: 'right' },
    { label: 'TOTAL', w: aw * 0.12, align: 'right' }
  ];
  return cols.map((c) => {
    const col = {
      label: c.label,
      startX: currentX,
      w: c.w,
      x: currentX + 6,
      rightX: currentX + c.w - 6,
      centerX: currentX + (c.w / 2),
      align: c.align
    };
    currentX += c.w;
    return col;
  });
};

const drawTableHeader = (page, y) => {
  page.rect(MARGIN, y - 18, PAGE_WIDTH - (MARGIN * 2), 24, '#f9fafb');
  page.line(MARGIN, y + 6, PAGE_WIDTH - MARGIN, y + 6, '#e5e7eb', 1);
  page.line(MARGIN, y - 18, PAGE_WIDTH - MARGIN, y - 18, '#e5e7eb', 1);
  page.line(MARGIN, y + 6, MARGIN, y - 18, '#e5e7eb', 1);
  page.line(PAGE_WIDTH - MARGIN, y + 6, PAGE_WIDTH - MARGIN, y - 18, '#e5e7eb', 1);

  const cols = getTableColumns();
  cols.forEach((col, i) => {
    if (col.align === 'right') {
      page.rightText(col.label, col.rightX, y - 10, 8, 'F2', '#6b7280');
    } else if (col.align === 'center') {
      page.centerText(col.label, col.centerX, y - 10, 8, 'F2', '#6b7280');
    } else {
      page.text(col.label, col.x, y - 10, 8, 'F2', '#6b7280');
    }
    if (i > 0) {
      page.line(col.startX, y + 6, col.startX, y - 18, '#e5e7eb', 1);
    }
  });
};

const drawFooter = (page, pageNumber) => {
  page.line(MARGIN, 32, PAGE_WIDTH - MARGIN, 32, '#e5e7eb');
  page.text(`Page ${pageNumber}`, PAGE_WIDTH - MARGIN - 36, 18, 8, 'F1', '#6b7280');
};

const downloadBlob = (blob, filename) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

const buildPdfBlob = (pages) => {
  const objects = [];
  const pageObjectNumbers = [];
  const fontRegularObjectNumber = 3;
  const fontBoldObjectNumber = 4;

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = '';
  objects[fontRegularObjectNumber] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[fontBoldObjectNumber] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

  pages.forEach((page) => {
    const pageObjectNumber = objects.length;
    const contentObjectNumber = pageObjectNumber + 1;
    pageObjectNumbers.push(pageObjectNumber);
    const stream = page.commands.join('\n');
    objects[pageObjectNumber] = [
      '<< /Type /Page',
      '/Parent 2 0 R',
      `/MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}]`,
      `/Resources << /Font << /F1 ${fontRegularObjectNumber} 0 R /F2 ${fontBoldObjectNumber} 0 R >> >>`,
      `/Contents ${contentObjectNumber} 0 R`,
      '>>'
    ].join(' ');
    objects[contentObjectNumber] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  objects[2] = `<< /Type /Pages /Kids [${pageObjectNumbers.map((number) => `${number} 0 R`).join(' ')}] /Count ${pageObjectNumbers.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  for (let index = 1; index < objects.length; index += 1) {
    offsets[index] = pdf.length;
    pdf += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length}\n`;
  pdf += '0000000000 65535 f \n';
  for (let index = 1; index < objects.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
};

export const generateInvoicePdf = ({ details, invoice, lineItems, docType = 4 }) => {
  const invoiceNumber = details?.InvoiceNumber || invoice?.InvoiceNumber || invoice?.InvNumber || '';
  const isCreditNote = Number(docType) === 1;
  const data = {
    title: isCreditNote ? 'CREDIT NOTE' : 'TAX INVOICE',
    invoiceNumber,
    invoiceDate: formatDate(details?.InvoiceIssueDate),
    dueDate: formatDate(details?.InvoicePaymentDueDate),
    currency: getCurrencyCode(details, invoice),
    status: details?.Status || invoice?.Status || '',
    subtotal: details?.InvTotExcl,
    taxTotal: details?.InvTotTax,
    total: details?.InvTotIncl || details?.TotalInvoiceAmt,
    amountDue: details?.InvTotIncl || details?.TotalInvoiceAmt
  };

  const sellerAddress = [
    details?.SellerAddressline1,
    details?.SellerAddressline2,
    details?.SellerAddressline3,
    details?.SellerCity,
    details?.SellerCountrySubdivision,
    details?.SellerPostCode,
    details?.SellerCountryCode
  ].filter(hasValue).join(', ');

  const buyerAddress = [
    details?.BuyerAddressline1,
    details?.BuyerAddressline2,
    details?.BuyerAddressline3,
    details?.BuyerCity,
    details?.BuyerCountrySubdivision,
    details?.BuyerPostCode,
    details?.BuyerCountry
  ].filter(hasValue).join(', ');

  const pages = [];
  let page = createPage();
  pages.push(page);

  const parties = {
    seller: {
      name: details?.SellerName,
      address: sellerAddress,
      taxId: details?.SellerTaxIdentifier || details?.SellerTaxId
    },
    buyer: {
      name: details?.BuyerName || invoice?.Customer,
      address: buyerAddress,
      taxId: details?.BuyerTaxIdentifier || details?.BuyerTaxId
    }
  };

  let y = drawInvoiceHeader(page, data, parties, details, invoice);
  drawTableHeader(page, y);
  y -= 28;

  const cols = getTableColumns();

  lineItems.forEach((line, index) => {
    const description = [line.name, line.desc].filter(hasValue).join(' - ') || '-';
    const descWrapWidth = cols[1].w - 14;
    const descHeight = Math.max(26, wrapText(description, descWrapWidth, 8.5).slice(0, 3).length * 11 + 8);

    if (y - descHeight < 148) {
      drawFooter(page, pages.length);
      page = createPage();
      pages.push(page);
      drawHeader(page, data);
      y = PAGE_HEIGHT - 128;
      drawTableHeader(page, y);
      y -= 28;
    }

    const topY = y + 10;
    const bottomY = topY - descHeight;

    page.line(MARGIN, bottomY, PAGE_WIDTH - MARGIN, bottomY, '#e5e7eb', 1);
    page.line(MARGIN, topY, MARGIN, bottomY, '#e5e7eb', 1);
    page.line(PAGE_WIDTH - MARGIN, topY, PAGE_WIDTH - MARGIN, bottomY, '#e5e7eb', 1);
    cols.forEach((col, i) => {
      if (i > 0) {
        page.line(col.startX, topY, col.startX, bottomY, '#e5e7eb', 1);
      }
    });

    page.text(String(index + 1), cols[0].x, y, 8.5, 'F1', '#374151');
    page.textBlock(description, cols[1].x, y, descWrapWidth, { size: 8.5, lineHeight: 11, maxLines: 3 });
    page.rightText(cleanText(line.qty) || '-', cols[2].rightX, y, 8.5, 'F1', '#374151');
    page.centerText(cleanText(line.unitName) || '-', cols[3].centerX, y, 8.5, 'F1', '#374151');
    page.rightText(formatCurrencyAmount(line.lineNet || line.grossPrice, data.currency) || '-', cols[4].rightX, y, 8.5, 'F1', '#374151');
    page.rightText(formatCurrencyAmount(line.vatAmntAED, data.currency) || '-', cols[5].rightX, y, 8.5, 'F1', '#374151');
    page.rightText(formatCurrencyAmount(line.lineAmntAED, data.currency) || '-', cols[6].rightX, y, 8.5, 'F2', '#111827');
    y -= descHeight;
  });

  if (y < 260) {
    drawFooter(page, pages.length);
    page = createPage();
    pages.push(page);
    drawHeader(page, data);
    y = PAGE_HEIGHT - 140;
  }

  drawSummaryBox(page, data, PAGE_WIDTH - MARGIN - 210, y - 10, 210);

  page.text('Tax Details', MARGIN, y - 10, 10, 'F2', '#4f46e5');
  writeLabelValue(page, 'Tax Category', details?.VatCategory || '-', MARGIN, y - 32, 95);
  writeLabelValue(page, 'Tax Rate', hasValue(details?.ItemVatPrice) ? `${details.ItemVatPrice}%` : '-', MARGIN + 110, y - 32, 70, 'right');
  writeLabelValue(page, 'Taxable Amount', formatCurrencyAmount(details?.InvTotExcl, data.currency), MARGIN, y - 68, 95, 'right');
  writeLabelValue(page, 'Tax Amount', formatCurrencyAmount(details?.InvTotTax, data.currency), MARGIN + 110, y - 68, 90, 'right');

  const otherY = y - 120;
  page.text('Other Details', MARGIN, otherY, 10, 'F2', '#4f46e5');
  writeLabelValue(page, 'Payment Means', details?.PaymentType || '-', MARGIN, otherY - 22, 110);
  writeLabelValue(page, 'Reference Number', details?.ReferenceNumber || invoice?.ReferenceNumber || '-', MARGIN + 260, otherY - 22, 150);

  page.textBlock('Thank you for your business.', MARGIN, 58, PAGE_WIDTH - (MARGIN * 2), { size: 10, font: 'F2', color: '#111827' });

  pages.forEach((pdfPage, index) => drawFooter(pdfPage, index + 1));

  const filenamePrefix = isCreditNote ? 'Credit-Note' : 'Tax-Invoice';
  const filenameParts = [
    filenamePrefix,
    makeFileSafe(invoiceNumber) || 'Invoice',
    makeFileSafe(details?.BuyerName || invoice?.Customer || '')
  ].filter(Boolean);

  downloadBlob(buildPdfBlob(pages), `${filenameParts.join('-')}.pdf`);
};
