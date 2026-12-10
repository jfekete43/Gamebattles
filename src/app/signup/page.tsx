import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignupForm } from "@/components/auth-forms";
import { AuthFormSkeleton, AuthShell } from "@/components/auth-shell";
import { getCurrentUser } from "@/lib/auth/session";
import { safeRedirectPath } from "@/lib/auth/validation";

export const metadata: Metadata = { title: "Sign up" };

type Props = PageProps<"/signup">;

export default function SignupPage({ searchParams }: Props) {
  return (
    <AuthShell
      title="Create your account"
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-brand-400 hover:text-brand-300">
            Log in
          </Link>
        </>
      }
    >
      <Suspense fallback={<AuthFormSkeleton fields={3} />}>
        <SignupGate searchParams={searchParams} />
      </Suspense>
    </AuthShell>
  );
}

async function SignupGate({ searchParams }: Pick<Props, "searchParams">) {
  const [{ next }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const destination = safeRedirectPath(next);
  if (user) redirect(destination);
  return <SignupForm next={destination} />;
}
