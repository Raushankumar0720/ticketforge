import { get, set } from 'idb-keyval';

export interface ManifestAttendee {
  bookingId: string;
  qrPayload: string;
  buyerName: string;
  buyerContact: string;
  ticketTypeName: string;
  quantity?: number;
  checkedInCount?: number;
  alreadyCheckedIn: boolean;
  firstScannedAt: string | null;
}

export interface UsedEntry {
  count: number;
  lastAt: string;
}

export type UsedRecord = Record<string, UsedEntry | string>;

export interface OfflineScan {
  bookingId: string;
  scannedAt: string;
  gateLabel: string;
}

const manifestKey = (eventId: string) => `tf_manifest_${eventId}`;
const usedKey = (eventId: string) => `tf_used_${eventId}`;
const queueKey = (eventId: string) => `tf_scan_queue_${eventId}`;

function getEntryCount(entry: UsedEntry | string | undefined, totalQty: number): number {
  if (!entry) return 0;
  if (typeof entry === 'string') return totalQty;
  return entry.count ?? 0;
}

function getEntryLastAt(entry: UsedEntry | string | undefined): string | null {
  if (!entry) return null;
  return typeof entry === 'string' ? entry : entry.lastAt;
}

export async function saveManifest(eventId: string, attendees: ManifestAttendee[]) {
  await set(manifestKey(eventId), attendees);
  const existingUsed: UsedRecord = (await get(usedKey(eventId))) || {};
  for (const a of attendees) {
    const serverCount = a.checkedInCount ?? (a.alreadyCheckedIn ? (a.quantity ?? 1) : 0);
    const localCount = getEntryCount(existingUsed[a.bookingId], a.quantity ?? 1);
    if (serverCount > localCount) {
      existingUsed[a.bookingId] = {
        count: serverCount,
        lastAt: a.firstScannedAt || new Date().toISOString(),
      };
    }
  }
  await set(usedKey(eventId), existingUsed);
}

export async function loadManifest(eventId: string): Promise<ManifestAttendee[]> {
  return (await get(manifestKey(eventId))) || [];
}

export async function getUsedMap(eventId: string): Promise<UsedRecord> {
  return (await get(usedKey(eventId))) || {};
}

export async function getTotalCheckedInCount(eventId: string): Promise<number> {
  const [manifest, used] = await Promise.all([loadManifest(eventId), getUsedMap(eventId)]);
  if (manifest.length === 0) return Object.keys(used).length;
  return manifest.filter((a) => getEntryCount(used[a.bookingId], a.quantity ?? 1) > 0).length;
}

export async function getPendingScans(eventId: string): Promise<OfflineScan[]> {
  return (await get(queueKey(eventId))) || [];
}

export async function clearPendingScans(eventId: string) {
  await set(queueKey(eventId), []);
}

export function playAlarmBeep(isError: boolean) {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isError ? 'sawtooth' : 'sine';
    osc.frequency.value = isError ? 220 : 880;
    gain.gain.value = 0.25;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (isError ? 0.45 : 0.15));
  } catch {
    // Ignore if audio context blocked
  }
}

