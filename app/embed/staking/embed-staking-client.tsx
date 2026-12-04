/**
 * Embeddable staking client for Pumpswap.
 * Used internally under app/embed/staking/[poolAddress]
 * and can be embedded via iframe in external project websites.
 */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { BN } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NetworkBadge } from "@/components/network-badge";
import { WalletButton } from "@/components/wallet-button";
import { Toast, useToast } from "@/components/ui/toast";
import { useStakingProgram } from "@/lib/solana/use-staking-program";
import {
  fetchPool,
  fetchUserPosition,
  stake,
  unstake,
  claimRewards,
  computeUpdatedRewardPerToken,
  computePendingRewards,
  type PoolAccount,
  type UserPositionAccount,
} from "@/lib/solana/ops";
import { getUserFacingTxError } from "@/lib/solana/errors";
import { tryParsePublicKey, shortenAddress } from "@/lib/solana/format";
import { parseAmountToBaseUnits, baseUnitsToTokens } from "@/lib/solana/display";
import { getMintDecimals } from "@/lib/solana/metadata";
import { useWhiteLabelConfig } from "@/lib/white-label";

function EmbedStakingClientContent({
  poolAddress,
}: {
  poolAddress: string;
}) {

  const { connected, publicKey, connect, disconnect } = useWallet();
  const { program, readOnlyProgram, canTransact } = useStakingProgram();
  const brand = useWhiteLabelConfig(poolAddress);

  const [poolKey, setPoolKey] = useState<PublicKey | null>(null);
  const [state, setState] = useState<"loading" | "error" | "ready">("loading");
  const [error, setError] = useState<string | null>(null);
  const [pool, setPool] = useState<PoolAccount | null>(null);
  const [position, setPosition] = useState<UserPositionAccount | null | undefined>(undefined);
  const [pendingRewards, setPendingRewards] = useState<bigint>(BigInt(0));
  const [stakeAmount, setStakeAmount] = useState("");
  const [unstakeAmount, setUnstakeAmount] = useState("");
  const [isStaking, setIsStaking] = useState(false);
  const [isUnstaking, setIsUnstaking] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const [stakingDecimals, setStakingDecimals] = useState<number | null>(null);
  const [rewardDecimals, setRewardDecimals] = useState<number | null>(null);

  const { toast } = useToast();
  /**
   * Last transaction signature for which a success notification was shown.
   * Prevents duplicate notifications when a transaction is processed once
   * but its signature is re-observed (e.g. re-render after refresh).
   */
  const lastNotifiedSignature = useRef<string | null>(null);

  /**
   * Re-fetch pool data, the user position and pending rewards after a
   * transaction has been confirmed on-chain, so the widget always shows
   * the post-transaction state.
   */
  const refreshPoolAndPosition = useCallback(async (): Promise<void> => {
    if (!program || !poolKey || !publicKey) return;
    const [p, pos] = await Promise.all([
      fetchPool(program, poolKey),
      fetchUserPosition(program, poolKey, publicKey),
    ]);
    setPool(p);
    setPosition(pos);
    const now = Math.floor(Date.now() / 1000);
    const updatedRpt = computeUpdatedRewardPerToken(
      {
        rewardPerToken: p.rewardPerToken,
        lastUpdateTimestamp: p.lastUpdateTimestamp,
        totalStaked: p.totalStaked,
        rewardRatePerSecond: p.rewardRatePerSecond,
      },
      now,
    );
    setPendingRewards(pos ? computePendingRewards(pos, updatedRpt) : BigInt(0));
  }, [program, poolKey, publicKey]);

  // ------------------------------------------------------------------
  // Load pool data + user position on mount / pool change / wallet connect
  // ------------------------------------------------------------------
  useEffect(() => {
    let mounted = true;
    const key = tryParsePublicKey(poolAddress);
    if (!key) {
      setState("error");
      setError("Invalid pool address");
      return;
    }
    setPoolKey(key);

    const load = async (): Promise<void> => {
      try {
        const p = await fetchPool(readOnlyProgram, key);
        if (!mounted) return;
        setPool(p);

        const [stakingDec, rewardDec] = await Promise.all([
          getMintDecimals(readOnlyProgram.provider.connection, p.stakingMint).catch(() => null),
          getMintDecimals(readOnlyProgram.provider.connection, p.rewardMint).catch(() => null),
        ]);
        if (!mounted) return;
        setStakingDecimals(stakingDec ?? null);
        setRewardDecimals(rewardDec ?? null);

        const now = Math.floor(Date.now() / 1000);
        const updatedRpt = computeUpdatedRewardPerToken(
          {
            rewardPerToken: p.rewardPerToken,
            lastUpdateTimestamp: p.lastUpdateTimestamp,
            totalStaked: p.totalStaked,
            rewardRatePerSecond: p.rewardRatePerSecond,
          },
          now,
        );

        if (publicKey) {
          const pos = await fetchUserPosition(readOnlyProgram, key, publicKey);
          if (!mounted) return;
          setPosition(pos);
          if (pos) {
            const rewards = computePendingRewards(pos, updatedRpt);
            setPendingRewards(rewards);
          } else {
            setPendingRewards(BigInt(0));
          }
        }
        if (mounted) setState("ready");
      } catch (err) {
        if (!mounted) return;
        setState("error");
        setError(err instanceof Error ? err.message : "Failed to load pool data");
      }
    };

    void load();
    return () => {
      mounted = false;
    };
  }, [poolAddress, readOnlyProgram, publicKey]);

  // ------------------------------------------------------------------
  // Handlers
  // ------------------------------------------------------------------

  const handleConnect = useCallback(() => {
    void connect();
    setError(null);
  }, [connect]);

  const handleDisconnect = useCallback(() => {
    disconnect();
    setPosition(undefined);
    setPendingRewards(BigInt(0));
    setError(null);
  }, [disconnect]);

  const handleStake = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canTransact || !program || !pool || !poolKey || !publicKey) return;
    if (!stakingDecimals) return;

    const amountBn = parseAmountToBaseUnits(stakeAmount, stakingDecimals);
    if (!amountBn) {
      setError("Invalid stake amount");
      return;
    }

    setIsStaking(true);
    setError(null);
    try {
      // `stake` confirms on-chain before it returns (see `sendWithFreshBlockhash`
      // in ops.ts), so a notification here always follows a confirmed tx.
      const signature = await stake(program, {
        poolAddress: poolKey,
        pool,
        user: publicKey,
        amount: amountBn,
      });
      setTxSignature(signature);
      setStakeAmount("");
      await refreshPoolAndPosition();
      if (signature !== lastNotifiedSignature.current) {
        lastNotifiedSignature.current = signature;
        const human = baseUnitsToTokens(amountBn, stakingDecimals);
        const label = pool ? shortenAddress(pool.stakingMint.toBase58(), 6) : "tokens";
        toast({
          variant: "success",
          title: "Staked",
          description: `Successfully staked ${human.toFixed(4)} ${label}.`,
          duration: 5000,
        });
      }
    } catch (err) {
      setError(getUserFacingTxError(err));
    } finally {
      setIsStaking(false);
    }
  }, [
    canTransact,
    program,
    pool,
    poolKey,
    publicKey,
    stakeAmount,
    stakingDecimals,
    toast,
    refreshPoolAndPosition,
  ]);

  const handleUnstake = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canTransact || !program || !pool || !poolKey || !publicKey) return;
    if (!stakingDecimals) return;

    const amountBn = parseAmountToBaseUnits(unstakeAmount, stakingDecimals);
    if (!amountBn) {
      setError("Invalid unstake amount");
      return;
    }

    setIsUnstaking(true);
    setError(null);
    try {
      // `unstake` confirms on-chain before it returns, so a notification
      // here always follows a confirmed tx.
      const signature = await unstake(program, {
        poolAddress: poolKey,
        pool,
        user: publicKey,
        amount: amountBn,
      });
      setTxSignature(signature);
      setUnstakeAmount("");
      await refreshPoolAndPosition();
      if (signature !== lastNotifiedSignature.current) {
        lastNotifiedSignature.current = signature;
        const human = baseUnitsToTokens(amountBn, stakingDecimals);
        const label = pool ? shortenAddress(pool.stakingMint.toBase58(), 6) : "tokens";
        toast({
          variant: "success",
          title: "Unstaked",
          description: `Successfully unstaked ${human.toFixed(4)} ${label}.`,
          duration: 5000,
        });
      }
    } catch (err) {
      setError(getUserFacingTxError(err));
    } finally {
      setIsUnstaking(false);
    }
  }, [
    canTransact,
    program,
    pool,
    poolKey,
    publicKey,
    unstakeAmount,
    stakingDecimals,
    toast,
    refreshPoolAndPosition,
  ]);

  const handleClaim = useCallback(async () => {
    if (!canTransact || !program || !pool || !poolKey || !publicKey) return;

    setIsClaiming(true);
    setError(null);
    try {
      // `claimRewards` confirms on-chain before it returns, so a
      // notification here always follows a confirmed tx.
      const signature = await claimRewards(program, {
        poolAddress: poolKey,
        pool,
        user: publicKey,
      });
      setTxSignature(signature);
      const claimed = baseUnitsToTokens(pendingRewards, rewardDecimals ?? 0);
      setPendingRewards(BigInt(0));
      await refreshPoolAndPosition();
      if (signature !== lastNotifiedSignature.current) {
        lastNotifiedSignature.current = signature;
        const label = pool ? shortenAddress(pool.rewardMint.toBase58(), 6) : "rewards";
        toast({
          variant: "success",
          title: "Rewards claimed",
          description: `Successfully claimed ${claimed.toFixed(4)} ${label}.`,
          duration: 5000,
        });
      }
    } catch (err) {
      setError(getUserFacingTxError(err));
    } finally {
      setIsClaiming(false);
    }
  }, [
    canTransact,
    program,
    pool,
    poolKey,
    publicKey,
    pendingRewards,
    rewardDecimals,
    toast,
    refreshPoolAndPosition,
  ]);

  // ------------------------------------------------------------------
  // Derived display values
  // ------------------------------------------------------------------
  const stakingMintLabel = useMemo(() => {
    if (!stakingDecimals) return "tokens";
    return `${baseUnitsToTokens(pool?.totalStaked ?? BigInt(0), stakingDecimals).toLocaleString()} staked`;
  }, [pool?.totalStaked, stakingDecimals]);

  const rewardRateLabel = useMemo(() => {
    if (!pool || !rewardDecimals) return "";
    return `${baseUnitsToTokens(pool.rewardRatePerSecond, rewardDecimals).toFixed(4)}/sec`;
  }, [pool?.rewardRatePerSecond, rewardDecimals]);

  const nftBoostPercent = pool?.nftBoostBps ? pool.nftBoostBps / 100 : 0;
  const isPaused = pool?.paused ?? false;
  const isFrozen = pool?.frozen ?? false;
  const hasPosition = position ? position.amount.gtn(0) : false;
  const stakedAmount = position ? baseUnitsToTokens(position.amount, stakingDecimals ?? 0) : 0;
  const pendingRewardsTokens = rewardDecimals !== null ? baseUnitsToTokens(pendingRewards, rewardDecimals) : 0;

  const shortPool = useMemo(() => {
    if (!poolKey) return poolAddress;
    return `${poolKey.toBase58().slice(0, 4)}...${poolKey.toBase58().slice(-4)}`;
  }, [poolKey, poolAddress]);

  const canStake = canTransact && !!pool && !isPaused && !isFrozen && !!publicKey && stakingDecimals !== null;
  const canUnstake = canTransact && hasPosition && !!publicKey && stakingDecimals !== null;
  const canClaim = canTransact && pendingRewards > BigInt(0) && !!publicKey;

  // ------------------------------------------------------------------
  // Render
  // ------------------------------------------------------------------
  return (
    <div className="flex min-h-screen flex-col bg-background">
      
      {/* Header with white-label branding */}
      <header className="border-b border-border bg-background/50 sticky top-0 z-10 backdrop-blur">
        <div className="max-w-2xl mx-auto px-4 py-3 flex flex-col gap-2">
          <div className="flex items-center gap-3 min-w-0">
  {brand.logoDataUrl && (
    <img
      src={brand.logoDataUrl}
      alt={`${brand.title} logo`}
      className="h-10 w-10 shrink-0 rounded-md object-contain"
    />
  )}

  <span
    className="text-lg font-semibold truncate"
    style={{ color: brand.color }}
  >
    {brand.title}
  </span>
</div>
          <NetworkBadge />
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 flex-1">
        {/* Pool info card */}
        <Card className="mb-6">
          <div className="p-6">
            <h2
  className="text-lg font-semibold mb-2"
  style={{ color: brand.color }}
>
  {brand.title}
</h2>
            <p className="text-sm text-muted-foreground mb-4">
              Pool address:{ " "}
              <span className="font-mono text-xs break-all text-foreground/70">{shortPool}</span>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Staking mint</span>
                <span className="font-mono text-sm">{pool?.stakingMint.toBase58().slice(0, 8)}…</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Reward mint</span>
                <span className="font-mono text-sm">{pool?.rewardMint.toBase58().slice(0, 8)}…</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Total staked</span>
                <span className="font-medium">{stakingMintLabel}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Reward rate</span>
                <span className="font-medium">{rewardRateLabel}</span>
              </div>
              {(pool?.nftBoostBps ?? 0) > 0 && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">NFT boost</span>
                  <span className="font-medium text-emerald-500">+{nftBoostPercent}%</span>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Status</span>
                <span className={[
                  "font-medium text-sm",
                  isPaused || isFrozen ? "text-destructive" : "text-emerald-500",
                ].join(" ")}>
                  {isPaused ? "Paused" : isFrozen ? "Frozen" : "Active"}
                </span>
              </div>
            </div>
            <div className="flex flex-col md:flex-row md:items-end gap-4 pt-4 border-t border-border">
              <div className="flex items-center gap-3">
                <NetworkBadge />
                <WalletButton />
              </div>
              {txSignature && (
                <div className="flex items-center gap-2 text-xs text-emerald-500">
                  <span className="font-mono">{txSignature.slice(0, 16)}…</span>
                  <span className="text-muted-foreground">confirmed</span>
                </div>
              )}
            </div>
          </div>
        </Card>

        {state === "error" && (
          <div className="rounded-lg border border-destructive bg-destructive/10 p-4 mb-6">
            <p className="text-sm text-destructive">{error}</p>
            <button
              onClick={() => {
                setState("loading");
                setError(null);
              }}
              className="mt-2 text-sm text-primary underline-offset-4 hover:underline"
            >
              Retry
            </button>
          </div>
        )}

        {state === "ready" && pool && (
          <>
            {/* User position summary */}
            {publicKey && (
              <Card className="mb-6">
                <div className="p-6">
                  <h3 className="text-sm font-semibold text-foreground mb-3">Your position</h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">Staked</span>
                      <span className="font-medium">{stakedAmount.toFixed(4)}</span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">Pending rewards</span>
                      <span className="font-medium text-emerald-500">
                        {pendingRewardsTokens.toFixed(4)}
                      </span>
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">NFT boost</span>
                      <span className="font-medium">
                        {position?.nftBoostBps ? `+${position.nftBoostBps / 100}%` : "0%"}
                      </span>
                    </div>
                  </div>
                  {position && position.lockedUntil.gtn(0) && (
                    <div className="mt-3 pt-3 border-t border-border">
                      <span className="text-xs text-muted-foreground">
                        Locked until: {new Date(Number(position.lockedUntil.toString()) * 1000).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>
              </Card>
            )}

            {/* Stake form */}
            {canStake && (
              <Card className="mb-6">
                <div className="p-6">
                  <h3 className="text-sm font-semibold text-foreground mb-3">Stake</h3>
                  <form onSubmit={handleStake} className="flex flex-col sm:flex-row gap-3 items-end">
                    <Label htmlFor="stake-amount" className="text-sm font-medium">
                      Amount ({stakingDecimals !== null ? "staking tokens" : "loading…"})
                    </Label>
                    <Input
                      id="stake-amount"
                      type="text"
                      value={stakeAmount}
                      onChange={(e) => setStakeAmount(e.target.value)}
                      placeholder="0"
                      disabled={isStaking}
                      className="w-full sm:w-48"
                    />
                    <Button type="submit" disabled={isStaking || !stakeAmount.trim()}>
                      {isStaking ? "Staking…" : "Stake"}
                    </Button>
                  </form>
                </div>
              </Card>
            )}

            {/* Unstake form */}
            {canUnstake && (
              <Card className="mb-6">
                <div className="p-6">
                  <h3 className="text-sm font-semibold text-foreground mb-3">Unstake</h3>
                  <form onSubmit={handleUnstake} className="flex flex-col sm:flex-row gap-3 items-end">
                    <Label htmlFor="unstake-amount" className="text-sm font-medium">
                      Amount ({stakingDecimals !== null ? "staking tokens" : "loading…"})
                    </Label>
                    <Input
                      id="unstake-amount"
                      type="text"
                      value={unstakeAmount}
                      onChange={(e) => setUnstakeAmount(e.target.value)}
                      placeholder="0"
                      disabled={isUnstaking}
                      className="w-full sm:w-48"
                    />
                    <Button type="submit" disabled={isUnstaking || !unstakeAmount.trim()}>
                      {isUnstaking ? "Unstaking…" : "Unstake"}
                    </Button>
                  </form>
                </div>
              </Card>
            )}

            {/* Claim rewards */}
            {canClaim && (
              <Card className="mb-6">
                <div className="p-6">
                  <h3 className="text-sm font-semibold text-foreground mb-3">Claim rewards</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    {pendingRewardsTokens.toFixed(4)} reward tokens available
                  </p>
                  <Button onClick={handleClaim} disabled={isClaiming} className="w-full">
                    {isClaiming ? "Claiming…" : "Claim Rewards"}
                  </Button>
                </div>
              </Card>
            )}

            {/* Not connected state */}
            {!publicKey && (
              <div className="rounded-lg border border-border bg-card p-8 text-center mb-6">
                <p className="text-sm text-muted-foreground mb-4">
                  Connect a wallet to stake, unstake, or claim rewards.
                </p>
                <div className="flex justify-center">
                  <WalletButton />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
export function EmbedStakingClient({
  poolAddress,
}: {
  poolAddress: string;
}) {
  return (
    <Toast>
      <EmbedStakingClientContent poolAddress={poolAddress} />
    </Toast>
  );
}
