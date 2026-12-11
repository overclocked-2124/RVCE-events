"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Textarea } from "@/src/components/ui/textarea";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/src/components/ui/native-select";
import { platformFetch, uploadAsset } from "@/src/lib/platform-api";

type Field = {
  id: string;
  label: string;
  type: "shortText" | "longText" | "select" | "radio" | "checkbox" | "file";
  required: boolean;
  options?: string[];
  profileKey?: "name" | "usn" | "email" | "department" | "phone";
};
type AgendaSession = {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  venueName?: string;
  description?: string;
};
type EventData = {
  id: string;
  title: string;
  description: string;
  coverImageUrl?: string;
  category: string;
  tags: string[];
  venueName: string;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  capacity: number;
  waitlistEnabled: boolean;
  isPaid: boolean;
  feeAmount: number;
  upiId?: string;
  upiQrImageUrl?: string;
  aicteEligible: boolean;
  aictePoints: number;
  aicteCategory?: string;
  attendanceRequired: boolean;
  formSchema: Field[];
  agenda?: AgendaSession[];
  status: "DRAFT" | "PUBLISHED" | "CANCELLED";
};
type Options = {
  venues: { id: string; name: string }[];
  categories: { id: string; name: string }[];
};
const schema = z.object({
  title: z.string().min(3, "Enter at least 3 characters"),
  description: z.string().min(10, "Add a short event description"),
  category: z.string().min(1, "Choose a category"),
  venueName: z.string().min(1, "Choose a venue"),
  startTime: z.string().min(1, "Choose a start time"),
  endTime: z.string().min(1, "Choose an end time"),
  registrationDeadline: z.string().min(1, "Choose a registration deadline"),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1"),
  feeAmount: z.coerce.number().min(0),
  upiId: z.string().optional(),
  aictePoints: z.coerce.number().min(0),
  aicteCategory: z.string().optional(),
});
type Values = z.infer<typeof schema>;
const defaults: Field[] = [
  {
    id: "profile-name",
    label: "Full name",
    type: "shortText",
    required: true,
    profileKey: "name",
  },
  {
    id: "profile-usn",
    label: "USN",
    type: "shortText",
    required: true,
    profileKey: "usn",
  },
  {
    id: "profile-email",
    label: "Email address",
    type: "shortText",
    required: true,
    profileKey: "email",
  },
  {
    id: "profile-phone",
    label: "Phone number",
    type: "shortText",
    required: false,
    profileKey: "phone",
  },
  {
    id: "profile-department",
    label: "Department",
    type: "shortText",
    required: false,
    profileKey: "department",
  },
];
const control =
  "w-full border-[var(--border-blush)] bg-[var(--surface-dark)] text-[var(--text-blush)]";

