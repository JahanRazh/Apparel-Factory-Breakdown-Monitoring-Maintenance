import React from "react";
import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/firebase/auth-server";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  const session = await getServerSession();
  if (session) {
    redirect("/dashboard");
  }

  return <ForgotPasswordForm />;
}
