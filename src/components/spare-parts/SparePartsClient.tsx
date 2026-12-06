"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  Check,
  Edit3,
  History,
  Loader2,
  Package,
  Plus,
  Search,
  ShoppingCart,
  XCircle,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { EmptyState } from "@/components/dashboard/EmptyState";
import type {
  BreakdownDocument,
  SparePartDocument,
  SparePartRequestDocument,
} from "@/types/firestore";

interface SparePartsClientProps {
  initialParts: SparePartDocument[];
  initialRequests: SparePartRequestDocument[];
  openBreakdowns: BreakdownDocument[];
  machineTypes: string[];
}

export function SparePartsClient({
  initialParts,
  initialRequests,
  openBreakdowns,
  machineTypes,
}: SparePartsClientProps) {
  const { dict } = useLanguage();
  const { session } = useAuth();
  const canManageParts =
    session?.role === "super_admin" || session?.role === "maintenance_manager";

  const [activeTab, setActiveTab] = useState<"inventory" | "requests">(
    "inventory"
  );
  const [parts, setParts] = useState<SparePartDocument[]>(initialParts);
  const [requests, setRequests] =
    useState<SparePartRequestDocument[]>(initialRequests);
  const [searchQuery, setSearchQuery] = useState("");
  const [banner, setBanner] = useState<{
    variant: "error" | "success";
    message: string;
  } | null>(null);

  // Add / Edit part modal
  const [partModalOpen, setPartModalOpen] = useState(false);
  const [editingPart, setEditingPart] = useState<SparePartDocument | null>(
    null
  );
  const [partForm, setPartForm] = useState({
    partCode: "",
    partName: "",
    category: "Needles & Loopers",
    unit: "pcs",
    stockQuantity: 10,
    minStockLevel: 5,
    unitCost: 0,
    location: "",
    description: "",
    compatibleMachineTypes: [] as string[],
  });
  const [savingPart, setSavingPart] = useState(false);
  const [partError, setPartError] = useState<string | null>(null);

  // Stock adjustment modal
  const [adjustPart, setAdjustPart] = useState<SparePartDocument | null>(null);
  const [stockDelta, setStockDelta] = useState(10);
  const [stockRemarks, setStockRemarks] = useState("");
  const [adjustingStock, setAdjustingStock] = useState(false);

  // Movements modal
  const [movementsPart, setMovementsPart] = useState<SparePartDocument | null>(
    null
  );

  // Request spare part modal
  const [requestOpen, setRequestOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    partId: "",
    breakdownId: "",
    quantity: 1,
    remarks: "",
  });
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  const lowStockParts = useMemo(
    () => parts.filter((p) => p.stockQuantity <= p.minStockLevel),
    [parts]
  );

  const filteredParts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return parts;
    return parts.filter(
      (p) =>
        p.partCode.toLowerCase().includes(q) ||
        p.partName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q)
    );
  }, [parts, searchQuery]);

  const pendingRequestCount = useMemo(
    () => requests.filter((r) => r.status === "pending").length,
    [requests]
  );

  const openCreatePart = () => {
    setEditingPart(null);
    setPartError(null);
    setPartForm({
      partCode: `SP-${String(parts.length + 1).padStart(4, "0")}`,
      partName: "",
      category: "Needles & Loopers",
      unit: "pcs",
      stockQuantity: 10,
      minStockLevel: 5,
      unitCost: 0,
      location: "",
      description: "",
      compatibleMachineTypes: [],
    });
    setPartModalOpen(true);
  };

  const openEditPart = (part: SparePartDocument) => {
    setEditingPart(part);
    setPartError(null);
    setPartForm({
      partCode: part.partCode,
      partName: part.partName,
      category: part.category,
      unit: part.unit,
      stockQuantity: part.stockQuantity,
      minStockLevel: part.minStockLevel,
      unitCost: part.unitCost,
      location: part.location || "",
      description: part.description || "",
      compatibleMachineTypes: part.compatibleMachineTypes || [],
    });
    setPartModalOpen(true);
  };

  const handleSavePart = async (e: React.FormEvent) => {
    e.preventDefault();
    setPartError(null);
    if (!partForm.partCode.trim() || !partForm.partName.trim()) {
      setPartError("Part code and part name are required.");
      return;
    }

    setSavingPart(true);
    try {
      const url = editingPart
        ? `/api/spare-parts/${editingPart.id}`
        : "/api/spare-parts";
      const method = editingPart ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(partForm),
      });
      const data = (await res.json()) as {
        part?: SparePartDocument;
        error?: string;
      };
      if (!res.ok || !data.part) {
        setPartError(data.error || "Unable to save spare part.");
        return;
      }

      if (editingPart) {
        setParts((prev) =>
          prev.map((p) => (p.id === data.part!.id ? data.part! : p))
        );
        setBanner({
          variant: "success",
          message: `Updated ${data.part.partName}.`,
        });
      } else {
        setParts((prev) => [data.part!, ...prev]);
        setBanner({
          variant: "success",
          message: `Registered ${data.part.partName} (${data.part.partCode}).`,
        });
      }
      setPartModalOpen(false);
    } catch {
      setPartError("Network error while saving spare part.");
    } finally {
      setSavingPart(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustPart || stockDelta === 0) return;
    setAdjustingStock(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/spare-parts/${adjustPart.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stockDelta,
          remarks: stockRemarks.trim(),
        }),
      });
      const data = (await res.json()) as {
        part?: SparePartDocument;
        error?: string;
      };
      if (!res.ok || !data.part) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to adjust stock.",
        });
        return;
      }
      setParts((prev) =>
        prev.map((p) => (p.id === data.part!.id ? data.part! : p))
      );
      setBanner({
        variant: "success",
        message: `Updated stock for ${data.part.partName}: ${data.part.stockQuantity} ${data.part.unit}.`,
      });
      setAdjustPart(null);
      setStockRemarks("");
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setAdjustingStock(false);
    }
  };

  const openRequestModal = () => {
    setReqError(null);
    setReqForm({
      partId: parts[0]?.id || "",
      breakdownId: openBreakdowns[0]?.id || "",
      quantity: 1,
      remarks: "",
    });
    setRequestOpen(true);
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqError(null);
    if (!reqForm.partId || !reqForm.breakdownId) {
      setReqError("Select a spare part and an active breakdown.");
      return;
    }

    setSubmittingReq(true);
    try {
      const res = await fetch("/api/spare-parts/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqForm),
      });
      const data = (await res.json()) as {
        request?: SparePartRequestDocument;
        error?: string;
      };
      if (!res.ok || !data.request) {
        setReqError(data.error || "Unable to submit request.");
        return;
      }
      setRequests((prev) => [data.request!, ...prev]);
      setBanner({
        variant: "success",
        message: `Requested ${data.request.quantity} ${data.request.unit} of ${data.request.partName}.`,
      });
      setRequestOpen(false);
      setActiveTab("requests");
    } catch {
      setReqError("Network error while submitting request.");
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleReviewRequest = async (
    req: SparePartRequestDocument,
    action: "approve" | "reject"
  ) => {
    setBanner(null);
    setReviewingId(req.id);
    try {
      const res = await fetch(`/api/spare-parts/requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await res.json()) as {
        request?: SparePartRequestDocument;
        error?: string;
      };
      if (!res.ok || !data.request) {
        setBanner({
          variant: "error",
          message: data.error || "Unable to review request.",
        });
        return;
      }
      setRequests((prev) =>
        prev.map((r) => (r.id === data.request!.id ? data.request! : r))
      );
      if (action === "approve") {
        const partsRes = await fetch("/api/spare-parts", { cache: "no-store" });
        if (partsRes.ok) {
          const pData = (await partsRes.json()) as {
            parts?: SparePartDocument[];
          };
          if (pData.parts) setParts(pData.parts);
        }
      }
      setBanner({
        variant: "success",
        message: `Request for ${req.partName} ${action === "approve" ? "approved & issued" : "rejected"}.`,
      });
    } catch {
      setBanner({ variant: "error", message: "Network error." });
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title={dict.spareParts.title}
        subtitle={dict.spareParts.subtitle}
        actions={
          <>
            <button
              type="button"
              disabled={parts.length === 0 || openBreakdowns.length === 0}
              onClick={openRequestModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ShoppingCart className="h-4 w-4" />
              {dict.spareParts.requestPart}
            </button>

            {canManageParts && (
              <button
                type="button"
                onClick={openCreatePart}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#173B69] dark:bg-blue-600"
              >
                <Plus className="h-4 w-4" />
                {dict.spareParts.addPart}
              </button>
            )}
          </>
        }
      />

      {banner && (
        <AlertBanner variant={banner.variant} message={banner.message} />
      )}

      {/* Low Stock Alert Banner */}
      {lowStockParts.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-bold">
              {dict.spareParts.lowStockAlertTitle} ({lowStockParts.length})
            </p>
            <p className="mt-0.5">
              {lowStockParts
                .map(
                  (p) =>
                    `${p.partName} (${p.stockQuantity}/${p.minStockLevel} ${p.unit})`
                )
                .join(", ")}
            </p>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("inventory")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "inventory"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <Package className="h-4 w-4" />
          {dict.spareParts.inventoryTab}
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {parts.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("requests")}
          className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === "requests"
              ? "border-[#0F294A] text-[#0F294A] dark:border-blue-400 dark:text-blue-400"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          <ShoppingCart className="h-4 w-4" />
          {dict.spareParts.requestsTab}
          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            {pendingRequestCount}
          </span>
        </button>
      </div>

      {activeTab === "inventory" ? (
        <div className="space-y-4">
          <div className="relative rounded-xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            <Search className="pointer-events-none absolute top-1/2 left-7 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={dict.actions.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm outline-none focus:border-[#0F294A] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
            {filteredParts.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Package className="h-5 w-5" />}
                  title={
                    parts.length === 0
                      ? dict.spareParts.emptyPartsTitle
                      : dict.actions.noMatchingRecords
                  }
                  description={dict.spareParts.emptyPartsDesc}
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">{dict.spareParts.partCode}</th>
                      <th className="px-4 py-3">{dict.spareParts.partName}</th>
                      <th className="px-4 py-3">{dict.spareParts.category}</th>
                      <th className="px-4 py-3">
                        {dict.spareParts.stockQuantity}
                      </th>
                      <th className="px-4 py-3">{dict.spareParts.location}</th>
                      <th className="px-4 py-3 text-right">
                        {dict.actions.actionColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredParts.map((part) => {
                      const isLow = part.stockQuantity <= part.minStockLevel;
                      return (
                        <tr
                          key={part.id}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3 font-mono text-xs font-bold text-[#0F294A] dark:text-blue-400">
                            {part.partCode}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {part.partName}
                            </p>
                            {part.compatibleMachineTypes.length > 0 && (
                              <p className="text-[11px] text-slate-500">
                                {part.compatibleMachineTypes.join(", ")}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {part.category}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-bold ${
                                  isLow
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {part.stockQuantity} {part.unit}
                              </span>
                              {isLow && (
                                <span className="rounded-full bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                                  {dict.spareParts.lowStockBadge}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-400">
                              {dict.spareParts.minStockLevel}:{" "}
                              {part.minStockLevel}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                            {part.location || "—"}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setMovementsPart(part)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                              >
                                <History className="h-3.5 w-3.5" />
                                <span className="hidden xl:inline">
                                  {dict.spareParts.stockMovements}
                                </span>
                              </button>

                              {canManageParts && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAdjustPart(part);
                                      setStockDelta(10);
                                      setStockRemarks("");
                                    }}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                                  >
                                    <ArrowDownUp className="h-3.5 w-3.5" />
                                    {dict.spareParts.adjustStock}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openEditPart(part)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Mechanic Spare Part Requests Tab */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
          {requests.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ShoppingCart className="h-5 w-5" />}
                title={dict.spareParts.emptyRequestsTitle}
                description={dict.spareParts.emptyRequestsDesc}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">
                      {dict.spareParts.breakdownRef}
                    </th>
                    <th className="px-4 py-3">{dict.spareParts.partName}</th>
                    <th className="px-4 py-3">{dict.spareParts.quantity}</th>
                    <th className="px-4 py-3">{dict.breakdowns.reportedBy}</th>
                    <th className="px-4 py-3">{dict.common.status}</th>
                    {canManageParts && (
                      <th className="px-4 py-3 text-right">
                        {dict.actions.actionColumn}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {requests.map((req) => (
                    <tr key={req.id}>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-mono font-bold text-[#0F294A] dark:text-blue-400">
                          {req.breakdownRef}
                        </p>
                        <p className="text-slate-500">{req.machineNumber}</p>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {req.partName} ({req.partCode})
                        </p>
                        {req.remarks && (
                          <p className="text-slate-500">{req.remarks}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold">
                        {req.quantity} {req.unit}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        <p>{req.requestedByName}</p>
                        <p suppressHydrationWarning className="text-[11px] text-slate-400">
                          {new Date(req.createdAt).toLocaleString()}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                            req.status === "approved"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : req.status === "rejected"
                                ? "bg-red-500/10 text-red-700 dark:text-red-300"
                                : "bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      {canManageParts && (
                        <td className="px-4 py-3 text-right">
                          {req.status === "pending" && (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={reviewingId === req.id}
                                onClick={() =>
                                  handleReviewRequest(req, "approve")
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                              >
                                {reviewingId === req.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                {dict.spareParts.approveRequest}
                              </button>
                              <button
                                type="button"
                                disabled={reviewingId === req.id}
                                onClick={() =>
                                  handleReviewRequest(req, "reject")
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-300"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                {dict.spareParts.rejectRequest}
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Register / Edit Spare Part Modal */}
      <Modal
        open={partModalOpen}
        onClose={() => setPartModalOpen(false)}
        title={
          editingPart ? dict.spareParts.editPart : dict.spareParts.addPart
        }
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSavePart} className="space-y-4">
          {partError && <AlertBanner variant="error" message={partError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.partCode} *
              </label>
              <input
                type="text"
                required
                disabled={Boolean(editingPart)}
                value={partForm.partCode}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, partCode: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm uppercase outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.partName} *
              </label>
              <input
                type="text"
                required
                value={partForm.partName}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, partName: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.category}
              </label>
              <input
                type="text"
                value={partForm.category}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, category: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.unit}
              </label>
              <input
                type="text"
                value={partForm.unit}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, unit: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            {!editingPart && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {dict.spareParts.stockQuantity}
                </label>
                <input
                  type="number"
                  min={0}
                  value={partForm.stockQuantity}
                  onChange={(e) =>
                    setPartForm((p) => ({
                      ...p,
                      stockQuantity: Number(e.target.value) || 0,
                    }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.minStockLevel}
              </label>
              <input
                type="number"
                min={0}
                value={partForm.minStockLevel}
                onChange={(e) =>
                  setPartForm((p) => ({
                    ...p,
                    minStockLevel: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.unitCost}
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={partForm.unitCost}
                onChange={(e) =>
                  setPartForm((p) => ({
                    ...p,
                    unitCost: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                {dict.spareParts.location}
              </label>
              <input
                type="text"
                placeholder="Rack B2"
                value={partForm.location}
                onChange={(e) =>
                  setPartForm((p) => ({ ...p, location: e.target.value }))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.machines.machineType}
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {machineTypes.map((mt) => {
                const checked = partForm.compatibleMachineTypes.includes(mt);
                return (
                  <label
                    key={mt}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                      checked
                        ? "border-[#0F294A] bg-[#0F294A]/5 text-[#0F294A] dark:border-blue-500 dark:text-blue-300"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPartForm((p) => ({
                          ...p,
                          compatibleMachineTypes: checked
                            ? p.compatibleMachineTypes.filter((x) => x !== mt)
                            : [...p.compatibleMachineTypes, mt],
                        }))
                      }
                      className="h-3.5 w-3.5"
                    />
                    {mt}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setPartModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={savingPart}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173B69] disabled:opacity-60 dark:bg-blue-600"
            >
              {savingPart && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {savingPart ? dict.actions.saving : dict.actions.save}
            </button>
          </div>
        </form>
      </Modal>

      {/* Adjust / Restock Modal */}
      <Modal
        open={Boolean(adjustPart)}
        onClose={() => setAdjustPart(null)}
        title={
          adjustPart
            ? `${dict.spareParts.adjustStock}: ${adjustPart.partName}`
            : ""
        }
      >
        {adjustPart && (
          <form onSubmit={handleAdjustStock} className="space-y-4">
            <p className="text-xs text-slate-500">
              Current Stock:{" "}
              <span className="font-bold text-slate-900 dark:text-white">
                {adjustPart.stockQuantity} {adjustPart.unit}
              </span>
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Quantity Change (+ restock / - deduct)
              </label>
              <input
                type="number"
                required
                value={stockDelta}
                onChange={(e) => setStockDelta(Number(e.target.value) || 0)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Remarks
              </label>
              <input
                type="text"
                value={stockRemarks}
                onChange={(e) => setStockRemarks(e.target.value)}
                placeholder="Supplier delivery / inventory audit"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustPart(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {dict.actions.cancel}
              </button>
              <button
                type="submit"
                disabled={adjustingStock || stockDelta === 0}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 dark:bg-blue-600"
              >
                {adjustingStock && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                {dict.actions.save}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Stock Movements History Modal */}
      <Modal
        open={Boolean(movementsPart)}
        onClose={() => setMovementsPart(null)}
        title={
          movementsPart
            ? `${dict.spareParts.stockMovements}: ${movementsPart.partName}`
            : ""
        }
        maxWidthClass="max-w-2xl"
      >
        {movementsPart && (
          <ul className="space-y-2">
            {(movementsPart.stockMovements || []).map((mv) => (
              <li
                key={mv.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
              >
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {mv.type.toUpperCase()} ({mv.quantityDelta >= 0 ? "+" : ""}
                    {mv.quantityDelta} {movementsPart.unit})
                  </p>
                  <p className="text-slate-500">{mv.remarks}</p>
                  <p className="text-[11px] text-slate-400">
                    {mv.actorName} · {mv.previousStock} &rarr; {mv.newStock}
                  </p>
                </div>
                <span
                  suppressHydrationWarning
                  className="text-[11px] text-slate-400"
                >
                  {new Date(mv.timestamp).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Request Spare Part Modal */}
      <Modal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title={dict.spareParts.requestPart}
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          {reqError && <AlertBanner variant="error" message={reqError} />}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.spareParts.partName} *
            </label>
            <select
              value={reqForm.partId}
              onChange={(e) =>
                setReqForm((p) => ({ ...p, partId: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {parts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.partCode} — {p.partName} ({p.stockQuantity} {p.unit})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.spareParts.breakdownRef} *
            </label>
            <select
              value={reqForm.breakdownId}
              onChange={(e) =>
                setReqForm((p) => ({ ...p, breakdownId: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              {openBreakdowns.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.referenceNumber} — {b.machineNumber} ({b.moduleName})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              {dict.spareParts.quantity} *
            </label>
            <input
              type="number"
              min={1}
              required
              value={reqForm.quantity}
              onChange={(e) =>
                setReqForm((p) => ({
                  ...p,
                  quantity: Math.max(1, Number(e.target.value) || 1),
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Remarks
            </label>
            <textarea
              rows={2}
              value={reqForm.remarks}
              onChange={(e) =>
                setReqForm((p) => ({ ...p, remarks: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRequestOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"
            >
              {dict.actions.cancel}
            </button>
            <button
              type="submit"
              disabled={submittingReq}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F294A] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 dark:bg-blue-600"
            >
              {submittingReq && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              )}
              {dict.spareParts.requestPart}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
