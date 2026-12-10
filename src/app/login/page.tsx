import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth-forms";
import { AuthFormSkeleton, AuthShell } from "@/components/auth-shell";
import { getCurrentUser } from "@/lib/auth/session";
import { safeRedirectPath } from "@/lib/auth/validation";

export const metadata: Metadata = { title: "Log in" };

type Props = PageProps<"/login">;

export default function LoginPage({ searchParams }: Props) {
  return (
    <AuthShell
      title="Welcome back"
      footer={
        <>
          New here?{" "}
          <Link href="/signup" className="font-semibold text-brand-400 hover:text-brand-300">
            Create a free account
          </Link>
        </>
      }
    >
      <Suspense fallback={<AuthFormSkeleton fields={2} />}>
        <LoginGate searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

/** Reads the request, so it sits inside Suspense. Signed-in visitors skip the form. */
async function LoginGate({ searchParams }: Pick<Props, "searchParams">) {
  const [{ next }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const destination = safeRedirectPath(next);
  if (user) redirect(destination);
  return <LoginForm next={destination} />;
}
