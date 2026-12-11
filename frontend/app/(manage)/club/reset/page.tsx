import { ClubAccountRecovery } from "@/src/components/club/club-account-recovery";

export default async function ResetPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <ClubAccountRecovery
      mode="reset"
      token={typeof token === "string" ? token : undefined}
    />
  );
}
