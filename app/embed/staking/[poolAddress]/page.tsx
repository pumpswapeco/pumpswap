import { EmbedStakingClient } from "@/app/embed/staking/embed-staking-client";

export default async function EmbedStakingPage({ params }: { params: Promise<{ poolAddress: string }> }) {
  const { poolAddress } = await params;
  return <EmbedStakingClient poolAddress={poolAddress} />;
}