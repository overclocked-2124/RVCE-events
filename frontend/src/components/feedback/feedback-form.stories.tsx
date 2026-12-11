import type { Meta, StoryObj } from "@storybook/react";
import { expect, userEvent, within } from "@storybook/test";
import { FeedbackForm } from "./feedback-form";

const meta = {
  title: "Feedback/Student feedback form",
  component: FeedbackForm,
  args: {
    eventTitle: "Campus AI Sprint",
    onSubmit: async () => new Promise((resolve) => setTimeout(resolve, 900)),
  },
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] p-6 text-[var(--foreground)] sm:p-12">
        <div className="mx-auto max-w-3xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof FeedbackForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const RatingRequired: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole("button", { name: "Send feedback" }),
    );
    await expect(canvas.getByRole("alert")).toHaveTextContent(
      "Choose a rating from 1 to 5.",
    );
  },
};
export const Saving: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "5 stars" }));
    await userEvent.click(
      canvas.getByRole("button", { name: "Send feedback" }),
    );
    await expect(
      canvas.getByRole("button", { name: "Send feedback" }),
    ).toBeDisabled();
  },
};
