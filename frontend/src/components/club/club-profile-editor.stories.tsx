import type { Meta, StoryObj } from "@storybook/react";
import { ClubProfileEditor } from "./club-profile-editor";

const meta = {
  title: "Clubs/ClubProfileEditor",
  component: ClubProfileEditor,
  tags: ["autodocs"],
  decorators: [(Story) => <div className="min-h-screen bg-[var(--background)] p-5 text-[var(--foreground)] sm:p-10"><div className="mx-auto max-w-5xl"><Story /></div></div>],
} satisfies Meta<typeof ClubProfileEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SavedProfile: Story = {
  args: {
    initialProfile: {
      slug: "coding-club",
      name: "Coding Club RVCE",
      shortDescription: "A student community for building software, learning together and sharing ideas across campus.",
      websiteUrl: "https://codingclubrvce.com",
    },
  },
};

export const NewProfile: Story = {
  args: {
    initialProfile: { slug: "robotics-club", name: "Robotics Club", shortDescription: "", websiteUrl: "" },
  },
};
