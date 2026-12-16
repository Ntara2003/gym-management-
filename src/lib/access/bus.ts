export interface ScanPopupPayload {
  eventId: number;
  deviceId: number;
  deviceName: string;
  deviceSerial: string;
  memberId: number | null;
  biometricUserId: number | null;
  fullName: string | null;
  hasPhoto: boolean;
  photoUrl: string | null;
  initials: string;
  occurredAt: string;
  result: "allowed" | "denied";
  reason: string;
  reasonMessage: string;
  paymentStatus: "PAID" | "EXPIRING" | "OVERDUE" | "FROZEN" | "CANCELLED" | "UNKNOWN";
  planName: string | null;
  validUntil: string | null;
  daysLeft: number | null;
  amountDueCents: number;
  inGymTodayCount: number;
  overrideByName?: string | null;
  overrideReason?: string | null;
}

type Subscriber = (payload: ScanPopupPayload) => void;

const globalForAccessBus = globalThis as typeof globalThis & {
  __btgScanSubscribers?: Set<Subscriber>;
};

const subscribers = globalForAccessBus.__btgScanSubscribers ?? new Set<Subscriber>();
globalForAccessBus.__btgScanSubscribers = subscribers;

export function subscribeToScanEvents(fn: Subscriber): () => void {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}

export function publishScanEvent(payload: ScanPopupPayload): void {
  for (const fn of subscribers) {
    try {
      fn(payload);
    } catch {
      // Ignore broken subscriber listeners during cleanup
    }
  }
}