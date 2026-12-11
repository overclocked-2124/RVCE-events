import type { Meta, StoryObj } from "@storybook/react";
import { ComplianceDashboard } from "./compliance-dashboard";

const period = { from: "2026-07-01", through: "2026-12-21" };
const campus = {
  label: "Campus total",
  events: 8,
  students: 735,
  checkIns: 920,
  awards: 181,
  points: 543,
};
const meta = {
  title: "Admin/Institutional reporting",
  component: ComplianceDashboard,
  parameters: { layout: "fullscreen" },
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-background text-foreground">
        <Story />
      </div>
    ),
  ],
  args: { period },
} satisfies Meta<typeof ComplianceDashboard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Populated: Story = {
  args: {
    initialReport: {
      ...period,
      campus,
      departments: [
        {
          ...campus,
          label: "Information Science and Engineering",
          students: 224,
          checkIns: 330,
          awards: 60,
          points: 180,
        },
      ],
      categories: [
        {
          label: "Technical",
          events: 3,
          students: 121,
          checkIns: 181,
          awards: 181,
          points: 543,
        },
      ],
    },
  },
};
export const Empty: Story = {
  args: {
    initialReport: {
      ...period,
      campus: {
        ...campus,
        events: 0,
        students: 0,
        checkIns: 0,
        awards: 0,
        points: 0,
      },
      departments: [],
      categories: [],
    },
  },
};
export const Failed: Story = {
  args: {
    initialReport: null,
    initialError:
      "The report could not be loaded. Run the report to try again.",
  },
};
