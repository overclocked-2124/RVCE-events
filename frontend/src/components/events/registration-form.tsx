/* eslint-disable @next/next/no-img-element -- organizer payment QR uses the protected asset URL returned by the BFF. */
"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useForm, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AlertCircle, CheckCircle2, Upload } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/src/components/ui/native-select";
import { Textarea } from "@/src/components/ui/textarea";
import type { SessionUser } from "@/src/bff/auth/types";
import {
  platformFetch,
  PlatformApiError,
  uploadAsset,
} from "@/src/lib/platform-api";
import type { PlatformEvent, RegistrationField } from "./platform-event";

interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: string;
  usn?: string;
  department?: string;
  graduationYear?: number;
}
type AnswerMap = Record<string, unknown>;

const DEPARTMENTS = [
  "AE",
  "BT",
  "CH",
  "CSE",
  "CD",
  "CY",
  "CV",
  "ECE",
  "EE",
  "ISE",
  "IEM",
  "ETE",
  "AIML",
  "MECH",
  "EI",
] as const;
const currentYear = new Date().getFullYear();
const profileSchema = z.object({
  usn: z
    .string()
    .trim()
    .toUpperCase()
    .regex(
      /^1R[VZ]\d{2}[A-Z]{2}\d{3}$/,
      "Enter a valid RVCE USN, for example 1RV22CS045.",
    ),
  department: z.enum(DEPARTMENTS, { error: "Choose your department." }),
  graduationYear: z.coerce
    .number()
    .int()
    .min(currentYear)
    .max(currentYear + 4),
});

function schemaFor(fields: RegistrationField[], paid: boolean) {
  const entries: Array<[string, z.ZodTypeAny]> = fields.map((field) => {
    let rule: z.ZodTypeAny;
    if (field.type === "file") {
      rule = z.custom<FileList>(
        (value) =>
          !field.required ||
          (typeof FileList !== "undefined" &&
            value instanceof FileList &&
            value.length > 0),
        "Choose a file to continue.",
      );
    } else if (field.type === "checkbox" && field.options?.length) {
      rule = field.required
        ? z.array(z.string()).min(1, "Choose at least one option.")
        : z.array(z.string()).optional();
    } else if (field.type === "checkbox") {
      rule = field.required
        ? z.literal(true, { error: "This is required." })
        : z.boolean().optional();
    } else {
      rule = field.required
        ? z.string().trim().min(1, "This field is required.")
        : z.string().optional();
    }
    return [field.id, rule];
  });
  if (paid) {
    entries.push([
      "__paymentProof",
      z.custom<FileList>(
        (value) =>
          typeof FileList !== "undefined" &&
          value instanceof FileList &&
          value.length > 0,
        "Upload your payment screenshot to continue.",
      ),
    ]);
    entries.push([
      "__utr",
      z
        .string()
        .max(80, "Transaction reference must be 80 characters or fewer.")
        .optional(),
    ]);
  }
  return z.object(Object.fromEntries(entries));
}

function profileValue(
  profile: UserProfile,
  key: RegistrationField["profileKey"],
): string {
  if (key === "name") return profile.name;
  if (key === "email") return profile.email;
  if (key === "usn") return profile.usn ?? "";
  if (key === "department") return profile.department ?? "";
  return "";
}

export interface RegistrationFormProps {
  event: PlatformEvent;
  session: SessionUser | null;
}

