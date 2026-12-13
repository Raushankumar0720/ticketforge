import 'dotenv/config';
import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const API_URL = process.env.API_URL || 'http://localhost:3000';
const CONCURRENCY = Number(process.env.CONCURRENCY || 50);
const CAP = Number(process.env.CAP || 5);

async function ensureTicketType(explicitId?: string) {
  if (explicitId) {
    const existing = await prisma.ticketType.findUnique({ where: { id: explicitId } });
    if (!existing) throw new Error(`TicketType ${explicitId} not found`);
    return existing;
  }

  const org = await prisma.organization.create({
    data: { name: 'Stress Test Fest', accountType: 'activity_fund', kycStatus: 'verified' },
  });

  const now = new Date();
  const future = new Date(now.getTime() + 7 * 24 * 3600 * 1000);

  const event = await prisma.event.create({
    data: {
      orgId: org.id,
      title: 'Concurrency Stress Event',
      slug: `stress-${crypto.randomBytes(4).toString('hex')}`,
      venue: 'Main Audi',
      eventDate: future,
      status: 'live',
      ticketTypes: {
        create: {
          name: 'Limited Pass',
          price: 199,
          quantityCap: CAP,
          saleStart: new Date(now.getTime() - 3600 * 1000),
          saleEnd: future,
        },
      },
    },
    include: { ticketTypes: true },
  });

  return event.ticketTypes[0];
}

async function main() {
  const ticketType = await ensureTicketType(process.argv[2]);
  console.log(`\n🚀 Firing ${CONCURRENCY} concurrent POST /api/bookings for ticketType=${ticketType.id} (cap=${ticketType.quantityCap}, LOCK_MODE=${process.env.LOCK_MODE || 'on'})`);

  const requests = Array.from({ length: CONCURRENCY }, (_, i) => {
    const key = `stress-${Date.now()}-${i}-${crypto.randomBytes(4).toString('hex')}`;
    return fetch(`${API_URL}/api/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': key,
      },
      body: JSON.stringify({
        ticketTypeId: ticketType.id,
        buyerName: `Tester ${i + 1}`,
        buyerContact: `99999000${String(i).padStart(2, '0')}`,
        quantity: 1,
      }),
    }).then(async (res) => ({
      status: res.status,
      body: await res.json().catch(() => ({})),
    }));
  });

  const results = await Promise.all(requests);
  const statusCounts = results.reduce<Record<number, number>>((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  const [totalCreated, confirmedCount, pendingCount] = await Promise.all([
    prisma.booking.count({ where: { ticketTypeId: ticketType.id } }),
    prisma.booking.count({ where: { ticketTypeId: ticketType.id, status: 'confirmed' } }),
    prisma.booking.count({ where: { ticketTypeId: ticketType.id, status: 'pending' } }),
  ]);

  const activeBookings = confirmedCount + pendingCount;
  const capViolations = Math.max(0, activeBookings - ticketType.quantityCap);

  console.log('\n--- Stress Test Report ---');
  console.log('HTTP status counts:', statusCounts);
  console.log(`Total bookings in DB : ${totalCreated}`);
  console.log(`Confirmed            : ${confirmedCount}`);
  console.log(`Pending              : ${pendingCount}`);
  console.log(`Ticket capacity cap  : ${ticketType.quantityCap}`);
  console.log(`Cap violations       : ${capViolations}`);
  console.log(capViolations === 0 ? '✅ PASS: Zero cap violations!' : '❌ FAIL: Overselling detected!');

  await prisma.$disconnect();
  process.exit(capViolations > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
