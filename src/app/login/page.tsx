import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getSessionUser, SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { cookies } from "next/headers";
import { consumeRateLimit, resetRateLimit } from "@/lib/rate-limit";
import { LoginFormClient } from "@/components/LoginFormClient";
import { LoginMemoryGallery } from "@/components/LoginMemoryGallery";

export const dynamic = "force-dynamic";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(254),
  password: z.string().min(1, "Password is required.").max(72)
    .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password is too long."),
  next: z.string().max(2048).optional(),
});

const dummyPasswordHash = "$2b$12$l3w8PXM/mIc0XW3NrF1Jt.i0KCT3MZwuRjh5zLKAb74UhKun.mYLi";

async function authenticateUser(
  _prevState: { error?: string } | null,
  formData: FormData
): Promise<{ error?: string }> {
  "use server";

  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next"),
  });

  if (!parsed.success) {
    return { error: "Invalid email or password." };
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const rateKey = `login:${normalizedEmail}`;
  const globalRate = consumeRateLimit("login:global", 120, 60_000);
  if (!globalRate.allowed) return { error: "Too many sign-in attempts. Please try again later." };
  const rate = consumeRateLimit(rateKey, 8, 15 * 60 * 1000);
  if (!rate.allowed) return { error: "Too many sign-in attempts. Please try again later." };

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  const passwordValid = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? dummyPasswordHash);
  if (!user || !user.active || !passwordValid) {
    return { error: "Invalid email or password." };
  }

  resetRateLimit(rateKey);

  const token = await signSessionToken({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
  });

  const candidate = parsed.data.next;
  const destination = candidate && candidate.startsWith("/") && !candidate.startsWith("//") &&
    !candidate.includes("\\") && !/[\r\n]/.test(candidate) ? candidate : "/dashboard";

  redirect(destination);
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const existing = await getSessionUser();
  if (existing) {
    redirect("/dashboard");
  }

  const params = await searchParams;

  return (
    <main className="min-h-screen bg-[#09090b] text-white lg:grid lg:grid-cols-[minmax(420px,0.82fr)_1.18fr]">
      <section className="relative z-10 flex min-h-[80vh] items-center justify-center px-5 py-10 sm:px-10 lg:min-h-screen lg:px-12 xl:px-20">
        <div className="w-full max-w-md">
          <div className="panel-card rounded-3xl p-6 shadow-2xl shadow-black/40 sm:p-9">
            <div className="mb-8">
              <img
                src="/images.jpeg"
                alt="Body Tone Gym logo"
                className="mb-5 h-20 w-20 rounded-2xl object-cover"
              />
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.24em] text-red-400">
                South Africa · Est. 2024
              </p>
              <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-white sm:text-5xl">
                Welcome back
              </h1>
              <p className="mt-2 text-sm text-zinc-400">Staff &amp; Owner Sign In</p>
            </div>
            <LoginForm nextPath={params.next ?? "/dashboard"} onLogin={authenticateUser} />
          </div>
          <p className="mt-6 text-center text-xs text-zinc-600">Body Tone Gym · Train with purpose</p>
        </div>
      </section>

      <aside className="relative flex min-h-[50vh] overflow-hidden border-t border-white/5 bg-[#111113] p-5 sm:p-10 lg:min-h-screen lg:items-center lg:justify-center lg:border-l lg:border-t-0 xl:p-16">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_55%_45%,rgba(239,68,68,0.12),transparent_58%)]" />
        <div className="relative w-full max-w-3xl">
          <div className="mb-8 flex items-end justify-between gap-6">
            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.28em] text-red-400">Stronger together</p>
              <h2 className="font-display text-4xl font-bold uppercase leading-tight xl:text-5xl">The work.<br />The people.<br />The progress.</h2>
            </div>
            <div className="hidden h-14 w-14 shrink-0 rounded-full border border-red-500/30 bg-red-500/10 sm:block" />
          </div>
          <LoginMemoryGallery />
          <p className="mt-6 text-sm text-zinc-500">A community built one session at a time.</p>
        </div>
      </aside>
    </main>
  );
}

function LoginForm({
  nextPath,
  onLogin,
}: {
  nextPath: string;
  onLogin: (
    prevState: { error?: string } | null,
    formData: FormData
  ) => Promise<{ error?: string }>;
}) {
  // Client wrapper below keeps form state crisp with React useActionState
  return <LoginFormClient nextPath={nextPath} onLogin={onLogin} />;
}

// Inline client component via separate file is cleaner in Next.js App Router;
// see src/components/LoginFormClient.tsx right below.
