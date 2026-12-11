import type { Meta, StoryObj } from "@storybook/react";
import { ClubDirectory, ClubMicrosite } from "./club-microsite";
import type { PublicClubDetail } from "./club-public-types";

const club: PublicClubDetail = {
  slug: "coding-club",
  name: "Coding Club RVCE",
  shortDescription: "A student community for building software, learning together and sharing ideas across campus.",
  websiteUrl: "https://codingclubrvce.com",
  events: [
    {
      slug: "build-night",
      title: "Build Night: Open Source at RVCE",
      description: "An evening to build together.",
      category: "Workshop",
      tags: ["Open source"],
      venueName: "CS Seminar Hall",
      startTime: "2027-02-18T13:30:00Z",
      endTime: "2027-02-18T16:30:00Z",
      upcoming: true,
      capacity: 120,
      registeredCount: 84,
      isPaid: false,
      feeAmount: 0,
      aicteEligible: true,
      aictePoints: 5,
    },
    {
      slug: "web-workshop-2026",
      title: "Web Workshop: From Idea to Interface",
      description: "A hands-on design and development workshop.",
      category: "Technical",
      tags: ["Web"],
      venueName: "Library Media Lab",
      startTime: "2026-08-22T08:30:00Z",
      endTime: "2026-08-22T12:30:00Z",
      upcoming: false,
      capacity: 80,
      registeredCount: 80,
      isPaid: true,
      feeAmount: 150,
      aicteEligible: false,
      aictePoints: 0,
    },
  ],
};

const meta = {
  title: "Clubs/Public pages",
  component: ClubMicrosite,
  tags: ["autodocs"],
  decorators: [(Story) => <div className="min-h-screen bg-[var(--background)]"><Story /></div>],
} satisfies Meta<typeof ClubMicrosite>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ClubPage: Story = { args: { club } };

export const NoEvents: Story = {
  args: { club: { ...club, events: [] } },
};

export const Directory: StoryObj<typeof ClubDirectory> = {
  render: () => (
    <ClubDirectory
      clubs={[
        { slug: club.slug, name: club.name, shortDescription: club.shortDescription, websiteUrl: club.websiteUrl },
        { slug: "rotaract", name: "Rotaract Club of RVCE", shortDescription: "Student-led community service and campus initiatives." },
      ]}
    />
  ),
};

export const EmptyDirectory: StoryObj<typeof ClubDirectory> = {
  render: () => <ClubDirectory clubs={[]} />,
};
