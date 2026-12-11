import type { Meta, StoryObj } from "@storybook/react";
import { EventShareButton } from "./event-share-button";

const meta = {
  title: "Events/EventShareButton",
  component: EventShareButton,
  args: { title: "Campus AI Sprint" },
  decorators: [
    (Story) => (
      <div className="min-h-40 bg-[var(--bg-cobalt)] p-8 text-[var(--text-blush)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventShareButton>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Default: Story = {};
