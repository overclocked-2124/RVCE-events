import type { Meta, StoryObj } from "@storybook/react";
import { ScannerPortal, type ScannerSnapshot } from "./scanner-portal";

const snapshot: ScannerSnapshot = {
  eventTitle: "RVCE Tech Summit",
  checkedIn: 48,
  total: 120,
  attendees: [
    { id: "registration-1", studentName: "Aarav Rao", usn: "1RV24CS001" },
    {
      id: "registration-2",
      studentName: "Mira Nair",
      usn: "1RV24EC014",
      checkedInAt: "2026-12-11T09:42:00Z",
    },
  ],
};

const meta = {
  title: "Scanner/Volunteer portal",
  component: ScannerPortal,
  parameters: { layout: "fullscreen", backgrounds: { default: "paper" } },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ScannerPortal>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SignIn: Story = { args: { initialSnapshot: null } };
export const EventWorkspace: Story = { args: { initialSnapshot: snapshot } };
