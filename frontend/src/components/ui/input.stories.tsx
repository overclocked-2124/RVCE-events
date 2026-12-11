import type { Meta, StoryObj } from "@storybook/react";
import { Input } from "./input";

const meta = {
  title: "UI/Input",
  component: Input,
  args: {
    "aria-label": "Event title",
    placeholder: "Event title",
    className: "min-h-11",
  },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-sm bg-background p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const Invalid: Story = {
  args: { "aria-invalid": true, defaultValue: "A" },
};
export const File: Story = {
  args: { type: "file", "aria-label": "Event poster" },
};
