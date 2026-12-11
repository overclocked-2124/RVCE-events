"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/src/components/ui/button";
import { Textarea } from "@/src/components/ui/textarea";

const feedbackSchema = z.object({
  rating: z.number().int().min(1, "Choose a rating from 1 to 5.").max(5),
  comment: z
    .string()
    .max(1000, "Keep feedback to 1000 characters or fewer.")
    .optional(),
});

export type FeedbackValues = z.infer<typeof feedbackSchema>;

export function FeedbackForm({
  eventTitle,
  onSubmit,
  disabled = false,
}: {
  eventTitle: string;
  onSubmit: (values: FeedbackValues) => Promise<void>;
  disabled?: boolean;
}) {
  const [submitError, setSubmitError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<FeedbackValues>({
    resolver: zodResolver(feedbackSchema),
    defaultValues: { rating: 0, comment: "" },
  });
  const rating = useWatch({ control, name: "rating" });
  const comment = useWatch({ control, name: "comment" }) ?? "";

  async function save(values: FeedbackValues) {
    setSubmitError("");
    try {
      await onSubmit({
        ...values,
        comment: values.comment?.trim() || undefined,
      });
      setSubmitted(true);
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : "Feedback could not be saved. Try again.",
      );
    }
  }

  if (submitted)
    return (
      <section
        aria-live="polite"
        className="border-y border-[var(--border-blush)] py-8"
      >
        <h2 className="font-aalto text-3xl">Thanks for sharing</h2>
        <p className="mt-2 text-sm text-[var(--text-blush-muted)]">
          Your feedback for {eventTitle} has been recorded.
        </p>
      </section>
    );

  return (
    <form className="max-w-2xl" onSubmit={handleSubmit(save)} noValidate>
      <fieldset disabled={disabled || isSubmitting}>
        <legend className="text-sm font-medium">
          How would you rate this event?
        </legend>
        <div className="mt-3 flex gap-2" role="group" aria-label="Event rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-label={`${value} ${value === 1 ? "star" : "stars"}`}
              aria-pressed={rating === value}
              onClick={() =>
                setValue("rating", value, {
                  shouldValidate: true,
                  shouldDirty: true,
                })
              }
              className={`flex size-11 items-center justify-center border text-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--border-blush-strong)] ${
                rating >= value
                  ? "border-[var(--text-blush)] bg-[var(--text-blush)] text-[var(--bg-cobalt)]"
                  : "border-[var(--border-blush)] text-[var(--text-blush-muted)] hover:border-[var(--border-blush-strong)]"
              }`}
            >
              <Star
                aria-hidden="true"
                className={`size-5 ${rating >= value ? "fill-current" : ""}`}
              />
            </button>
          ))}
        </div>
        <input type="hidden" {...register("rating", { valueAsNumber: true })} />
        {errors.rating && (
          <p role="alert" className="mt-2 text-sm text-[var(--feedback-error)]">
            {errors.rating.message}
          </p>
        )}
        <label
          htmlFor="feedback-comment"
          className="mt-6 block text-sm font-medium"
        >
          What stood out?{" "}
          <span className="font-normal text-[var(--text-blush-muted)]">
            (optional)
          </span>
        </label>
        <Textarea
          id="feedback-comment"
          rows={4}
          maxLength={1000}
          placeholder="Share a note for the event team"
          aria-invalid={Boolean(errors.comment)}
          className="mt-2 min-h-28 border-[var(--border-blush)] bg-[var(--surface-dark)] text-[var(--text-blush)] placeholder:text-[var(--text-blush-muted)] focus-visible:border-[var(--border-blush-strong)] focus-visible:ring-[var(--border-blush-strong)]/40"
          {...register("comment")}
        />
        <div className="mt-1 flex justify-between gap-3 text-xs text-[var(--text-blush-muted)]">
          {errors.comment ? (
            <p role="alert" className="text-[var(--feedback-error)]">
              {errors.comment.message}
            </p>
          ) : (
            <span>Your note is shared with the event club.</span>
          )}
          <span className="tabular-nums">{comment.length}/1000</span>
        </div>
      </fieldset>
      {submitError && (
        <p role="alert" className="mt-4 text-sm text-[var(--feedback-error)]">
          {submitError}
        </p>
      )}
      <Button
        type="submit"
        disabled={disabled || isSubmitting}
        isLoading={isSubmitting}
        className="mt-5"
      >
        Send feedback
      </Button>
    </form>
  );
}
