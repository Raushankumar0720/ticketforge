import QRCode from 'qrcode';

export async function downloadTicketPng(params: {
  bookingId: string;
  eventTitle: string;
  tierName: string;
  buyerName: string;
  qrPayload: string;
}) {
  const qrDataUrl = await QRCode.toDataURL(params.qrPayload, {
    width: 260,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });

  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 560;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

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

  const link = document.createElement('a');
  link.download = `ticket-${params.bookingId.slice(0, 8)}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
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
