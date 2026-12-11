import type { Meta, StoryObj } from "@storybook/react";
import { SiteNavigation } from "./site-navigation";

const meta = {
  title: "Site/Navigation",
  component: SiteNavigation,
} satisfies Meta<typeof SiteNavigation>;
export default meta;
type Story = StoryObj<typeof meta>;

const studentLinks = [
  { href: "/events", label: "Events" },
  { href: "/clubs", label: "Clubs" },
  { href: "/my-tickets", label: "Tickets" },
  { href: "/profile/aicte", label: "AICTE points" },
];

export const EventDetail: Story = {
  args: { links: studentLinks, currentPath: "/events/open-source-clinic" },
};
export const Tickets: Story = {
  args: { links: studentLinks, currentPath: "/my-tickets" },
};
