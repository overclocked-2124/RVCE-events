"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/src/components/ui/native-select";
import { platformFetch } from "@/src/lib/platform-api";

const schema = z.object({
  username: z.string().min(1, "Enter your admin username"),
  password: z.string().min(1, "Enter your password"),
});
type Values = z.infer<typeof schema>;

export function AdminPortal({
  initialView = "login",
}: {
  initialView?: "login" | "workspace";
}) {
  const [view, setView] = useState(initialView);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [clubs, setClubs] = useState<
    {
      id: string;
      slug: string;
      name: string;
      email: string;
      isActive: boolean;
    }[]
  >([]);
  const [venues, setVenues] = useState<{ id: string; name: string }[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>(
    [],
  );
  const [audits, setAudits] = useState<
    {
      id: string;
      action: string;
      targetId: string;
      createdAt: string;
      actorId: string;
      ipAddress?: string;
    }[]
  >([]);
  const [resetClub, setResetClub] = useState<string | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [studentEmail, setStudentEmail] = useState("");
  const [facultyEmail, setFacultyEmail] = useState("");
  const [targetPoints, setTargetPoints] = useState("");
  useEffect(() => {
    if (view !== "workspace") return;
    void Promise.all([
      platformFetch<
        {
          id: string;
          slug: string;
          name: string;
          email: string;
          isActive: boolean;
        }[]
      >("admin-clubs"),
      platformFetch<{ id: string; name: string }[]>("admin-venues"),
      platformFetch<{ id: string; name: string }[]>("admin-categories"),
      platformFetch<
        {
          id: string;
          action: string;
          targetId: string;
          createdAt: string;
          actorId: string;
          ipAddress?: string;
        }[]
      >("admin-audit"),
    ])
      .then(([c, v, k, a]) => {
        setClubs(c);
        setVenues(v);
        setCategories(k);
        setAudits(a);
      })
      .catch((error: unknown) =>
        setMessage(
          error instanceof Error ? error.message : "Could not load admin data.",
        ),
      );
  }, [view]);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({ resolver: zodResolver(schema) });
  async function signIn(values: Values) {
    setBusy(true);
    setMessage("");
    try {
      await platformFetch("admin-login", values);
      setView("workspace");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  }
  if (view === "login")
    return (
      <main className="mx-auto grid min-h-[80vh] max-w-6xl items-center gap-12 px-5 py-12 md:grid-cols-[1fr_420px] md:px-10">
        <section>
          <h1 className="mt-4 max-w-xl font-aalto text-5xl leading-tight sm:text-7xl">
            Campus operations, in one place.
          </h1>
          <p className="mt-6 max-w-lg leading-7 text-[var(--text-blush-muted)]">
            Manage club access, approved venues and categories, and review
            platform activity.
          </p>
        </section>
        <form
          onSubmit={handleSubmit(signIn)}
          className="rounded-2xl border border-[var(--border-blush)] bg-[var(--surface-dark)] p-6 sm:p-8"
        >
          <h2 className="font-aalto text-3xl">Admin sign in</h2>
          <label htmlFor="admin-user" className="mt-7 block text-sm">
            Username
          </label>
          <Input
            id="admin-user"
            autoComplete="username"
            {...register("username")}
            className="mt-2 h-11 w-full rounded-md border border-[var(--border-blush)] bg-transparent px-3 focus-visible:outline-2"
          />
          {errors.username && (
            <p className="mt-1 text-sm text-[var(--feedback-error)]">
              {errors.username.message}
            </p>
          )}
          <label htmlFor="admin-password" className="mt-5 block text-sm">
            Password
          </label>
          <Input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            {...register("password")}
            className="mt-2 h-11 w-full rounded-md border border-[var(--border-blush)] bg-transparent px-3 focus-visible:outline-2"
          />
          {errors.password && (
            <p className="mt-1 text-sm text-[var(--feedback-error)]">
              {errors.password.message}
            </p>
          )}
          {message && (
            <p
              role="alert"
              className="mt-4 text-sm text-[var(--feedback-error)]"
            >
              {message}
            </p>
          )}
          <Button type="submit" isLoading={busy} className="mt-7 h-11 w-full">
            Sign in
          </Button>
        </form>
      </main>
    );
  return (
    <main className="mx-auto min-h-screen max-w-7xl px-5 py-8 md:px-10">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="mt-2 font-aalto text-5xl">Campus operations</h1>
          <p className="mt-2 text-[var(--text-blush-muted)]">
            Provision clubs, maintain campus choices and inspect audit activity.
          </p>
        </div>
        <Button variant="outline" className="h-11 px-4" render={<Link href="/admin/analytics" />}>
          Institutional reporting
        </Button>
      </header>
      {message && (
        <p role="status" className="mt-4">
          {message}
        </p>
      )}
      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="border-t-2 border-[var(--text-blush)] pt-4">
          <h2 className="font-aalto text-3xl">Club accounts</h2>
          <form
            className="mt-4 grid gap-2 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const data = new FormData(form);
              try {
                await platformFetch("admin-club-save", {
                  slug: String(data.get("slug")),
                  name: String(data.get("name")),
                  email: String(data.get("email")),
                  password: String(data.get("password")),
                });
                setClubs(await platformFetch<Club[]>("admin-clubs"));
                form.reset();
              } catch (err) {
                setMessage(
                  err instanceof Error ? err.message : "Could not save club.",
                );
              }
            }}
          >
            <Input
              name="name"
              required
              placeholder="Club name"
              aria-label="Club name"
              className={field}
            />
            <Input
              name="slug"
              required
              placeholder="club-slug"
              aria-label="Club slug"
              className={field}
            />
            <Input
              name="email"
              required
              type="email"
              placeholder="Recovery email"
              aria-label="Recovery email"
              className={field}
            />
            <Input
              name="password"
              type="password"
              autoComplete="new-password"
              required
              minLength={12}
              placeholder="Initial password"
              aria-label="Initial password"
              className={field}
            />
            <Button className="sm:col-span-2">Provision club</Button>
          </form>
          <ul className="mt-5 divide-y divide-[var(--border-blush)] border-y border-[var(--border-blush)]">
            {clubs.map((club) => (
              <li
                key={club.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="text-sm">
                  {club.name}
                  <span className="ml-2 text-xs text-[var(--text-blush-muted)]">
                    {club.slug} · {club.email}
                  </span>
                </span>
                <div className="flex gap-2">
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setResetClub(resetClub === club.id ? null : club.id);
                      setResetPassword("");
                    }}
                  >
                    Reset password
                  </Button>
                  <Button
                    size="xs"
                    variant={club.isActive ? "destructive" : "outline"}
                    onClick={async () => {
                      try {
                        await platformFetch("admin-club-save", {
                          id: club.id,
                          slug: club.slug,
                          name: club.name,
                          email: club.email,
                          isActive: !club.isActive,
                        });
                        setClubs(await platformFetch<Club[]>("admin-clubs"));
                      } catch (err) {
                        setMessage(
                          err instanceof Error
                            ? err.message
                            : "Could not update club.",
                        );
                      }
                    }}
                  >
                    {club.isActive ? "Suspend" : "Reactivate"}
                  </Button>
                </div>
                {resetClub === club.id && (
                  <form
                    className="mt-3 flex w-full gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await platformFetch("admin-club-save", {
                          id: club.id,
                          slug: club.slug,
                          name: club.name,
                          email: club.email,
                          password: resetPassword,
                        });
                        setMessage("Club password reset.");
                        setResetClub(null);
                        setResetPassword("");
                      } catch (err) {
                        setMessage(
                          err instanceof Error ? err.message : "Reset failed.",
                        );
                      }
                    }}
                  >
                    <Input
                      type="password"
                      minLength={12}
                      required
                      aria-label={`New password for ${club.name}`}
                      placeholder="New temporary password (12+ characters)"
                      value={resetPassword}
                      onChange={(e) => setResetPassword(e.target.value)}
                      className={field}
                    />
                    <Button size="sm">Save password</Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className="border-t-2 border-[var(--text-blush)] pt-4">
          <h2 className="font-aalto text-3xl">Venues and categories</h2>
          <AdminList
            title="Venues"
            action="admin-venue-save"
            values={venues}
            onChange={setVenues}
          />
          <AdminList
            title="Categories"
            action="admin-category-save"
            values={categories}
            onChange={setCategories}
          />
        </section>
        <section className="border-t-2 border-[var(--text-blush)] pt-4">
          <h2 className="font-aalto text-3xl">Counselor assignment</h2>
          <p className="mt-2 text-sm text-[var(--text-blush-muted)]">
            Link a student to their RVCE faculty counselor.
          </p>
          <form
            className="mt-4 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await platformFetch("admin-assign", {
                  studentEmail,
                  facultyEmail,
                  ...(targetPoints
                    ? { targetPoints: Number(targetPoints) }
                    : {}),
                });
                setMessage("Counselor assignment saved.");
                setStudentEmail("");
                setFacultyEmail("");
                setTargetPoints("");
              } catch (err) {
                setMessage(
                  err instanceof Error
                    ? err.message
                    : "Could not save assignment.",
                );
              }
            }}
          >
            <Input
              required
              type="email"
              aria-label="Student email"
              placeholder="Student RVCE email"
              value={studentEmail}
              onChange={(e) => setStudentEmail(e.target.value)}
              className={field}
            />
            <Input
              required
              type="email"
              aria-label="Faculty email"
              placeholder="Faculty RVCE email"
              value={facultyEmail}
              onChange={(e) => setFacultyEmail(e.target.value)}
              className={field}
            />
            <label className="block text-sm">
              Point requirement
              <NativeSelect
                className="mt-2 w-full"
                value={targetPoints}
                onChange={(event) => setTargetPoints(event.target.value)}
              >
                <NativeSelectOption value="">
                  Keep current requirement
                </NativeSelectOption>
                <NativeSelectOption value="100">
                  100 points · standard entry
                </NativeSelectOption>
                <NativeSelectOption value="75">
                  75 points · verified lateral entry
                </NativeSelectOption>
              </NativeSelect>
            </label>
            <Button>Assign counselor</Button>
          </form>
        </section>
        <section className="border-t-2 border-[var(--text-blush)] pt-4 lg:col-span-2">
          <h2 className="font-aalto text-3xl">Audit activity</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-[var(--border-blush)] text-[var(--text-blush-muted)]">
                <tr>
                  <th className="py-2 font-normal">When</th>
                  <th className="font-normal">Action</th>
                  <th className="font-normal">Actor</th>
                  <th className="font-normal">Target</th>
                  <th className="font-normal">IP address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-blush)]">
                {audits.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-3">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                    <td>{entry.action}</td>
                    <td>{entry.actorId}</td>
                    <td>{entry.targetId}</td>
                    <td>{entry.ipAddress ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {audits.length === 0 && (
              <p className="py-4 text-sm text-[var(--text-blush-muted)]">
                No audit entries.
              </p>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
const field =
  "h-10 w-full rounded-md border border-[var(--border-blush)] bg-[var(--surface-dark)] px-3 text-sm";
type Club = {
  id: string;
  slug: string;
  name: string;
  email: string;
  isActive: boolean;
};
function AdminList({
  title,
  action,
  values,
  onChange,
}: {
  title: string;
  action: "admin-venue-save" | "admin-category-save";
  values: { id: string; name: string }[];
  onChange: (value: { id: string; name: string }[]) => void;
}) {
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const plural =
    action === "admin-venue-save" ? "admin-venues" : "admin-categories";
  async function reload() {
    onChange(await platformFetch<{ id: string; name: string }[]>(plural));
  }
  return (
    <div className="mt-6">
      <h3 className="font-sans-editorial text-sm">{title}</h3>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const name = String(new FormData(form).get("name") ?? "");
          try {
            await platformFetch(action, { name });
            await reload();
            form.reset();
            setError("");
          } catch (failure) {
            setError(
              failure instanceof Error ? failure.message : "Could not save.",
            );
          }
        }}
      >
        <input
          name="name"
          required
          aria-label={`New ${title.toLowerCase().slice(0, -1)}`}
          placeholder={`Add ${title.toLowerCase().slice(0, -1)}`}
          className={field}
        />
        <Button size="sm">Add</Button>
      </form>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--feedback-error)]">
          {error}
        </p>
      )}
      <ul className="mt-3 space-y-2">
        {values.map((value) => (
          <li
            key={value.id}
            className="border-b border-[var(--border-blush)] py-2 text-sm"
          >
            {editing === value.id ? (
              <form
                className="flex gap-2"
                onSubmit={async (event) => {
                  event.preventDefault();
                  try {
                    await platformFetch(action, {
                      id: value.id,
                      name: editName,
                    });
                    await reload();
                    setEditing(null);
                    setError("");
                  } catch (failure) {
                    setError(
                      failure instanceof Error
                        ? failure.message
                        : "Could not update.",
                    );
                  }
                }}
              >
                <Input
                  aria-label={`Edit ${value.name}`}
                  required
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className={field}
                />
                <Button size="xs">Save</Button>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => setEditing(null)}
                >
                  Cancel
                </Button>
              </form>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span>{value.name}</span>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setEditing(value.id);
                    setEditName(value.name);
                  }}
                >
                  Edit
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
