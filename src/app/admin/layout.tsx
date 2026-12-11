import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/skeletons";
import { Container } from "@/components/ui";
import { requireStaff } from "@/lib/auth/staff";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <StaffOnly>{children}</StaffOnly>
    </Suspense>
  );
}

/** Non-staff get a 404 for the whole admin area. Each page checks again for itself. */
async function StaffOnly({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return (
    <>
      <section className="border-b border-ink-800 bg-ink-900/40">
        <Container className="pt-8">
          <p className="text-sm font-semibold tracking-[0.18em] text-brand-400 uppercase">Staff</p>
          <h1 className="mt-1 font-display text-3xl font-bold text-white">Admin</h1>
          <AdminNav />
        </Container>
      </section>
      {children}
    </>
  );
}