/** Registration and profile completion flow for an authenticated RVCE student. */
export function RegistrationForm({ event, session }: RegistrationFormProps) {
  const profileFieldsId = useId();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(Boolean(session));
  const [profileError, setProfileError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const registrationSchema = useMemo(
    () => schemaFor(event.formSchema, event.isPaid),
    [event.formSchema, event.isPaid],
  );
  const form = useForm<AnswerMap>({
    resolver: zodResolver(registrationSchema),
    mode: "onBlur",
  });
  const profileForm = useForm<
    z.input<typeof profileSchema>,
    undefined,
    z.output<typeof profileSchema>
  >({ resolver: zodResolver(profileSchema), mode: "onBlur" });
  const resetAnswers = form.reset;
  const resetProfile = profileForm.reset;

  useEffect(() => {
    if (!session) return;
    let active = true;
    platformFetch<UserProfile>("profile-get")
      .then((data) => {
        if (!active) return;
        setProfile(data);
        const defaults: AnswerMap = {};
        for (const field of event.formSchema)
          if (field.profileKey)
            defaults[field.id] = profileValue(data, field.profileKey);
        resetAnswers(defaults);
        if (data.usn && data.department && data.graduationYear)
          resetProfile({
            usn: data.usn,
            department: data.department as (typeof DEPARTMENTS)[number],
            graduationYear: data.graduationYear,
          });
      })
      .catch((cause: unknown) => {
        if (active)
          setProfileError(
            cause instanceof Error
              ? cause.message
              : "Could not load your student profile.",
          );
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => {
      active = false;
    };
  }, [session, event.formSchema, resetAnswers, resetProfile]);

  async function saveProfile(values: z.output<typeof profileSchema>) {
    setProfileError("");
    try {
      const saved = await platformFetch<UserProfile>("profile-save", {
        usn: values.usn,
        department: values.department,
        graduationYear: values.graduationYear,
      });
      setProfile(saved);
      const defaults: AnswerMap = {};
      for (const field of event.formSchema)
        if (field.profileKey)
          defaults[field.id] = profileValue(saved, field.profileKey);
      resetAnswers(defaults);
    } catch (cause) {
      setProfileError(
        cause instanceof Error
          ? cause.message
          : "Your profile could not be saved.",
      );
    }
  }

  async function submit(answers: AnswerMap) {
    setError("");
    setSuccess("");
    try {
      const submitted: Record<string, unknown> = {};
      for (const field of event.formSchema) {
        const value = answers[field.id];
        if (field.type === "file") {
          const files = value as FileList | undefined;
          if (files?.length)
            submitted[field.id] = await uploadAsset(files[0], "attachment");
        } else if (value !== undefined) submitted[field.id] = value;
      }
      const paymentFiles = answers.__paymentProof as FileList | undefined;
      const paymentScreenshotUrl = paymentFiles?.[0]
        ? await uploadAsset(paymentFiles[0], "payment")
        : undefined;
      const transactionReference =
        typeof answers.__utr === "string" ? answers.__utr.trim() : "";
      await platformFetch("ticket-register", {
        eventId: event.id,
        answers: submitted,
        ...(paymentScreenshotUrl ? { paymentScreenshotUrl } : {}),
        ...(transactionReference ? { utr: transactionReference } : {}),
      });
      setSuccess(
        "Your registration is in. Your ticket is ready in My tickets.",
      );
      window.location.assign("/my-tickets");
    } catch (cause) {
      setError(
        cause instanceof PlatformApiError
          ? cause.message
          : cause instanceof Error
            ? cause.message
            : "We could not complete your registration. Try again.",
      );
    }
  }

  if (!session) {
    const returnTo = `/events/${event.slug}/register`;
    return (
      <section className="border-y border-[var(--border)] py-8">
        <h2 className="font-display text-3xl">Sign in to save your seat</h2>
        <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--muted-foreground)]">
          Use your RVCE account to register. Your verified name and college
          email are attached to the ticket.
        </p>
        <a
          href={`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`}
          className="mt-5 inline-flex min-h-12 items-center bg-primary px-5 font-medium text-primary-foreground"
        >
          Sign in with RVCE
        </a>
      </section>
    );
  }

  if (loadingProfile)
    return (
      <p role="status" className="py-8 text-sm text-[var(--muted-foreground)]">
        Loading your student profile…
      </p>
    );
  if (profileError && !profile)
    return (
      <div
        role="alert"
        className="border border-[var(--border-error)] p-4 text-sm"
      >
        {profileError}
      </div>
    );

  const profileComplete = Boolean(
    profile?.usn && profile.department && profile.graduationYear,
  );
  if (!profileComplete && profile)
    return (
      <section className="max-w-2xl border-y border-[var(--border)] py-7">
        <h2 className="font-display text-3xl sm:text-4xl">
          Complete your student profile
        </h2>
        <p className="mt-3 text-sm leading-6 text-[var(--muted-foreground)]">
          Your USN and academic details are needed for registration and activity
          point records. You only need to add them once.
        </p>
        <form
          onSubmit={profileForm.handleSubmit(saveProfile)}
          className="mt-6 grid gap-4 sm:grid-cols-2"
        >
          <div className="grid gap-2 text-sm sm:col-span-2">
            <label htmlFor={`${profileFieldsId}-usn`}>USN</label>
            <Input
              id={`${profileFieldsId}-usn`}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="1RV22CS045"
              className="min-h-11 bg-card px-3 uppercase"
              {...profileForm.register("usn")}
              aria-invalid={!!profileForm.formState.errors.usn}
              aria-describedby={
                profileForm.formState.errors.usn
                  ? `${profileFieldsId}-usn-error`
                  : undefined
              }
            />
            {profileForm.formState.errors.usn && (
              <span
                id={`${profileFieldsId}-usn-error`}
                className="text-xs text-destructive"
              >
                {profileForm.formState.errors.usn.message}
              </span>
            )}
          </div>
          <div className="grid gap-2 text-sm">
            <label htmlFor={`${profileFieldsId}-department`}>Department</label>
            <NativeSelect
              id={`${profileFieldsId}-department`}
              defaultValue={profile?.department ?? ""}
              className="w-full [&>select]:h-11 [&>select]:bg-card"
              {...profileForm.register("department")}
              aria-invalid={!!profileForm.formState.errors.department}
              aria-describedby={
                profileForm.formState.errors.department
                  ? `${profileFieldsId}-department-error`
                  : undefined
              }
            >
              <NativeSelectOption value="" disabled>
                Select department
              </NativeSelectOption>
              {DEPARTMENTS.map((department) => (
                <NativeSelectOption key={department}>
                  {department}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            {profileForm.formState.errors.department && (
              <span
                id={`${profileFieldsId}-department-error`}
                className="text-xs text-destructive"
              >
                {profileForm.formState.errors.department.message}
              </span>
            )}
          </div>
          <div className="grid gap-2 text-sm">
            <label htmlFor={`${profileFieldsId}-graduation`}>
              Graduation year
            </label>
            <NativeSelect
              id={`${profileFieldsId}-graduation`}
              defaultValue={profile?.graduationYear ?? ""}
              className="w-full [&>select]:h-11 [&>select]:bg-card"
              {...profileForm.register("graduationYear")}
              aria-invalid={!!profileForm.formState.errors.graduationYear}
              aria-describedby={
                profileForm.formState.errors.graduationYear
                  ? `${profileFieldsId}-graduation-error`
                  : undefined
              }
            >
              <NativeSelectOption value="" disabled>
                Select year
              </NativeSelectOption>
              {Array.from({ length: 5 }, (_, i) => currentYear + i).map(
                (year) => (
                  <NativeSelectOption key={year} value={year}>
                    {year}
                  </NativeSelectOption>
                ),
              )}
            </NativeSelect>
            {profileForm.formState.errors.graduationYear && (
              <span
                id={`${profileFieldsId}-graduation-error`}
                className="text-xs text-destructive"
              >
                Select your graduation year.
              </span>
            )}
          </div>
          {profileError && (
            <p
              role="alert"
              className="text-sm text-[var(--feedback-error)] sm:col-span-2"
            >
              {profileError}
            </p>
          )}
          <Button
            type="submit"
            disabled={profileForm.formState.isSubmitting}
            className="min-h-12 sm:col-span-2"
          >
            {profileForm.formState.isSubmitting
              ? "Saving profile…"
              : "Save profile and continue"}
          </Button>
        </form>
      </section>
    );

  return (
    <div>
      <div className="mb-6 border-y border-[var(--border)] py-4 text-sm">
        <p className="font-medium">{profile?.name}</p>
        <p className="mt-1 text-[var(--muted-foreground)]">
          {profile?.usn} · {profile?.department} · {profile?.email}
        </p>
      </div>
      {success && (
        <p
          role="status"
          className="mb-5 flex gap-2 text-sm text-[var(--feedback-success)]"
        >
          <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />
          {success}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-5 flex gap-2 border border-[var(--border-error)] p-3 text-sm text-[var(--feedback-error)]"
        >
          <AlertCircle aria-hidden="true" className="size-4 shrink-0" />
          {error}
        </p>
      )}
      <form onSubmit={form.handleSubmit(submit)} className="space-y-5">
        {event.formSchema.map((field) => (
          <RegistrationInput
            key={field.id}
            field={field}
            form={form}
            profile={profile!}
          />
        ))}
        {event.isPaid && (
          <section className="border-y border-[var(--border)] py-5">
            <h3 className="font-display text-2xl">
              Payment · ₹{event.feeAmount}
            </h3>
            <p className="mt-2 text-sm leading-6 text-[var(--muted-foreground)]">
              Pay to the organizer using UPI, then upload a screenshot. Your
              ticket will show as pending until the club verifies it.
            </p>
            {event.upiQrImageUrl && (
              <div className="mt-4 flex flex-wrap items-start gap-4">
                <img
                  src={event.upiQrImageUrl}
                  alt={`UPI payment QR for ${event.title}`}
                  className="size-40 border border-[var(--border)] bg-white object-contain p-2"
                />
                {event.upiId && (
                  <p className="pt-2 text-sm">
                    UPI ID
                    <br />
                    <span className="font-[var(--font-space-grotesk)] text-[var(--muted-foreground)]">
                      {event.upiId}
                    </span>
                  </p>
                )}
              </div>
            )}
            {!event.upiQrImageUrl && event.upiId && (
              <p className="mt-4 text-sm">
                UPI ID:{" "}
                <span className="font-[var(--font-space-grotesk)]">
                  {event.upiId}
                </span>
              </p>
            )}
            <label className="mt-5 grid gap-2 text-sm">
              Payment screenshot{" "}
              <span className="text-xs text-[var(--muted-foreground)]">
                PNG, JPG or PDF proof · required
              </span>
              <input
                type="file"
                accept="image/*,application/pdf"
                {...form.register("__paymentProof")}
                className="min-h-11 w-full text-sm file:mr-3 file:min-h-10 file:border-0 file:bg-primary file:px-3 file:text-primary-foreground"
              />
              {form.formState.errors.__paymentProof?.message && (
                <span className="text-xs text-[var(--feedback-error)]">
                  {String(form.formState.errors.__paymentProof.message)}
                </span>
              )}
            </label>
            <label className="mt-4 grid gap-2 text-sm">
              UPI transaction reference{" "}
              <span className="text-xs text-[var(--muted-foreground)]">
                Optional, helps the club match your payment
              </span>
              <Input
                maxLength={80}
                className="min-h-11 rounded-none border-[var(--border)] bg-[var(--surface-panel)] px-3 outline-none focus-visible:border-[var(--border-strong)] focus-visible:ring-0"
                {...form.register("__utr")}
              />
            </label>
          </section>
        )}
        <Button
          type="submit"
          disabled={form.formState.isSubmitting}
          className="min-h-12 w-full sm:w-auto"
        >
          {form.formState.isSubmitting ? (
            <>
              <Upload
                aria-hidden="true"
                className="mr-2 size-4 animate-pulse"
              />
              Sending registration…
            </>
          ) : event.registeredCount >= event.capacity ? (
            "Join waitlist"
          ) : event.isPaid ? (
            `Register · ₹${event.feeAmount}`
          ) : (
            "Confirm registration"
          )}
        </Button>
      </form>
    </div>
  );
}

function RegistrationInput({
  field,
  form,
  profile,
}: {
  field: RegistrationField;
  form: UseFormReturn<AnswerMap>;
  profile: UserProfile;
}) {
  const {
    register,
    formState: { errors },
  } = form;
  const error = errors[field.id]?.message as string | undefined;
  const locked = Boolean(field.profileKey);
  const common = {
    id: field.id,
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `${field.id}-error` : undefined,
    className:
      "min-h-11 w-full border border-[var(--border)] bg-[var(--surface-panel)] px-3 text-sm outline-none focus:border-[var(--border-strong)] disabled:opacity-70",
  };
  return (
    <div className="grid gap-2 text-sm">
      <label htmlFor={field.id} className="font-medium">
        {field.label}
        {field.required && <span aria-hidden="true"> *</span>}
      </label>
      {field.type === "longText" ? (
        <Textarea
          {...common}
          rows={4}
          readOnly={locked}
          defaultValue={
            field.profileKey ? profileValue(profile, field.profileKey) : ""
          }
          {...register(field.id)}
          className={`${common.className} py-3`}
        />
      ) : field.type === "select" ? (
        <select
          {...common}
          disabled={locked}
          defaultValue={
            field.profileKey ? profileValue(profile, field.profileKey) : ""
          }
          {...register(field.id)}
        >
          <option value="" disabled>
            Select one
          </option>
          {field.options?.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      ) : field.type === "radio" ? (
        <fieldset className="grid gap-2">
          {field.options?.map((item) => (
            <label key={item} className="flex min-h-10 items-center gap-3">
              <input
                type="radio"
                value={item}
                disabled={locked}
                {...register(field.id)}
                className="size-4 accent-[var(--foreground)]"
              />
              {item}
            </label>
          ))}
        </fieldset>
      ) : field.type === "checkbox" && field.options?.length ? (
        <fieldset className="grid gap-2">
          {field.options.map((item) => (
            <label key={item} className="flex min-h-10 items-center gap-3">
              <input
                type="checkbox"
                value={item}
                {...register(field.id)}
                className="size-4 accent-[var(--foreground)]"
              />
              {item}
            </label>
          ))}
        </fieldset>
      ) : field.type === "checkbox" ? (
        <label className="flex min-h-10 items-center gap-3">
          <input
            type="checkbox"
            disabled={locked}
            {...register(field.id)}
            className="size-4 accent-[var(--foreground)]"
          />
          Yes
        </label>
      ) : field.type === "file" ? (
        <input
          {...common}
          type="file"
          disabled={locked}
          accept="image/*,application/pdf"
          {...register(field.id)}
          className={`${common.className} py-2 file:mr-3 file:border-0 file:bg-primary file:px-2 file:py-1 file:text-primary-foreground`}
        />
      ) : (
        <Input
          {...common}
          type="text"
          readOnly={locked}
          autoComplete={
            field.profileKey === "name"
              ? "name"
              : field.profileKey === "email"
                ? "email"
                : "off"
          }
          defaultValue={
            field.profileKey ? profileValue(profile, field.profileKey) : ""
          }
          {...register(field.id)}
        />
      )}
      {error && (
        <p
          id={`${field.id}-error`}
          className="text-xs text-[var(--feedback-error)]"
        >
          {error}
        </p>
      )}
    </div>
  );
}
