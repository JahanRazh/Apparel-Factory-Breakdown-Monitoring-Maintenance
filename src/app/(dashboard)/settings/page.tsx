import React from "react";
import { requireServerSession } from "@/lib/firebase/auth-server";
import { getSystemSettings } from "@/lib/repositories/settings-repository";
import { SettingsClient } from "@/components/settings/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireServerSession(["super_admin"]);
  const settings = await getSystemSettings();
  return <SettingsClient initialSettings={settings} />;
}
