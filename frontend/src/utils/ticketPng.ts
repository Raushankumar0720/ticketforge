import QRCode from 'qrcode';

interface TicketPassParams {
  bookingId: string;
  eventTitle: string;
  tierName: string;
  buyerName: string;
  qrPayload: string;
}

async function renderTicketCanvas(params: TicketPassParams): Promise<HTMLCanvasElement | null> {
  const qrDataUrl = await QRCode.toDataURL(params.qrPayload, {
    width: 260,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Background card
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top accent bar
  ctx.fillStyle = '#6366f1';
  ctx.fillRect(0, 0, canvas.width, 10);

  // Header
  ctx.fillStyle = '#818cf8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('TICKETFORGE PASS', 28, 44);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(params.eventTitle.slice(0, 30), 28, 78);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px sans-serif';
  ctx.fillText(`${params.tierName}  ·  ${params.buyerName}`, 28, 106);

  // QR white box
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(70, 134, 300, 300, 16);
  ctx.fill();

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = qrDataUrl;
  });
  ctx.drawImage(img, 90, 154, 260, 260);

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '12px monospace';
  ctx.fillText(`ID: ${params.bookingId}`, 28, 480);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Offline-Verifiable Gate Ticket', 28, 512);

  return canvas;
}

export async function downloadTicketPng(params: TicketPassParams) {
  const canvas = await renderTicketCanvas(params);
  if (!canvas) return;
  const link = document.createElement('a');
  link.download = `ticket-${params.bookingId.slice(0, 8)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export async function downloadTicketPdf(params: TicketPassParams) {
  const canvas = await renderTicketCanvas(params);
  if (!canvas) return;

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const b64 = jpegDataUrl.split(',')[1];
  const binStr = atob(b64);
  const imgBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i += 1) imgBytes[i] = binStr.charCodeAt(i);

  const w = canvas.width;
  const h = canvas.height;
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let len = 0;
  const push = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    len += b.length;
  };

  push('%PDF-1.4\n');
  offsets[1] = len;
  push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  offsets[2] = len;
  push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');
  offsets[3] = len;
  push(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
  offsets[4] = len;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
  chunks.push(imgBytes);
  len += imgBytes.length;
  push('\nendstream\nendobj\n');
  const contentStream = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  offsets[5] = len;
  push(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`);

  const xrefPos = len;
  push('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i += 1) {
    push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const blob = new Blob(chunks as BlobPart[], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.download = `ticket-${params.bookingId.slice(0, 8)}.pdf`;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadEventPosterPng(params: {
  eventTitle: string;
  venue: string;
  eventDate: string;
  shareUrl: string;
  slug: string;
}) {
  const qrDataUrl = await QRCode.toDataURL(params.shareUrl, {
    width: 280,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = 500;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#6366f1';
  ctx.fillRect(0, 0, canvas.width, 12);

  ctx.fillStyle = '#818cf8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('SCAN TO BOOK TICKETS · TICKETFORGE', 36, 52);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(params.eventTitle.slice(0, 28), 36, 94);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px sans-serif';
  ctx.fillText(`${params.venue} · ${new Date(params.eventDate).toLocaleDateString()}`, 36, 124);

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(90, 160, 320, 320, 20);
  ctx.fill();

  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = qrDataUrl;
  });
  ctx.drawImage(img, 110, 180, 280, 280);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('Instant QR Pass · Zero Gate Hassle', 36, 535);

  ctx.fillStyle = '#64748b';
  ctx.font = '12px monospace';
  ctx.fillText(params.shareUrl.slice(0, 56), 36, 570);

  const link = document.createElement('a');
  link.download = `${params.slug}-qr-poster.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
