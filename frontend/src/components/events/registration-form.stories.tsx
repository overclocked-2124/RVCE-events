import type { Meta, StoryObj } from "@storybook/react";
import { RegistrationForm } from "./registration-form";
import type { PlatformEvent } from "./platform-event";

const event: PlatformEvent = {
  id: "event-campus-sprint",
  clubId: "coding-club",
  clubName: "Coding Club RVCE",
  slug: "campus-ai-sprint",
  title: "Campus AI Sprint",
  description: "A day to make useful things with AI.",
  category: "Hackathon",
  tags: [],
  venueName: "Main Auditorium",
  startTime: "2027-01-18T03:30:00.000Z",
  endTime: "2027-01-18T12:30:00.000Z",
  registrationDeadline: "2027-01-16T18:30:00.000Z",
  capacity: 100,
  registeredCount: 24,
  waitlistEnabled: false,
  isPaid: false,
  feeAmount: 0,
  aicteEligible: true,
  aictePoints: 10,
  attendanceRequired: true,
  formSchema: [
    { id: "team-name", label: "Team name", type: "shortText", required: true },
  ],
  status: "PUBLISHED",
  registrationClosed: false,
};

const meta = {
  title: "Events/RegistrationForm",
  component: RegistrationForm,
  args: { event, session: null },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] p-6 text-[var(--foreground)] sm:p-12">
        <div className="mx-auto max-w-3xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof RegistrationForm>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SignInRequired: Story = {};
