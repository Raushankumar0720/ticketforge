import { Worker, Job } from 'bullmq';
import nodemailer, { type Transporter } from 'nodemailer';
import QRCode from 'qrcode';
import { redis } from '../config/redis';
import { BroadcastEmailJob, EMAIL_QUEUE, TicketEmailJob, WaitlistEmailJob } from '../config/queue';
import { logger } from '../config/logger';

let cachedTransporter: Transporter | null = null;

async function getTransporter(): Promise<Transporter | null> {
  if (cachedTransporter) return cachedTransporter;

  if (
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS &&
    !process.env.SMTP_PASS.includes('your_16_char')
  ) {
    cachedTransporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    return cachedTransporter;
  }

  try {
    const testAccount = await nodemailer.createTestAccount();
    cachedTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    logger.info({ user: testAccount.user }, 'Initialized Nodemailer Ethereal test account');
    return cachedTransporter;
  } catch {
    logger.warn('Ethereal unavailable (offline); using console transport for ticket emails');
    return null;
  }
}

export function startEmailWorker() {
  const worker = new Worker<TicketEmailJob | BroadcastEmailJob | WaitlistEmailJob>(
    EMAIL_QUEUE,
    async (job: Job<TicketEmailJob | BroadcastEmailJob | WaitlistEmailJob>) => {
      if (job.name === 'send-waitlist') {
        const { to, buyerName, eventTitle, tierName, eventSlug } = job.data as WaitlistEmailJob;
        const transporter = await getTransporter();
        if (!transporter || !to.includes('@')) {
          logger.info({ to, eventTitle, tierName, eventSlug }, '📧 [Console Waitlist Alert] Spot opened');
          return { deliveredVia: 'console' };
        }
        const fromAddress = process.env.SMTP_USER
          ? `"TicketForge" <${process.env.SMTP_USER}>`
          : '"TicketForge" <tickets@ticketforge.local>';
        const link = `${process.env.FRONTEND_URL || 'http://localhost:5173'}/e/${eventSlug}?waitlist=true`;
        await transporter.sendMail({
          from: fromAddress,
          to,
          subject: `A spot opened for ${eventTitle} (${tierName})!`,
          text: `Hi ${buyerName},\n\nGood news! A ticket spot just opened up for ${eventTitle} — ${tierName}.\n\nBook now before it sells out: ${link}`,
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin-top:0;color:#4f46e5;">Spot Available — ${eventTitle}</h2>
              <p>Hi <strong>${buyerName}</strong>,</p>
              <p>A ticket just became available for <strong>${tierName}</strong>.</p>
              <p><a href="${link}" style="display:inline-block;background:#7c3aed;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;">Book Ticket Now</a></p>
            </div>
          `,
        });
        return { deliveredVia: 'smtp', to };
      }

      if (job.name === 'send-broadcast') {
        const { to, buyerName, eventTitle, subject, message } = job.data as BroadcastEmailJob;
        const transporter = await getTransporter();
        if (!transporter || !to.includes('@')) {
          logger.info({ to, eventTitle, subject }, '📧 [Console Broadcast] Event update');
          return { deliveredVia: 'console' };
        }
        const fromAddress = process.env.SMTP_USER
          ? `"TicketForge" <${process.env.SMTP_USER}>`
          : '"TicketForge" <tickets@ticketforge.local>';
        await transporter.sendMail({
          from: fromAddress,
          to,
          subject: `[${eventTitle}] ${subject}`,
          text: `Hi ${buyerName},\n\n${message}\n\n— ${eventTitle} Team via TicketForge`,
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
              <h2 style="margin-top:0;color:#4f46e5;">${eventTitle} — Update</h2>
              <p>Hi <strong>${buyerName}</strong>,</p>
              <p style="white-space:pre-line;color:#334155;font-size:14px;">${message.replace(/</g, '&lt;')}</p>
              <p style="font-size:12px;color:#64748b;margin-top:16px;">Sent by the event organizer via TicketForge.</p>
            </div>
          `,
        });
        return { deliveredVia: 'smtp', to };
      }

      const { bookingId, buyerName, buyerContact, eventTitle, ticketName, quantity = 1, amount, qrPayload } =
        job.data as TicketEmailJob;

      const transporter = await getTransporter();
      if (!transporter || !buyerContact.includes('@')) {
        logger.info(
          { bookingId, buyerContact, eventTitle, ticketName, quantity, amount, qrPayload },
          '📧 [Console Ticket Delivery] Ticket confirmed',
        );
        return { deliveredVia: 'console' };
      }

      const fromAddress = process.env.SMTP_USER
        ? `"TicketForge" <${process.env.SMTP_USER}>`
        : '"TicketForge" <tickets@ticketforge.local>';

      let qrPngBuffer: Buffer | null = null;
      try {
        qrPngBuffer = await QRCode.toBuffer(qrPayload, {
          width: 260,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
      } catch {
        qrPngBuffer = null;
      }

      const info = await transporter.sendMail({
        from: fromAddress,
        to: buyerContact,
        subject: `Your Ticket for ${eventTitle} (${ticketName} x${quantity})`,
        text: `Hi ${buyerName},\n\nYour booking (${bookingId}) for ${eventTitle} - ${ticketName} (Quantity: ${quantity}, Total: ₹${amount}) is confirmed!\n\nOffline QR Token:\n${qrPayload}\n\nShow this QR at the gate.`,
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;">
            <h2 style="margin-top:0;color:#4f46e5;">TicketForge — Ticket Confirmed</h2>
            <p>Hi <strong>${buyerName}</strong>,</p>
            <p>Your booking for <strong>${eventTitle}</strong> is confirmed:</p>
            <ul style="padding-left:18px;color:#334155;font-size:14px;">
              <li><strong>Tier:</strong> ${ticketName}</li>
              <li><strong>Quantity:</strong> ${quantity} ticket${quantity > 1 ? 's' : ''}</li>
              <li><strong>Total Paid:</strong> ₹${amount}</li>
              <li><strong>Booking ID:</strong> <code>${bookingId}</code></li>
            </ul>
            ${
              qrPngBuffer
                ? `<div style="text-align:center;margin:16px 0;"><img src="cid:ticketforge-qr" alt="Gate QR Pass" style="width:200px;height:200px;border-radius:10px;border:1px solid #e2e8f0;" /></div>`
                : ''
            }
            <div style="background:#f8fafc;padding:12px;border-radius:8px;word-break:break-all;font-family:monospace;font-size:12px;margin-top:12px;">
              ${qrPayload}
            </div>
            <p style="font-size:12px;color:#64748b;margin-top:16px;">Show your QR code or token at the event gate.</p>
          </div>
        `,
        ...(qrPngBuffer
          ? {
              attachments: [
                {
                  filename: `ticket-${bookingId.slice(0, 8)}.png`,
                  content: qrPngBuffer,
                  cid: 'ticketforge-qr',
                },
              ],
            }
          : {}),
      });

      const previewUrl = nodemailer.getTestMessageUrl(info);
      logger.info(
        {
          bookingId,
          to: buyerContact,
          messageId: info.messageId,
          accepted: info.accepted,
          rejected: info.rejected,
          response: info.response,
          previewUrl,
        },
        'Sent ticket confirmation email',
      );
      return { deliveredVia: 'email', previewUrl };
    },
    {
      connection: redis,
      concurrency: 2,
      drainDelay: 30,
      stalledInterval: 120000,
    },
  );

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, 'Email worker job failed');
  });

  return worker;
}
