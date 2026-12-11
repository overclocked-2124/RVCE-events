import type { Meta, StoryObj } from "@storybook/react";
import { EventsDirectory } from "./events-directory";
import type { PlatformEvent } from "./platform-event";

const events: PlatformEvent[] = [
  {
    id: "evt-1",
    clubId: "cc",
    clubName: "Coding Club RVCE",
    slug: "campus-ai-sprint",
    title: "Campus AI Sprint",
    description: "Build a useful campus tool with machine learning.",
    coverImageUrl:
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80",
    category: "Hackathon",
    tags: ["AI", "team"],
    venueName: "Main Auditorium",
    startTime: "2027-01-18T03:30:00.000Z",
    endTime: "2027-01-19T03:30:00.000Z",
    registrationDeadline: "2027-01-17T18:30:00.000Z",
    capacity: 120,
    registeredCount: 57,
    waitlistEnabled: true,
    isPaid: false,
    feeAmount: 0,
    aicteEligible: true,
    aictePoints: 10,
    attendanceRequired: true,
    formSchema: [],
    status: "PUBLISHED",
    registrationClosed: false,
  },
  {
    id: "evt-2",
    clubId: "photo",
    clubName: "Media Club",
    slug: "photo-walk",
    title: "The campus in a new frame",
    description: "A guided photography walk across campus.",
    category: "Cultural",
    tags: ["photography"],
    venueName: "Library Steps",
    startTime: "2027-01-20T04:00:00.000Z",
    endTime: "2027-01-20T06:00:00.000Z",
    registrationDeadline: "2027-01-19T18:30:00.000Z",
    capacity: 80,
    registeredCount: 80,
    waitlistEnabled: false,
    isPaid: false,
    feeAmount: 0,
    aicteEligible: false,
    aictePoints: 0,
    attendanceRequired: false,
    formSchema: [],
    status: "PUBLISHED",
    registrationClosed: false,
  },
];

const meta = {
  title: "Events/EventsDirectory",
  component: EventsDirectory,
  args: { events },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] p-5 text-[var(--foreground)] sm:p-10">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof EventsDirectory>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Catalog: Story = {};
export const EmptyCatalog: Story = { args: { events: [] } };
