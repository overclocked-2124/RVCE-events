import type { Meta, StoryObj } from "@storybook/react";
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "./native-select";

const meta = {
  title: "UI/Native select",
  component: NativeSelect,
  args: { "aria-label": "Campus venue", defaultValue: "" },
  decorators: [
    (Story) => (
      <div className="mx-auto w-full max-w-sm bg-background p-6">
        <Story />
      </div>
    ),
  ],
  render: (args) => (
    <NativeSelect {...args}>
      <NativeSelectOption value="">Choose a venue</NativeSelectOption>
      <NativeSelectOptGroup label="Auditoriums">
        <NativeSelectOption value="iem">IEM Auditorium</NativeSelectOption>
        <NativeSelectOption value="seminar">CS Seminar Hall</NativeSelectOption>
      </NativeSelectOptGroup>
    </NativeSelect>
  ),
} satisfies Meta<typeof NativeSelect>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Compact: Story = { args: { size: "sm" } };
export const Disabled: Story = { args: { disabled: true } };
export const Invalid: Story = { args: { "aria-invalid": true } };
