import type { Meta, StoryObj } from "@storybook/react";
import { ClubPortal } from "./club-portal";

const meta = {
  title: "Club/Club portal",
  component: ClubPortal,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--bg-cobalt)] text-[var(--text-blush)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ClubPortal>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SignIn: Story = { args: { initialView: "login" } };
export const Workspace: Story = { args: { initialView: "workspace" } };
