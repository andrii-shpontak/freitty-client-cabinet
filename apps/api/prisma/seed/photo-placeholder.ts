// Warehouse photo stand-ins. The demo has no object storage and no upload
// endpoint, so an `Attachment.url` that points anywhere would render broken.
// A self-contained SVG data-URI is the only kind of seeded photo that actually
// shows up in a browser, and it keeps the whole fixture inside Postgres.
//
// Colours are the mockup palette (spec §1): #1F2A3A sidebar, #2E75B6 blue,
// #E5E7EB border, #6B7280 muted, #DC2626 red.

export type PhotoVariant = 'pallet' | 'dock' | 'label' | 'wrap' | 'damage';

const MOTIFS: Record<PhotoVariant, string> = {
  pallet: `
    <g fill='#E5E7EB'>
      <rect x='72' y='58' width='176' height='36' rx='3'/>
      <rect x='72' y='100' width='176' height='36' rx='3'/>
    </g>
    <rect x='64' y='142' width='192' height='16' rx='2' fill='#6B7280'/>
    <g stroke='#2E75B6' stroke-width='5'><path d='M112 54v88M208 54v88'/></g>`,
  dock: `
    <rect x='68' y='38' width='184' height='120' rx='4' fill='#16202D' stroke='#2E75B6' stroke-width='3'/>
    <g fill='#E5E7EB'>
      <rect x='94' y='90' width='58' height='62' rx='2'/>
      <rect x='166' y='104' width='58' height='48' rx='2'/>
    </g>
    <path d='M46 162h228l-16 12H62z' fill='#6B7280'/>`,
  label: `
    <rect x='78' y='42' width='164' height='118' rx='4' fill='#E5E7EB'/>
    <rect x='94' y='58' width='96' height='9' rx='2' fill='#6B7280'/>
    <g fill='#1F2A3A'>
      <rect x='96' y='80' width='5' height='44'/><rect x='109' y='80' width='9' height='44'/>
      <rect x='126' y='80' width='5' height='44'/><rect x='139' y='80' width='10' height='44'/>
      <rect x='157' y='80' width='5' height='44'/><rect x='170' y='80' width='8' height='44'/>
      <rect x='186' y='80' width='5' height='44'/><rect x='199' y='80' width='10' height='44'/>
    </g>
    <rect x='94' y='136' width='134' height='9' rx='2' fill='#2E75B6'/>`,
  wrap: `
    <rect x='94' y='50' width='132' height='98' rx='6' fill='#E5E7EB' opacity='0.85'/>
    <g stroke='#2E75B6' stroke-width='4' opacity='0.8'>
      <path d='M94 76h132M94 100h132M94 124h132'/>
    </g>
    <rect x='84' y='148' width='152' height='14' rx='2' fill='#6B7280'/>`,
  damage: `
    <g transform='rotate(-8 160 108)'>
      <rect x='92' y='68' width='138' height='74' rx='3' fill='#E5E7EB'/>
      <g stroke='#6B7280' stroke-width='4'><path d='M122 68l16 74M180 68l-14 74'/></g>
    </g>
    <rect x='84' y='148' width='152' height='14' rx='2' fill='#6B7280'/>
    <circle cx='244' cy='58' r='17' fill='#DC2626'/>
    <g stroke='#FFFFFF' stroke-width='4' stroke-linecap='round'><path d='M244 49v10'/></g>
    <circle cx='244' cy='66' r='2.5' fill='#FFFFFF'/>`,
};

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Only the characters that are actually illegal or ambiguous inside a URI are
// percent-encoded; full encodeURIComponent would roughly double the payload and
// push these past the ~1.5 KB budget the seed asserts on. Attribute values use
// single quotes throughout so `"` never needs escaping. `%` must go first.
function toDataUri(svg: string): string {
  const encoded = svg
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/%/g, '%25')
    .replace(/#/g, '%23')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/ /g, '%20');
  return `data:image/svg+xml;utf8,${encoded}`;
}

/** A ~320x220 "warehouse photo" tile stamped with the order number and a caption. */
export function photoDataUri(orderNumber: string, caption: string, variant: PhotoVariant): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='320' height='220' viewBox='0 0 320 220'>
    <rect width='320' height='220' fill='#1F2A3A'/>
    <rect y='178' width='320' height='42' fill='#16202D'/>
    ${MOTIFS[variant]}
    <g font-family='system-ui,sans-serif'>
      <text x='14' y='26' font-size='13' font-weight='700' fill='#E5E7EB'>${escapeXml(orderNumber)}</text>
      <text x='14' y='204' font-size='11' fill='#6B7280'>${escapeXml(caption)}</text>
    </g>
  </svg>`;
  return toDataUri(svg);
}
