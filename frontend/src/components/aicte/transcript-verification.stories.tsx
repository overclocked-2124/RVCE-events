import type { Meta, StoryObj } from "@storybook/react";

import { TranscriptVerification } from "./transcript-verification";

const meta: Meta<typeof TranscriptVerification> = {
  title: "AICTE/Transcript Verification",
  component: TranscriptVerification,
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
type Story = StoryObj<typeof TranscriptVerification>;

export const Verified: Story = {
  args: {
    status: "verified",
    verification: {
      hash: "sha256:9c7ef83f4b127e89d4bc8ef17ccdbbc190cbaa12",
      issuedAt: "2026-12-11T10:20:00Z",
      studentName: "Ananya Sharma",
      maskedUsn: "1RV23****12",
      totalPoints: 68,
      targetPoints: 100,
    },
  },
};

export const NotFound: Story = { args: { status: "not_found" } };

export const ServiceUnavailable: Story = { args: { status: "error" } };
