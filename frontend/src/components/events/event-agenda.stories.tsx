import type { Meta, StoryObj } from "@storybook/react";
import { EventAgenda } from "./event-agenda";
const meta = {
  title: "Events/Event agenda",
  component: EventAgenda,
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] p-8 text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventAgenda>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MultiDay: Story = {
  args: {
    sessions: [
      {
        id: "s1",
        title: "Opening keynote",
        startTime: "2027-02-18T09:00:00+05:30",
        endTime: "2027-02-18T10:00:00+05:30",
        venueName: "Main auditorium",
        description: "Welcome and opening remarks.",
      },
      {
        id: "s2",
        title: "Design track",
        startTime: "2027-02-18T10:30:00+05:30",
        endTime: "2027-02-18T11:30:00+05:30",
      },
      {
        id: "s3",
        title: "Build track",
        startTime: "2027-02-18T10:30:00+05:30",
        endTime: "2027-02-18T11:30:00+05:30",
        venueName: "Lab 2",
      },
      {
        id: "s4",
        title: "Project showcase",
        startTime: "2027-02-19T13:00:00+05:30",
        endTime: "2027-02-19T15:00:00+05:30",
      },
    ],
  },
};
export const Empty: Story = { args: { sessions: [] } };
