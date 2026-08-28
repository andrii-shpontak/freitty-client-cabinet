import type { OrderListItemDto } from '@freitty/contracts';

const CSV_HEADER = ['Number', 'Type', 'Status', 'Hub', 'Scheduled At', 'Qty', 'Carrier', 'Destination', 'Ref N', 'Created By'];

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function toRow(item: OrderListItemDto): string {
  return [
    item.number,
    item.type,
    item.status,
    item.hubName,
    item.scheduledAt,
    item.qtyLabel,
    item.carrierLabel,
    item.destination ?? '',
    item.refN ?? '',
    item.createdBy.shortCode,
  ]
    .map((value) => csvEscape(String(value)))
    .join(',');
}

export function ordersToCsv(items: OrderListItemDto[]): string {
  return [CSV_HEADER.join(','), ...items.map(toRow)].join('\n');
}
