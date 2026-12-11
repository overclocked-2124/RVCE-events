"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { platformFetch } from "@/src/lib/platform-api";

const recoverySchema = z.object({
  email: z.email("Enter a valid email address"),
});
const resetSchema = z
  .object({
    password: z.string().min(12, "Use at least 12 characters"),
    confirm: z.string(),
  })
  .refine((value) => value.password === value.confirm, {
    path: ["confirm"],
    message: "Passwords do not match",
  });

function RequestLinkForm() {
  const [notice, setNotice] = useState("");
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof recoverySchema>>({
    resolver: zodResolver(recoverySchema),
  });

  const submit = handleSubmit(async (values) => {
    try {
      await platformFetch("club-recovery", values);
      setNotice(
        "If an account uses that address, a recovery link is on its way.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Try requesting a link again.",
      );
    }
  });

  return (
    <form
      onSubmit={submit}
      className="border border-[var(--border-blush)] bg-[var(--surface-dark)] p-6 sm:p-8"
    >
      <label htmlFor="recovery-email" className="block text-sm">
        Recovery email
      </label>
      <Input
        id="recovery-email"
        type="email"
        autoComplete="email"
        className="mt-2 h-11"
        aria-invalid={!!errors.email}
        {...register("email")}
      />
      {errors.email && (
        <p role="alert" className="mt-2 text-sm text-[var(--feedback-error)]">
          {errors.email.message}
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm">
          {notice}
        </p>
      )}
      <Button
        type="submit"
        isLoading={isSubmitting}
        className="mt-6 min-h-11 w-full"
      >
        Send recovery link
      </Button>
    </form>
  );
}

function ResetPasswordForm({ token }: { token: string }) {
  const [notice, setNotice] = useState("");
  const [done, setDone] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
  });
  const submit = handleSubmit(async ({ password }) => {
    try {
      await platformFetch("club-reset", { token, password });
      setDone(true);
      setNotice("Password updated. You can sign in now.");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Try updating your password again.",
      );
    }
  });

  if (!token)
    return (
      <p className="text-sm">
        This link is incomplete.{" "}
        <Link href="/club/recover" className="underline underline-offset-4">
          Request a recovery link
        </Link>
        .
      </p>
    );
  return (
    <form
      onSubmit={submit}
      className="space-y-4 border border-[var(--border-blush)] bg-[var(--surface-dark)] p-6 sm:p-8"
    >
      <label className="block text-sm">
        New password
        <Input
          type="password"
          autoComplete="new-password"
          className="mt-2 h-11"
          aria-invalid={!!errors.password}
          {...register("password")}
        />
        {errors.password && (
          <span className="mt-2 block text-[var(--feedback-error)]">
            {errors.password.message}
          </span>
        )}
      </label>
      <label className="block text-sm">
        Confirm password
        <Input
          type="password"
          autoComplete="new-password"
          className="mt-2 h-11"
          aria-invalid={!!errors.confirm}
          {...register("confirm")}
        />
        {errors.confirm && (
          <span className="mt-2 block text-[var(--feedback-error)]">
            {errors.confirm.message}
          </span>
        )}
      </label>
      {notice && (
        <p role="status" className="text-sm">
          {notice}
        </p>
      )}
      <Button
        type="submit"
        isLoading={isSubmitting}
        disabled={done}
        className="min-h-11 w-full"
      >
        Update password
      </Button>
    </form>
  );
}

/** Presents the appropriate step in the club credential recovery flow. */
export function ClubAccountRecovery({
  mode,
  token = "",
}: {
  mode: "recover" | "reset";
  token?: string;
}) {
  return (
    <main className="mx-auto grid min-h-[65vh] max-w-5xl items-center gap-8 px-5 py-12 md:grid-cols-[1fr_420px] md:gap-12">
      <div>
        <h1 className="font-aalto text-5xl sm:text-6xl">
          {mode === "recover" ? "Recover club access" : "Choose a new password"}
        </h1>
        <p className="mt-5 max-w-md leading-7 text-[var(--text-blush-muted)]">
          {mode === "recover"
            ? "Enter the recovery email registered to your club."
            : "Set a password with at least 12 characters. Each recovery link works once."}
        </p>
        <Link
          href="/club/login"
          className="mt-5 inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        >
          Back to club sign-in
        </Link>
      </div>
      {mode === "recover" ? (
        <RequestLinkForm />
      ) : (
        <ResetPasswordForm token={token} />
      )}
    </main>
  );
}
