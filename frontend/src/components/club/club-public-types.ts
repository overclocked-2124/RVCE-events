export interface PublicClub {
  slug: string;
  name: string;
  shortDescription: string;
  websiteUrl?: string | null;
}

export interface PublicClubEvent {
  slug: string;
  title: string;
  description: string;
  coverImageUrl?: string | null;
  category: string;
  tags: string[];
  venueName: string;
  startTime: string;
  endTime: string;
  upcoming: boolean;
  capacity: number;
  registeredCount: number;
  isPaid: boolean;
  feeAmount: number;
  aicteEligible: boolean;
  aictePoints: number;
}

export interface PublicClubDetail extends PublicClub {
  events: PublicClubEvent[];
}

export interface EditableClubProfile extends PublicClub {
  shortDescription: string;
}
