export interface AicteStudent {
  id: string;
  name: string;
  email: string;
  role: string;
  usn?: string;
  department?: string;
  graduationYear?: number;
}

export interface AicteLedgerEntry {
  id: string;
  eventId: string;
  eventTitle: string;
  clubName: string;
  category: string;
  points: number;
  awardedAt: string;
  verificationHash: string;
}

export interface AicteLedgerSnapshot {
  student: AicteStudent;
  totalPoints: number;
  targetPoints: number;
  cleared: boolean;
  entries: AicteLedgerEntry[];
}

export interface CounselorStudent {
  student: AicteStudent;
  totalPoints: number;
  targetPoints: number;
  cleared: boolean;
}

export interface TranscriptSnapshot {
  hash: string;
  issuedAt: string;
  ledger: AicteLedgerSnapshot;
}

export interface PublicTranscriptVerification {
  hash: string;
  issuedAt: string;
  studentName: string;
  maskedUsn: string;
  totalPoints: number;
  targetPoints: number;
}

export function formatAwardDate(value: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

export function clampProgress(points: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((points / target) * 100)));
}
