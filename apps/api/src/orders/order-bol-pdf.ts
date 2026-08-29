import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { OrderType, type OrderDetailDto } from '@freitty/contracts';

const PAGE_WIDTH = 612; // US Letter, the format a North American BOL is printed on.
const PAGE_HEIGHT = 792;
const MARGIN = 48;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const INK = rgb(0.08, 0.09, 0.11);
const MUTED = rgb(0.42, 0.45, 0.5);
const RULE = rgb(0.78, 0.8, 0.83);

interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

function drawRule(page: PDFPage, y: number): void {
  page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + CONTENT_WIDTH, y }, thickness: 0.7, color: RULE });
}

// The two field columns sit side by side, so an over-long value has to be clipped or it runs
// straight through its neighbour.
const FIELD_WIDTH = CONTENT_WIDTH / 2 - 16;

function clip(font: PDFFont, text: string, size: number, maxWidth: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && font.widthOfTextAtSize(`${clipped}…`, size) > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

function drawField(page: PDFPage, fonts: Fonts, x: number, y: number, label: string, value: string): void {
  page.drawText(label.toUpperCase(), { x, y, size: 7, font: fonts.bold, color: MUTED });
  page.drawText(clip(fonts.regular, value, 10, FIELD_WIDTH), {
    x,
    y: y - 13,
    size: 10,
    font: fonts.regular,
    color: INK,
  });
}

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(iso));
}

function quantityLine(order: OrderDetailDto): string {
  const declared = `${order.expected.qty} ${order.expected.unitLabel}`;
  if (!order.actual) return `${declared} declared`;
  const delta = order.actual.delta > 0 ? `+${order.actual.delta}` : String(order.actual.delta);
  return `${declared} declared / ${order.actual.qty} actual (${delta})`;
}

export async function buildBolPdf(order: OrderDetailDto, hubAddress: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Bill of Lading ${order.number}`);
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const fonts: Fonts = {
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  let y = PAGE_HEIGHT - MARGIN;

  page.drawText('BILL OF LADING', { x: MARGIN, y: y - 18, size: 20, font: fonts.bold, color: INK });
  page.drawText('Freitty Logistics', { x: MARGIN, y: y - 34, size: 9, font: fonts.regular, color: MUTED });
  const numberWidth = fonts.bold.widthOfTextAtSize(order.number, 16);
  page.drawText(order.number, {
    x: MARGIN + CONTENT_WIDTH - numberWidth,
    y: y - 16,
    size: 16,
    font: fonts.bold,
    color: INK,
  });
  const typeLabel = order.type === OrderType.CONSOLIDATION ? 'Consolidation' : 'Cross-dock';
  const typeText = `${typeLabel} · ${order.status.replace(/_/g, ' ')}`;
  const typeWidth = fonts.regular.widthOfTextAtSize(typeText, 9);
  page.drawText(typeText, {
    x: MARGIN + CONTENT_WIDTH - typeWidth,
    y: y - 32,
    size: 9,
    font: fonts.regular,
    color: MUTED,
  });

  y -= 48;
  drawRule(page, y);
  y -= 22;

  const colLeft = MARGIN;
  const colRight = MARGIN + CONTENT_WIDTH / 2;

  drawField(page, fonts, colLeft, y, 'Ref N', order.refN ?? '—');
  drawField(page, fonts, colRight, y, 'Scheduled', formatDate(order.scheduledAt));
  y -= 38;
  drawField(page, fonts, colLeft, y, 'Origin hub', `${order.hubName} — ${hubAddress}`);
  drawField(page, fonts, colRight, y, 'Destination', order.destination ?? '—');
  y -= 38;
  drawField(page, fonts, colLeft, y, 'Customer', order.customerName ?? '—');
  drawField(page, fonts, colRight, y, 'Dock', order.dock ?? '—');
  y -= 38;
  drawField(page, fonts, colLeft, y, 'Carrier', order.carrierLabel);
  drawField(page, fonts, colRight, y, 'Carrier phone', order.carrierPhone ?? '—');
  y -= 38;
  drawField(page, fonts, colLeft, y, 'Trailer', order.trailerSummary ?? '—');
  drawField(
    page,
    fonts,
    colRight,
    y,
    'Truck / trailer no.',
    `${order.truckNumber ?? '—'} / ${order.trailerNumber ?? '—'}`,
  );
  y -= 38;
  drawField(page, fonts, colLeft, y, 'Quantity', quantityLine(order));
  drawField(page, fonts, colRight, y, 'Services', order.services.length > 0 ? order.services.join(', ') : '—');
  y -= 34;

  drawRule(page, y);
  y -= 20;

  if (order.type === OrderType.CONSOLIDATION && order.subOrders.length > 0) {
    page.drawText('SUB-ORDERS', { x: MARGIN, y, size: 8, font: fonts.bold, color: MUTED });
    y -= 16;

    const columns = [
      { label: 'Code', x: MARGIN, width: 150 },
      { label: 'Ref N', x: MARGIN + 160, width: 210 },
      { label: 'Pallets', x: MARGIN + 380, width: 60 },
    ] as const;
    for (const column of columns) {
      page.drawText(column.label.toUpperCase(), { x: column.x, y, size: 7, font: fonts.bold, color: MUTED });
    }
    y -= 6;
    drawRule(page, y);
    y -= 14;

    for (const subOrder of order.subOrders) {
      const cells = [subOrder.code, subOrder.refN, String(subOrder.palletQty)];
      columns.forEach((column, index) => {
        page.drawText(clip(fonts.regular, cells[index] ?? '', 9, column.width), {
          x: column.x,
          y,
          size: 9,
          font: fonts.regular,
          color: INK,
        });
      });
      y -= 15;
    }

    y -= 4;
    const totalPallets = order.subOrders.reduce((sum, subOrder) => sum + subOrder.palletQty, 0);
    drawRule(page, y);
    y -= 14;
    page.drawText('Total pallets', { x: MARGIN, y, size: 9, font: fonts.bold, color: INK });
    page.drawText(String(totalPallets), { x: MARGIN + 380, y, size: 9, font: fonts.bold, color: INK });
    y -= 26;
  }

  // Sits directly under whatever content precedes it, but never so low that the three blocks
  // below would fall off the page.
  const signatureTop = Math.max(y - 8, MARGIN + 150);
  page.drawText('SIGNATURES', { x: MARGIN, y: signatureTop, size: 8, font: fonts.bold, color: MUTED });

  const signatureBlocks = ['Shipper', 'Carrier / driver', 'Consignee'];
  let signatureY = signatureTop - 42;
  for (const block of signatureBlocks) {
    page.drawLine({
      start: { x: MARGIN, y: signatureY },
      end: { x: MARGIN + 300, y: signatureY },
      thickness: 0.7,
      color: RULE,
    });
    page.drawLine({
      start: { x: MARGIN + 330, y: signatureY },
      end: { x: MARGIN + CONTENT_WIDTH, y: signatureY },
      thickness: 0.7,
      color: RULE,
    });
    page.drawText(`${block} — signature`, { x: MARGIN, y: signatureY - 11, size: 7, font: fonts.regular, color: MUTED });
    page.drawText('Date', { x: MARGIN + 330, y: signatureY - 11, size: 7, font: fonts.regular, color: MUTED });
    signatureY -= 42;
  }

  page.drawText(`Generated ${formatDate(new Date().toISOString())} UTC`, {
    x: MARGIN,
    y: MARGIN - 16,
    size: 7,
    font: fonts.regular,
    color: MUTED,
  });

  return pdf.save();
}
