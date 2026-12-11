import type { Meta, StoryObj } from "@storybook/react";
import {
  StudentFeedbackPage,
  type FeedbackStatus,
} from "./student-feedback-page";

const sampleStatus: FeedbackStatus = {
  eventId: "event-campus-sprint",
  eventTitle: "Campus AI Sprint",
  canSubmit: true,
  submitted: false,
};

function requestFor(status: FeedbackStatus) {
  return async <T,>(action: string): Promise<T> => {
    if (action === "feedback-status") return status as T;
    return {} as T;
  };
}

const meta = {
  title: "Feedback/Student feedback page",
  component: StudentFeedbackPage,
  args: { eventId: sampleStatus.eventId, request: requestFor(sampleStatus) },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StudentFeedbackPage>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ReadyToSubmit: Story = {};
export const AlreadySubmitted: Story = {
  args: {
    request: requestFor({
      ...sampleStatus,
      canSubmit: false,
      submitted: true,
      rating: 4,
    }),
  },
};
export const AttendanceRequired: Story = {
  args: {
    request: requestFor({
      ...sampleStatus,
      canSubmit: false,
      submitted: false,
      unavailableReason: "ATTENDANCE_REQUIRED",
    }),
  },
};
