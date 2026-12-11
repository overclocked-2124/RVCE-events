import type { Meta, StoryObj } from "@storybook/react";
import { EventEditor } from "./event-editor";
const meta = {
  title: "Club/Event editor",
  component: EventEditor,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventEditor>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Create: Story = {};
