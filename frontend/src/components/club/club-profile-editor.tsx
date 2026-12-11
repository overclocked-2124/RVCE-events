"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ExternalLink } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Textarea } from "@/src/components/ui/textarea";
import { platformFetch } from "@/src/lib/platform-api";
import type { EditableClubProfile } from "./club-public-types";

const profileSchema = z.object({
  shortDescription: z.string().max(500, "Use 500 characters or fewer."),
  websiteUrl: z
    .string()
    .max(2048, "Website address is too long.")
    .refine((value) => !value || /^https?:\/\//i.test(value), "Use a website address starting with https:// or http://.")
    .refine((value) => !value || z.url().safeParse(value).success, "Enter a valid website address."),
});
type ProfileValues = z.infer<typeof profileSchema>;

const blankProfile: EditableClubProfile = { slug: "", name: "", shortDescription: "", websiteUrl: "" };

/** Authenticated editor for the small set of fields shown on a public club page. */
export function ClubProfileEditor({ initialProfile }: { initialProfile?: EditableClubProfile }) {
  const [profile, setProfile] = useState<EditableClubProfile>(initialProfile ?? blankProfile);
  const [loading, setLoading] = useState(!initialProfile);
  const [notice, setNotice] = useState("");
  const [failed, setFailed] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { shortDescription: "", websiteUrl: "" },
  });

  useEffect(() => {
    if (initialProfile) {
      reset({ shortDescription: initialProfile.shortDescription, websiteUrl: initialProfile.websiteUrl ?? "" });
      return;
    }
    let active = true;
    void platformFetch<EditableClubProfile>("club-profile-get")
      .then((result) => {
        if (!active) return;
        setProfile(result);
        reset({ shortDescription: result.shortDescription, websiteUrl: result.websiteUrl ?? "" });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setFailed(true);
        setNotice(error instanceof Error ? error.message : "Could not load the club profile.");
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [initialProfile, reset]);

  async function save(values: ProfileValues) {
    setNotice("");
    setFailed(false);
    try {
      const saved = await platformFetch<EditableClubProfile>("club-profile-save", {
        shortDescription: values.shortDescription,
        websiteUrl: values.websiteUrl.trim(),
      });
      setProfile(saved);
      reset({ shortDescription: saved.shortDescription, websiteUrl: saved.websiteUrl ?? "" });
      setNotice("Public profile saved.");
    } catch (error) {
      setFailed(true);
      setNotice(error instanceof Error ? error.message : "The public profile could not be saved.");
    }
  }

  return (
    <section aria-labelledby="public-profile-heading" className="mt-10 border-y border-[var(--border-blush)] py-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="public-profile-heading" className="font-aalto text-3xl">Public club page</h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-[var(--text-blush-muted)]">Add a short introduction and a link students can use to learn more about your club.</p>
        </div>
        {!loading && profile.slug && (
          <Link href={`/clubs/${profile.slug}`} target="_blank" className="inline-flex min-h-10 items-center gap-2 text-sm underline underline-offset-4 hover:text-[var(--text-blush)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--border-blush-strong)]">
            View public page <ExternalLink aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
      {loading ? (
        <p role="status" className="mt-5 text-sm text-[var(--text-blush-muted)]">Loading club profile…</p>
      ) : (
        <form onSubmit={handleSubmit(save)} className="mt-5 grid max-w-3xl gap-5">
          <label className="grid gap-2 text-sm" htmlFor="club-description">
            Short description
            <Textarea id="club-description" maxLength={500} rows={4} disabled={failed && !profile.slug} {...register("shortDescription")} placeholder="What does your club do?" className="min-h-28 resize-y bg-[var(--surface-dark)]" />
            <span className="text-xs text-[var(--text-blush-muted)]">Up to 500 characters.</span>
            {errors.shortDescription && <span className="text-sm text-[var(--feedback-error)]">{errors.shortDescription.message}</span>}
          </label>
          <label className="grid gap-2 text-sm" htmlFor="club-website">
            Website
            <Input id="club-website" type="url" inputMode="url" autoComplete="url" disabled={failed && !profile.slug} {...register("websiteUrl")} placeholder="https://example.com" className="bg-[var(--surface-dark)]" />
            {errors.websiteUrl && <span className="text-sm text-[var(--feedback-error)]">{errors.websiteUrl.message}</span>}
          </label>
          {notice && <p role={failed ? "alert" : "status"} className={`text-sm ${failed ? "text-[var(--feedback-error)]" : "text-[var(--feedback-success)]"}`}>{notice}</p>}
          <div>
            <Button type="submit" isLoading={isSubmitting} disabled={!isDirty || isSubmitting || !profile.slug}>Save profile</Button>
          </div>
        </form>
      )}
    </section>
  );
}