export function decodeQrTokenUnsafe(token: string): { bookingId: string; eventId: string; quantity?: number; exp: number } | null {
  try {
    const [data] = token.trim().split('.');
    if (!data) return null;
    const padded = data.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((data.length + 3) % 4);
    const json = atob(padded);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

async function recordAdmission(
  eventId: string,
  attendee: ManifestAttendee,
  gateLabel: string,
  playSound: boolean,
  fallbackQty?: number,
  allowedTier?: string,
): Promise<{
  status: 'admitted' | 'duplicate' | 'invalid';
  message: string;
  attendee: ManifestAttendee;
}> {
  if (allowedTier && attendee.ticketTypeName !== allowedTier) {
    if (playSound) playAlarmBeep(true);
    return {
      status: 'invalid',
      message: `WRONG ZONE — Pass is "${attendee.ticketTypeName}", this gate only allows "${allowedTier}"`,
      attendee,
    };
  }

  const totalQty = attendee.quantity ?? fallbackQty ?? 1;
  const used = await getUsedMap(eventId);
  const prevCount = getEntryCount(used[attendee.bookingId], totalQty);
  const lastAt = getEntryLastAt(used[attendee.bookingId]);

  if (prevCount >= totalQty) {
    if (playSound) playAlarmBeep(true);
    return {
      status: 'duplicate',
      message: `ALL ${totalQty} TICKET${totalQty > 1 ? 'S' : ''} ALREADY USED (last at ${
        lastAt ? new Date(lastAt).toLocaleTimeString() : 'earlier'
      })`,
      attendee,
    };
  }

  const nextCount = prevCount + 1;
  const nowIso = new Date().toISOString();
  used[attendee.bookingId] = { count: nextCount, lastAt: nowIso };
  await set(usedKey(eventId), used);

  const pending = await getPendingScans(eventId);
  pending.push({ bookingId: attendee.bookingId, scannedAt: nowIso, gateLabel });
  await set(queueKey(eventId), pending);

  if (playSound) playAlarmBeep(false);
  return {
    status: 'admitted',
    message:
      totalQty > 1
        ? `ADMITTED (${nextCount} of ${totalQty}) — ${attendee.buyerName} (${attendee.ticketTypeName})`
        : `ADMITTED — ${attendee.buyerName} (${attendee.ticketTypeName})`,
    attendee,
  };
}

export async function searchManifest(
  eventId: string,
  query: string,
): Promise<Array<ManifestAttendee & { checkedInAt: string | null; admittedCount: number; totalQty: number }>> {
  const q = query.trim().toLowerCase();
  if (!eventId || q.length < 2) return [];
  const [manifest, used] = await Promise.all([loadManifest(eventId), getUsedMap(eventId)]);
  return manifest
    .filter(
      (a) =>
        a.buyerName.toLowerCase().includes(q) ||
        a.buyerContact.toLowerCase().includes(q) ||
        a.bookingId.toLowerCase().includes(q) ||
        a.ticketTypeName.toLowerCase().includes(q),
    )
    .slice(0, 12)
    .map((a) => {
      const totalQty = a.quantity ?? 1;
      const entry = used[a.bookingId];
      return {
        ...a,
        checkedInAt: getEntryLastAt(entry),
        admittedCount: getEntryCount(entry, totalQty),
        totalQty,
      };
    });
}

export async function admitAttendeeOffline(
  eventId: string,
  attendee: ManifestAttendee,
  gateLabel: string,
  playSound = true,
  allowedTier?: string,
) {
  return recordAdmission(eventId, attendee, gateLabel, playSound, attendee.quantity, allowedTier);
}

export async function scanTicketOffline(
  eventId: string,
  qrToken: string,
  gateLabel: string,
  playSound = true,
  allowedTier?: string,
): Promise<{
  status: 'admitted' | 'duplicate' | 'invalid';
  message: string;
  attendee?: ManifestAttendee;
}> {
  const decoded = decodeQrTokenUnsafe(qrToken);
  if (!decoded || !decoded.bookingId) {
    if (playSound) playAlarmBeep(true);
    return { status: 'invalid', message: 'FAKE / MALFORMED QR CODE' };
  }

  if (decoded.exp && Math.floor(Date.now() / 1000) > decoded.exp) {
    if (playSound) playAlarmBeep(true);
    return { status: 'invalid', message: 'EXPIRED TICKET' };
  }

  const manifest = await loadManifest(eventId);
  const attendee = manifest.find((a) => a.bookingId === decoded.bookingId && a.qrPayload === qrToken.trim());

  if (!attendee) {
    if (playSound) playAlarmBeep(true);
    return { status: 'invalid', message: 'SIGNATURE MISMATCH OR NOT IN EVENT MANIFEST' };
  }

  return recordAdmission(eventId, attendee, gateLabel, playSound, decoded.quantity, allowedTier);
}
