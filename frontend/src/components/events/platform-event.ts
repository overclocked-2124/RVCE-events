/** Public event shape returned by the platform BFF. */
export interface PlatformEvent {
  id: string;
  clubId: string;
  clubName: string;
  clubSlug?: string | null;
  slug: string;
  title: string;
  description: string;
  coverImageUrl?: string | null;
  category: string;
  tags: string[];
  venueName: string;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  capacity: number;
  registeredCount: number;
  waitlistEnabled: boolean;
  isPaid: boolean;
  feeAmount: number;
  upiId?: string | null;
  upiQrImageUrl?: string | null;
  aicteEligible: boolean;
  aictePoints: number;
  aicteCategory?: string | null;
  attendanceRequired: boolean;
  formSchema: RegistrationField[];
  agenda?: import("./event-agenda").AgendaSession[];
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
  registrationClosed: boolean;
}

export interface RegistrationField {
  id: string;
  label: string;
  type: "shortText" | "longText" | "select" | "radio" | "checkbox" | "file";
  required: boolean;
  options?: string[];
  profileKey?: "name" | "usn" | "email" | "department" | "phone";
}

export interface PlatformTicket {
  id: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  startTime: string;
  endTime: string;
  venueName: string;
  status: "CONFIRMED" | "WAITLISTED" | "CANCELLED";
  paymentStatus: "FREE" | "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";
  ticketCode?: string;
  registeredAt: string;
  checkedInAt?: string;
  studentName?: string;
  usn?: string;
  email?: string;
  formResponses?: Record<string, unknown>;
  paymentScreenshotUrl?: string;
  utr?: string;
}

export function eventIsRegistrationOpen(event: PlatformEvent): boolean {
  return (
    event.status === "PUBLISHED" &&
    !event.registrationClosed &&
    Date.parse(event.registrationDeadline) > Date.now() &&
    (event.registeredCount < event.capacity || event.waitlistEnabled)
  );
}

export function eventDateLabel(
  value: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    ...options,
  }).format(new Date(value));
}

export function eventTimeLabel(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

/** Formats the campus calendar dates covered by an event. */
export function eventDateRangeLabel(startTime: string, endTime: string): string {
  const first = eventDateLabel(startTime);
  const last = eventDateLabel(endTime);
  return first === last ? first : `${first} – ${last}`;
}
