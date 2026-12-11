import type { Meta, StoryObj } from "@storybook/react";
import { AdminPortal } from "./admin-portal";

const meta = {
  title: "Admin/Admin portal",
  component: AdminPortal,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof AdminPortal>;
export default meta;
type Story = StoryObj<typeof meta>;
export const SignIn: Story = { args: { initialView: "login" } };
export const Workspace: Story = { args: { initialView: "workspace" } };
