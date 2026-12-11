import type { Meta, StoryObj } from "@storybook/react";

import { AictePortfolio } from "./aicte-portfolio";
import type { AicteLedgerSnapshot } from "./aicte-types";

const snapshot: AicteLedgerSnapshot = {
  student: {
    id: "student-1",
    name: "Ananya Sharma",
    email: "ananya.sharma@rvce.edu.in",
    role: "student",
    usn: "1RV23CS012",
    department: "Computer Science and Engineering",
    graduationYear: 2027,
  },
  totalPoints: 68,
  targetPoints: 100,
  cleared: false,
  entries: [
    {
      id: "entry-1",
      eventId: "event-1",
      eventTitle: "Open Source Contribution Sprint",
      clubName: "Coding Club RVCE",
      category: "Technical",
      points: 20,
      awardedAt: "2026-11-14T09:00:00Z",
      verificationHash: "verified-ledger-entry-1",
    },
    {
      id: "entry-2",
      eventId: "event-2",
      eventTitle: "Rural Digital Literacy Drive",
      clubName: "Rotaract Club RVCE",
      category: "Community service",
      points: 18,
      awardedAt: "2026-10-10T09:00:00Z",
      verificationHash: "verified-ledger-entry-2",
    },
    {
      id: "entry-3",
      eventId: "event-3",
      eventTitle: "Women in Engineering Forum",
      clubName: "IEEE RVCE",
      category: "Leadership",
      points: 15,
      awardedAt: "2026-09-18T09:00:00Z",
      verificationHash: "verified-ledger-entry-3",
    },
    {
      id: "entry-4",
      eventId: "event-4",
      eventTitle: "Campus Clean-up Day",
      clubName: "Green Club",
      category: "Environment",
      points: 15,
      awardedAt: "2026-08-24T09:00:00Z",
      verificationHash: "verified-ledger-entry-4",
    },
  ],
};

const meta: Meta<typeof AictePortfolio> = {
  title: "AICTE/Student Portfolio",
  component: AictePortfolio,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof AictePortfolio>;

export const VerifiedPoints: Story = { args: { snapshot } };

export const RequirementReached: Story = {
  args: { snapshot: { ...snapshot, totalPoints: 100, cleared: true } },
};

export const NoAwardsYet: Story = {
  args: {
    snapshot: { ...snapshot, totalPoints: 0, entries: [], cleared: false },
  },
};