const campusTime = new Intl.DateTimeFormat("en-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function localDate(value?: string) {
  if (!value) return "";
  const parts = Object.fromEntries(
    campusTime
      .formatToParts(new Date(value))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
function toInstant(value: string) {
  return new Date(`${value}+05:30`).toISOString();
}

export function EventEditor({ initialEvent }: { initialEvent?: EventData }) {
  const router = useRouter();
  const [options, setOptions] = useState<Options>({
    venues: [],
    categories: [],
  });
  const [fields, setFields] = useState<Field[]>(
    initialEvent?.formSchema ?? defaults,
  );
  const [agenda, setAgenda] = useState<AgendaSession[]>(() =>
    (initialEvent?.agenda ?? []).map((session) => ({
      ...session,
      startTime: localDate(session.startTime),
      endTime: localDate(session.endTime),
    })),
  );
  const [coverUrl, setCoverUrl] = useState(initialEvent?.coverImageUrl ?? "");
  const [qrUrl, setQrUrl] = useState(initialEvent?.upiQrImageUrl ?? "");
  const [waitlist, setWaitlist] = useState(
    initialEvent?.waitlistEnabled ?? false,
  );
  const [paid, setPaid] = useState(initialEvent?.isPaid ?? false);
  const [aicte, setAicte] = useState(initialEvent?.aicteEligible ?? false);
  const [attendance, setAttendance] = useState(
    initialEvent?.attendanceRequired ?? false,
  );
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<z.input<typeof schema>, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: initialEvent
      ? {
          ...initialEvent,
          venueName: initialEvent.venueName,
          startTime: localDate(initialEvent.startTime),
          endTime: localDate(initialEvent.endTime),
          registrationDeadline: localDate(initialEvent.registrationDeadline),
          upiId: initialEvent.upiId ?? "",
          aicteCategory: initialEvent.aicteCategory ?? "",
        }
      : { capacity: 100, feeAmount: 0, aictePoints: 0 },
  });
  useEffect(() => {
    void platformFetch<Options>("catalog-options")
      .then(setOptions)
      .catch((error: unknown) => setFeedback(String(error)));
  }, []);
  function setField(index: number, patch: Partial<Field>) {
    setFields((current) =>
      current.map((field, i) => (i === index ? { ...field, ...patch } : field)),
    );
  }
  function addField() {
    setFields((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        label: "",
        type: "shortText",
        required: false,
      },
    ]);
  }
  async function upload(file: File | undefined, purpose: "cover" | "upi") {
    if (!file) return;
    setBusy(true);
    setFeedback("");
    try {
      const url = await uploadAsset(file, purpose);
      if (purpose === "cover") setCoverUrl(url);
      else setQrUrl(url);
    } catch (error) {
      setFeedback(String(error));
    } finally {
      setBusy(false);
    }
  }
  function input(values: Values) {
    return {
      ...(initialEvent ? { id: initialEvent.id } : {}),
      title: values.title,
      description: values.description,
      coverImageUrl: coverUrl || undefined,
      category: values.category,
      tags: initialEvent?.tags ?? [],
      venueName: values.venueName,
      startTime: toInstant(values.startTime),
      endTime: toInstant(values.endTime),
      registrationDeadline: toInstant(values.registrationDeadline),
      capacity: values.capacity,
      waitlistEnabled: waitlist,
      isPaid: paid,
      feeAmount: paid ? values.feeAmount : 0,
      ...(paid ? { upiId: values.upiId, upiQrImageUrl: qrUrl } : {}),
      aicteEligible: aicte,
      aictePoints: aicte ? values.aictePoints : 0,
      aicteCategory: aicte ? values.aicteCategory : undefined,
      attendanceRequired: attendance || aicte,
      formSchema: fields,
      agenda: agenda.map((session) => ({
        ...session,
        startTime: toInstant(session.startTime),
        endTime: toInstant(session.endTime),
      })),
    };
  }
  async function save(values: Values, publishNow: boolean) {
    if (
      agenda.some(
        ({ title, startTime, endTime }) =>
          !title.trim() || !startTime || !endTime,
      )
    ) {
      setFeedback("Add a title, start time, and end time for each session.");
      return;
    }
    setBusy(true);
    setFeedback("");
    try {
      const saved = await platformFetch<EventData>("club-save", input(values));
      if (publishNow) await platformFetch("club-publish", { id: saved.id });
      router.push(`/club/events/${saved.id}`);
    } catch (error) {
      setFeedback(String(error));
    } finally {
      setBusy(false);
    }
  }
  const fieldError = (name: keyof Values) => {
    const error = (errors as Record<string, { message?: string } | undefined>)[
      name
    ];
    return error?.message ? String(error.message) : null;
  };
  return (
    <main className="mx-auto max-w-6xl px-5 py-9 md:px-10">
      <header className="border-b border-[var(--border-blush)] pb-6">
        <a href="/club/portal" className="text-sm underline underline-offset-4">
          ← Club workspace
        </a>
        <h1 className="mt-2 font-aalto text-5xl">
          {initialEvent ? "Edit event" : "Create an event"}
        </h1>
        <p className="mt-2 text-[var(--text-blush-muted)]">
          Shape the event details, then publish directly to the campus listing.
        </p>
      </header>
      <form
        onSubmit={handleSubmit((values) => save(values, false))}
        className="mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px]"
      >
        <div className="space-y-9">
          <section className="space-y-5">
            <h2 className="font-aalto text-3xl">Event details</h2>
            <label className="block text-sm">
              Event title
              <Input
                {...register("title")}
                className={`${control} mt-2 h-11`}
                aria-invalid={!!errors.title}
              />
              {fieldError("title") && <Error>{fieldError("title")}</Error>}
            </label>
            <label className="block text-sm">
              Description
              <Textarea
                {...register("description")}
                rows={4}
                className={`${control} mt-2`}
              />
              {fieldError("description") && (
                <Error>{fieldError("description")}</Error>
              )}
            </label>
            <label className="block text-sm">
              Cover image
              <input
                type="file"
                accept="image/*"
                onChange={(event) =>
                  void upload(event.target.files?.[0], "cover")
                }
                className="mt-2 block w-full text-sm"
              />
              {coverUrl && (
                <Image
                  src={coverUrl}
                  alt="Event cover preview"
                  width={720}
                  height={320}
                  unoptimized
                  className="mt-3 max-h-48 w-full rounded-md object-cover"
                />
              )}
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block text-sm">
                Category
                <NativeSelect {...register("category")} className="mt-2 w-full">
                  <NativeSelectOption value="">
                    Choose category
                  </NativeSelectOption>
                  {initialEvent?.category &&
                    !options.categories.some(
                      ({ name }) => name === initialEvent.category,
                    ) && (
                      <NativeSelectOption value={initialEvent.category}>
                        {initialEvent.category}
                      </NativeSelectOption>
                    )}
                  {options.categories.map((item) => (
                    <NativeSelectOption key={item.id} value={item.name}>
                      {item.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {fieldError("category") && (
                  <Error>{fieldError("category")}</Error>
                )}
              </label>
              <label className="block text-sm">
                Venue
                <NativeSelect
                  {...register("venueName")}
                  className="mt-2 w-full"
                >
                  <NativeSelectOption value="">Choose venue</NativeSelectOption>
                  {initialEvent?.venueName &&
                    !options.venues.some(
                      ({ name }) => name === initialEvent.venueName,
                    ) && (
                      <NativeSelectOption value={initialEvent.venueName}>
                        {initialEvent.venueName}
                      </NativeSelectOption>
                    )}
                  {options.venues.map((item) => (
                    <NativeSelectOption key={item.id} value={item.name}>
                      {item.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {fieldError("venueName") && (
                  <Error>{fieldError("venueName")}</Error>
                )}
              </label>
              <DateField
                label="Starts (IST)"
                name="startTime"
                register={register}
                error={fieldError("startTime")}
              />
              <DateField
                label="Ends (IST)"
                name="endTime"
                register={register}
                error={fieldError("endTime")}
              />
              <DateField
                label="Registration closes (IST)"
                name="registrationDeadline"
                register={register}
                error={fieldError("registrationDeadline")}
              />
              <label className="block text-sm">
                Capacity
                <Input
                  type="number"
                  min="1"
                  {...register("capacity")}
                  className={`${control} mt-2 h-11`}
                />
                {fieldError("capacity") && (
                  <Error>{fieldError("capacity")}</Error>
                )}
              </label>
            </div>
            <Check
              checked={waitlist}
              onChange={setWaitlist}
              title="Enable waitlist"
              detail="Keep accepting interest after capacity is reached."
            />
          </section>
          <section
            className="border-t border-[var(--border-blush)] pt-6"
            aria-labelledby="agenda-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 id="agenda-heading" className="font-aalto text-3xl">
                  Event agenda
                </h2>
                <p className="mt-1 text-sm text-[var(--text-blush-muted)]">
                  Add sessions within the event dates. Times use India Standard
                  Time, and parallel tracks may overlap.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={agenda.length >= 100}
                onClick={() =>
                  setAgenda((items) => [
                    ...items,
                    {
                      id: crypto.randomUUID(),
                      title: "",
                      startTime: "",
                      endTime: "",
                    },
                  ])
                }
              >
                Add session
              </Button>
            </div>
            {agenda.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--text-blush-muted)]">
                No sessions added. The event dates remain the main schedule.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {agenda.map((session, index) => (
                  <article
                    key={session.id}
                    className="grid gap-3 border border-[var(--border-blush)] bg-[var(--surface-dark)] p-4 sm:grid-cols-2"
                  >
                    <label className="text-sm sm:col-span-2">
                      Session title
                      <Input
                        required
                        value={session.title}
                        onChange={(e) =>
                          setAgenda((items) =>
                            items.map((item, i) =>
                              i === index
                                ? { ...item, title: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className={`${control} mt-2 h-10`}
                      />
                    </label>
                    <label className="text-sm">
                      Starts (IST)
                      <Input
                        required
                        type="datetime-local"
                        value={session.startTime}
                        onChange={(e) =>
                          setAgenda((items) =>
                            items.map((item, i) =>
                              i === index
                                ? { ...item, startTime: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className={`${control} mt-2 h-10`}
                      />
                    </label>
                    <label className="text-sm">
                      Ends (IST)
                      <Input
                        required
                        type="datetime-local"
                        value={session.endTime}
                        onChange={(e) =>
                          setAgenda((items) =>
                            items.map((item, i) =>
                              i === index
                                ? { ...item, endTime: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className={`${control} mt-2 h-10`}
                      />
                    </label>
                    <label className="text-sm">
                      Venue (optional)
                      <Input
                        value={session.venueName ?? ""}
                        onChange={(e) =>
                          setAgenda((items) =>
                            items.map((item, i) =>
                              i === index
                                ? { ...item, venueName: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className={`${control} mt-2 h-10`}
                      />
                    </label>
                    <label className="text-sm">
                      Description (optional)
                      <Input
                        value={session.description ?? ""}
                        onChange={(e) =>
                          setAgenda((items) =>
                            items.map((item, i) =>
                              i === index
                                ? { ...item, description: e.target.value }
                                : item,
                            ),
                          )
                        }
                        className={`${control} mt-2 h-10`}
                      />
                    </label>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      className="sm:col-span-2 sm:justify-self-end"
                      onClick={() =>
                        setAgenda((items) =>
                          items.filter((_, i) => i !== index),
                        )
                      }
                    >
                      Remove session
                    </Button>
                  </article>
                ))}
              </div>
            )}
          </section>
          <section className="border-t border-[var(--border-blush)] pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-aalto text-3xl">Registration form</h2>
                <p className="mt-1 text-sm text-[var(--text-blush-muted)]">
                  Profile details are filled from the student account and may be
                  removed.
                </p>
              </div>
              <Button type="button" variant="outline" onClick={addField}>
                Add question
              </Button>
            </div>
            <div className="mt-5 space-y-3">
              {fields.map((field, index) => (
                <article
                  key={field.id}
                  className="border border-[var(--border-blush)] bg-[var(--surface-dark)] p-4"
                >
                  <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
                    {field.profileKey ? (
                      <div>
                        <p className="text-sm">{field.label}</p>
                        <p className="mt-1 text-xs text-[var(--text-blush-muted)]">
                          Prefilled from student profile
                        </p>
                      </div>
                    ) : (
                      <label className="text-sm">
                        Question label
                        <Input
                          value={field.label}
                          onChange={(e) =>
                            setField(index, { label: e.target.value })
                          }
                          className={`${control} mt-2 h-10`}
                        />
                      </label>
                    )}
                    <label className="text-sm">
                      Answer type
                      <NativeSelect
                        disabled={!!field.profileKey}
                        value={field.type}
                        onChange={(e) =>
                          setField(index, {
                            type: e.target.value as Field["type"],
                            options: ["select", "radio", "checkbox"].includes(
                              e.target.value,
                            )
                              ? (field.options ?? [""])
                              : undefined,
                          })
                        }
                        className="mt-2 w-full"
                      >
                        <NativeSelectOption value="shortText">
                          Short text
                        </NativeSelectOption>
                        <NativeSelectOption value="longText">
                          Paragraph
                        </NativeSelectOption>
                        <NativeSelectOption value="select">
                          Dropdown
                        </NativeSelectOption>
                        <NativeSelectOption value="radio">
                          Single choice
                        </NativeSelectOption>
                        <NativeSelectOption value="checkbox">
                          Checkboxes
                        </NativeSelectOption>
                        <NativeSelectOption value="file">
                          File upload
                        </NativeSelectOption>
                      </NativeSelect>
                    </label>
                  </div>
                  {field.options && (
                    <label className="mt-3 block text-sm">
                      Options, one per line
                      <textarea
                        value={field.options.join("\n")}
                        onChange={(e) =>
                          setField(index, {
                            options: e.target.value.split("\n"),
                          })
                        }
                        rows={3}
                        className="mt-2 w-full rounded-md border border-[var(--border-blush)] bg-transparent p-2"
                      />
                    </label>
                  )}
                  <div className="mt-3 flex items-center justify-between">
                    <Check
                      checked={field.required}
                      onChange={(required) => setField(index, { required })}
                      title="Required"
                      detail="Attendees must answer this question."
                    />
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        setFields((current) =>
                          current.filter((_, i) => i !== index),
                        )
                      }
                    >
                      Remove field
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          </section>
          <section className="border-t border-[var(--border-blush)] pt-6">
            <h2 className="font-aalto text-3xl">Payments and attendance</h2>
            <Check
              checked={paid}
              onChange={setPaid}
              title="Paid event"
              detail="Collect a fee and request payment proof during registration."
            />
            {paid && (
              <div className="mt-4 grid gap-4 border-l border-[var(--border-blush)] pl-4 sm:grid-cols-2">
                <label className="text-sm">
                  Fee in rupees
                  <Input
                    type="number"
                    min="1"
                    {...register("feeAmount")}
                    className={`${control} mt-2 h-11`}
                  />
                </label>
                <label className="text-sm">
                  UPI ID
                  <Input
                    {...register("upiId")}
                    className={`${control} mt-2 h-11`}
                    placeholder="club@upi"
                  />
                </label>
                <label className="text-sm sm:col-span-2">
                  UPI QR image
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(event) =>
                      void upload(event.target.files?.[0], "upi")
                    }
                    className="mt-2 block w-full text-sm"
                  />
                  {qrUrl && (
                    <Image
                      src={qrUrl}
                      alt="UPI QR preview"
                      width={240}
                      height={240}
                      unoptimized
                      className="mt-3 max-h-44 w-auto object-contain"
                    />
                  )}
                </label>
              </div>
            )}
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <Check
                checked={aicte}
                onChange={(value) => {
                  setAicte(value);
                  if (value) setAttendance(true);
                }}
                title="AICTE activity points"
                detail="Award points after verified attendance."
              />
              <Check
                checked={attendance || aicte}
                onChange={setAttendance}
                disabled={aicte}
                title="Track attendance"
                detail={
                  aicte
                    ? "Required while AICTE points are enabled."
                    : "Enable event staff check-in."
                }
              />
            </div>
            {aicte && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <label className="text-sm">
                  Points
                  <Input
                    type="number"
                    min="1"
                    {...register("aictePoints")}
                    className={`${control} mt-2 h-11`}
                  />
                </label>
                <label className="text-sm">
                  AICTE category
                  <NativeSelect
                    {...register("aicteCategory")}
                    className="mt-2 w-full"
                  >
                    <NativeSelectOption value="">
                      Choose category
                    </NativeSelectOption>
                    {[
                      "Technical",
                      "Societal",
                      "Environmental",
                      "Community Service",
                      "Entrepreneurship",
                      "Sports and Culture",
                    ].map((category) => (
                      <NativeSelectOption key={category} value={category}>
                        {category}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </label>
              </div>
            )}
          </section>
        </div>
        <aside className="h-fit border-t-2 border-[var(--text-blush)] pt-4 lg:sticky lg:top-6">
          <h2 className="font-aalto text-2xl">
            {initialEvent?.status ?? "Ready to share?"}
          </h2>
          <p className="mt-3 text-sm leading-6 text-[var(--text-blush-muted)]">
            Save as a draft to keep working, or publish for RVCE students now.
          </p>
          {feedback && (
            <p role="status" className="mt-4 text-sm">
              {feedback}
            </p>
          )}
          <Button type="submit" isLoading={busy} className="mt-6 w-full">
            {initialEvent?.status === "PUBLISHED"
              ? "Save changes"
              : "Save draft"}
          </Button>
          {initialEvent?.status !== "PUBLISHED" && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              className="mt-2 w-full"
              onClick={handleSubmit((values) => save(values, true))}
            >
              Publish event
            </Button>
          )}
        </aside>
      </form>
    </main>
  );
}
function Error({ children }: { children: React.ReactNode }) {
  return (
    <span className="mt-1 block text-sm text-[var(--feedback-error)]">
      {children}
    </span>
  );
}
function DateField({
  label,
  name,
  register,
  error,
}: {
  label: string;
  name: "startTime" | "endTime" | "registrationDeadline";
  register: ReturnType<
    typeof useForm<z.input<typeof schema>, unknown, Values>
  >["register"];
  error: string | null;
}) {
  return (
    <label className="block text-sm">
      {label}
      <Input
        type="datetime-local"
        {...register(name)}
        className={`${control} mt-2 h-11`}
      />
      {error && <Error>{error}</Error>}
    </label>
  );
}
function Check({
  checked,
  onChange,
  title,
  detail,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  title: string;
  detail: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 size-4 accent-[var(--text-blush)]"
      />
      <span>
        <span className="text-sm">{title}</span>
        <span className="mt-1 block text-sm text-[var(--text-blush-muted)]">
          {detail}
        </span>
      </span>
    </label>
  );
}
