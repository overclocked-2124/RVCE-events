import type { Meta, StoryObj } from "@storybook/react";

import { CounselorDashboard } from "./counselor-dashboard";
import type { CounselorStudent } from "./aicte-types";

const students: CounselorStudent[] = [
  {
    student: {
      id: "student-1",
      name: "Ananya Sharma",
      email: "ananya.sharma@rvce.edu.in",
      role: "student",
      usn: "1RV23CS012",
      department: "CSE",
      graduationYear: 2027,
    },
    totalPoints: 68,
    targetPoints: 100,
    cleared: false,
  },
  {
    student: {
      id: "student-2",
      name: "Rohan Kulkarni",
      email: "rohan.kulkarni@rvce.edu.in",
      role: "student",
      usn: "1RV23EC041",
      department: "ECE",
      graduationYear: 2027,
    },
    totalPoints: 100,
    targetPoints: 100,
    cleared: true,
  },
];

const meta: Meta<typeof CounselorDashboard> = {
  title: "AICTE/Counselor Dashboard",
  component: CounselorDashboard,
  tags: ["autodocs"],
  decorators: [
    (Story) => (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof CounselorDashboard>;

export const AssignedProctees: Story = { args: { initialStudents: students } };

export const NoAssignments: Story = { args: { initialStudents: [] } };
