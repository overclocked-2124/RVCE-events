import type { Meta, StoryObj } from "@storybook/react";
import { TicketCard } from "./ticket-card";
import type { PlatformTicket } from "@/src/components/events/platform-event";

const ticket: PlatformTicket = {
  id: "ticket-1",
  eventId: "event-1",
  eventTitle: "Campus AI Sprint",
  eventSlug: "campus-ai-sprint",
  startTime: "2027-01-18T03:30:00.000Z",
  endTime: "2027-01-18T12:30:00.000Z",
  venueName: "Main Auditorium",
  status: "CONFIRMED",
  paymentStatus: "FREE",
  ticketCode: "RVCE-EVT-4F7K2M",
  registeredAt: "2026-12-10T09:00:00.000Z",
  studentName: "Aarav Rao",
  usn: "1RV24CS045",
  email: "aarav@rvce.edu.in",
};

const meta = {
  title: "Tickets/TicketCard",
  component: TicketCard,
  args: { ticket },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] p-5 text-[var(--foreground)] sm:p-10">
        <div className="mx-auto max-w-4xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof TicketCard>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Confirmed: Story = {};
export const PaymentPending: Story = {
  args: { ticket: { ...ticket, paymentStatus: "PENDING_VERIFICATION" } },
};
export const Waitlisted: Story = {
  args: { ticket: { ...ticket, status: "WAITLISTED", ticketCode: undefined } },
};
export const Cancelled: Story = {
  args: { ticket: { ...ticket, status: "CANCELLED" } },
};

export const PastEvent: Story = {
  args: {
    ticket: { ...ticket, checkedInAt: ticket.startTime },
    eventEnded: true,
  },
};
