"use client";

import React, { useState } from "react";
import { Check, Loader2, Plus, X } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { PageHeader } from "@/components/ui/PageHeader";
import { AlertBanner } from "@/components/ui/AlertBanner";
import type { SupportedLanguage } from "@/types/auth";
import type {
  AssignmentMode,
  SystemSettingsDocument,
} from "@/types/firestore";

interface SettingsClientProps {
  initialSettings: SystemSettingsDocument;
}

export function SettingsClient({ initialSettings }: SettingsClientProps) {
  const { dict } = useLanguage();
  const [form, setForm] = useState<SystemSettingsDocument>(initialSettings);
  const [newMachineType, setNewMachineType] = useState("");
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);

  const handleAddMachineType = () => {
    const trimmed = newMachineType.trim();
    if (!trimmed) return;
    if (
      form.machineTypes.some(
        (t) => t.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      setNewMachineType("");
      return;
    }
    setForm((prev) => ({
      ...prev,
      machineTypes: [...prev.machineTypes, trimmed],
    }));
    setNewMachineType("");
  };

  const handleRemoveMachineType = (type: string) => {
    if (form.machineTypes.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      machineTypes: prev.machineTypes.filter((item) => item !== type),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          factoryName: form.factoryName.trim(),
          systemAbbreviation: form.systemAbbreviation.trim(),
          defaultLanguage: form.defaultLanguage,
          machineTypes: form.machineTypes,
          assignmentMode: form.assignmentMode || "automatic",
          assignmentWeights: form.assignmentWeights,
          assignmentTimeoutMinutes: form.assignmentTimeoutMinutes,
          requireSupervisorVerification: form.requireSupervisorVerification,
          autoAssignmentEnabled: form.assignmentMode !== "manual",
        }),
      });
      const data = (await res.json()) as {
        settings?: SystemSettingsDocument;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        setBanner({
          variant: "error",
          message: data.error || "Failed to save system settings.",
        });
        return;
      }
      setForm(data.settings);
      setBanner({ variant: "success", message: dict.settings.savedSuccess });
    } catch {
      setBanner({
        variant: "error",
        message: "Network error while saving settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={dict.settings.title} subtitle={dict.settings.subtitle} />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Factory Profile */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {dict.settings.factorySection}
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.settings.factoryName}
              </label>
              <input
                type="text"
                required
                value={form.factoryName}
                onChange={(e) =>
                  setForm((p) => ({ ...p, factoryName: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.settings.systemAbbreviation}
              </label>
              <input
                type="text"
                required
                value={form.systemAbbreviation}
                onChange={(e) =>
                  setForm((p) => ({ ...p, systemAbbreviation: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.settings.defaultLanguage}
              </label>
              <select
                value={form.defaultLanguage}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    defaultLanguage: e.target.value as SupportedLanguage,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="en">{dict.common.english}</option>
                <option value="si">{dict.common.sinhala}</option>
              </select>
            </div>
          </div>
        </section>

        {/* Configurable Machine Types */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {dict.settings.machineTypesSection}
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {dict.settings.machineTypesHint}
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            {form.machineTypes.map((type) => (
              <span
                key={type}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {type}
                {form.machineTypes.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMachineType(type)}
                    aria-label={`Remove ${type}`}
                    className="rounded-full p-0.5 text-slate-400 hover:bg-slate-200 hover:text-red-600 dark:hover:bg-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={newMachineType}
              onChange={(e) => setNewMachineType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddMachineType();
                }
              }}
              placeholder={dict.settings.addMachineTypePlaceholder}
              className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <button
              type="button"
              onClick={handleAddMachineType}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Plus className="h-4 w-4" />
              {dict.settings.addTypeButton}
            </button>
          </div>
        </section>

        {/* Smart Assignment Engine Configuration */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            {dict.settings.assignmentSection}
          </h2>
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.settings.assignmentMode}
                </label>
                <select
                  value={form.assignmentMode || "automatic"}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      assignmentMode: e.target.value as AssignmentMode,
                      autoAssignmentEnabled: e.target.value !== "manual",
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="automatic">
                    {dict.settings.assignmentModes.automatic}
                  </option>
                  <option value="supervisor_approval">
                    {dict.settings.assignmentModes.supervisor_approval}
                  </option>
                  <option value="manual">
                    {dict.settings.assignmentModes.manual}
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.settings.assignmentTimeout}
                </label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={form.assignmentTimeoutMinutes}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      assignmentTimeoutMinutes: Number(e.target.value) || 10,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.settings.assignmentWeightsTitle} (Total:{" "}
                {form.assignmentWeights.skillMatch +
                  form.assignmentWeights.availability +
                  form.assignmentWeights.proximity +
                  form.assignmentWeights.workload}
                %)
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-[11px] text-slate-500">
                    {dict.settings.weightSkillMatch}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.assignmentWeights.skillMatch}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        assignmentWeights: {
                          ...p.assignmentWeights,
                          skillMatch: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">
                    {dict.settings.weightAvailability}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.assignmentWeights.availability}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        assignmentWeights: {
                          ...p.assignmentWeights,
                          availability: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">
                    {dict.settings.weightProximity}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.assignmentWeights.proximity}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        assignmentWeights: {
                          ...p.assignmentWeights,
                          proximity: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500">
                    {dict.settings.weightWorkload}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.assignmentWeights.workload}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        assignmentWeights: {
                          ...p.assignmentWeights,
                          workload: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={form.requireSupervisorVerification}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    requireSupervisorVerification: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300"
              />
              {dict.settings.requireVerification}
            </label>
          </div>
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F294A] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {saving ? dict.actions.saving : dict.actions.save}
          </button>
        </div>
      </form>
    </div>
  );
}
