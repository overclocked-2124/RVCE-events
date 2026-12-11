import type { Meta, StoryObj } from "@storybook/react";
import { ClubAccountRecovery } from "./club-account-recovery";
const meta = {
  title: "Club/Account recovery",
  component: ClubAccountRecovery,
  decorators: [
    (Story) => (
      <div className="bg-[var(--background)] text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ClubAccountRecovery>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Recover: Story = { args: { mode: "recover" } };
export const Reset: Story = { args: { mode: "reset" } };
