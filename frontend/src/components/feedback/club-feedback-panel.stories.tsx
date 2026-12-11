import type { Meta, StoryObj } from "@storybook/react";
import { ClubFeedbackPanel, type ClubFeedback } from "./club-feedback-panel";

const sample: ClubFeedback = {
  eventId: "event-campus-sprint",
  responseCount: 2,
  averageRating: 4.5,
  responses: [
    {
      rating: 5,
      comment:
        "The mentor sessions were useful. More time for the final demos would help.",
      submittedAt: "2026-12-10T10:30:00.000Z",
    },
    {
      rating: 4,
      comment: "Good pace and clear instructions.",
      submittedAt: "2026-12-09T08:15:00.000Z",
    },
  ],
};
const failedRequest: <T>(action: string, input: object) => Promise<T> = async <
  T,
>() => Promise.reject<T>(new Error("Feedback could not load."));

const meta = {
  title: "Feedback/Club feedback panel",
  component: ClubFeedbackPanel,
  args: {
    eventId: sample.eventId,
    request: async <T,>(action: string, input: object) => {
      if (action === "club-feedback" && "eventId" in input) return sample as T;
      throw new Error("Unknown feedback action.");
    },
  },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] p-6 text-[var(--foreground)] sm:p-12">
        <div className="mx-auto max-w-4xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof ClubFeedbackPanel>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Responses: Story = {};
export const NoResponses: Story = {
  args: {
    request: async <T,>() =>
      ({
        eventId: sample.eventId,
        responseCount: 0,
        averageRating: null,
        responses: [],
      }) as T,
  },
};
export const Loading: Story = {
  args: { request: async <T,>() => new Promise<T>(() => {}) },
};
export const Failed: Story = {
  args: { request: failedRequest },
};
