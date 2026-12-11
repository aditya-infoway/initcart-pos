import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
} from "recharts";
import type { IconType } from "react-icons";
import {
  FiTrendingUp, FiFileText, FiPercent, FiDollarSign, FiShoppingCart, FiCornerUpLeft,
  FiArrowDownLeft, FiArrowUpRight, FiClock, FiPackage, FiUsers, FiBell, FiRefreshCw,
  FiGlobe, FiAlertTriangle, FiChevronRight, FiChevronLeft, FiAward, FiActivity, FiX,
  FiSearch, FiBarChart2, FiCreditCard, FiPieChart, FiInbox, FiGitBranch, FiCalendar,
} from "react-icons/fi";
import api from "../../api/api";

/* ================================================================== */
/* helpers                                                             */
/* ================================================================== */
const money = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

const compact = (n: number) => {
  const v = Math.abs(Number(n || 0));
  const s = n < 0 ? "-" : "";
  if (v >= 1e7) return `${s}₹${(v / 1e7).toFixed(2)} Cr`;
  if (v >= 1e5) return `${s}₹${(v / 1e5).toFixed(2)} L`;
  if (v >= 1e3) return `${s}₹${(v / 1e3).toFixed(1)} K`;
  return `${s}₹${v.toFixed(0)}`;
};

const periods: [string, string][] = [
  ["day", "Today"],
  ["week", "7 Days"],
  ["month", "This Month"],
  ["year", "Fin. Year"],
];

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const timeAgo = (iso: string) => {
  const m = Math.floor(Math.max(0, Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

/* English display labels (works even if the API still returns the old text) */
const LABELS: Record<string, string> = {
  "Receivable (abhi)": "Receivable",
  "Payable (abhi)": "Payable",
  "Naye website orders": "New website orders",
  "Branch orders pending": "Pending branch orders",
  "Stock returns verify karne hain": "Stock returns to verify",
  "B2B stock returns": "B2B stock returns to verify",
  "Stock verify karna hai": "Stock to verify",
  "Aapke orders pending": "Your pending orders",
  "Stock returns in process": "Stock returns in progress",
  "B2B purchase verify": "B2B purchases to verify",
  "Dusri branch ke orders aaye": "Orders from other branches",
  "B2B transfer confirm/receive": "B2B transfers to confirm or receive",
};
const L = (s: string) => LABELS[s] || s;

const PALETTE = ["#6366f1", "#8b5cf6", "#06b6d4", "#10b981", "#f59e0b", "#f43f5e"];
const tooltipStyle = {
  borderRadius: 12,
  border: "1px solid #e2e8f0",
  boxShadow: "0 10px 30px rgba(15,23,42,.10)",
  fontSize: 12,
};

/* ================================================================== */
/* icons (react-icons / Feather)                                       */
/* ================================================================== */
const ICONS: Record<string, IconType> = {
  sales: FiTrendingUp,
  bills: FiFileText,
  percent: FiPercent,
  profit: FiDollarSign,
  purchase: FiShoppingCart,
  salesReturn: FiCornerUpLeft,
  purchaseReturn: FiCornerUpLeft,
  receipt: FiArrowDownLeft,
  payment: FiArrowUpRight,
  clock: FiClock,
  items: FiPackage,
  users: FiUsers,
  bell: FiBell,
  refresh: FiRefreshCw,
  globe: FiGlobe,
  alert: FiAlertTriangle,
  next: FiChevronRight,
  prev: FiChevronLeft,
  award: FiAward,
  activity: FiActivity,
  close: FiX,
  search: FiSearch,
  chart: FiBarChart2,
  wallet: FiCreditCard,
  pie: FiPieChart,
  inbox: FiInbox,
  branch: FiGitBranch,
  calendar: FiCalendar,
};

const Ico = ({ name, className = "w-5 h-5" }: { name: string; className?: string }) => {
  const C = ICONS[name] || FiPackage;
  return <C className={className} />;
};

const CARD_STYLE: Record<string, { icon: string; tone: string }> = {
  Bills: { icon: "bills", tone: "bg-sky-50 text-sky-600" },
  "GST on Sales": { icon: "percent", tone: "bg-violet-50 text-violet-600" },
  "Gross Profit": { icon: "profit", tone: "bg-emerald-50 text-emerald-600" },
  Purchase: { icon: "purchase", tone: "bg-blue-50 text-blue-600" },
  "Sales Return": { icon: "salesReturn", tone: "bg-orange-50 text-orange-600" },
  "Purchase Return": { icon: "purchaseReturn", tone: "bg-amber-50 text-amber-600" },
  Receipts: { icon: "receipt", tone: "bg-emerald-50 text-emerald-600" },
  Payments: { icon: "payment", tone: "bg-rose-50 text-rose-600" },
  Receivable: { icon: "clock", tone: "bg-teal-50 text-teal-600" },
  Payable: { icon: "clock", tone: "bg-pink-50 text-pink-600" },
  "Total Items": { icon: "items", tone: "bg-indigo-50 text-indigo-600" },
  Customers: { icon: "users", tone: "bg-fuchsia-50 text-fuchsia-600" },
};

const TYPE_TONE: Record<string, string> = {
  Sale: "bg-emerald-50 text-emerald-700",
  Purchase: "bg-blue-50 text-blue-700",
  "Sales Return": "bg-orange-50 text-orange-700",
  "Purchase Return": "bg-amber-50 text-amber-700",
  "Cash Receipt": "bg-teal-50 text-teal-700",
  "Bank Receipt": "bg-cyan-50 text-cyan-700",
  "Cash Payment": "bg-rose-50 text-rose-700",
  "Bank Payment": "bg-pink-50 text-pink-700",
  "New Item": "bg-violet-50 text-violet-700",
  "New Account": "bg-indigo-50 text-indigo-700",
};

const statusTone = (s: string) => {
  const v = (s || "").toLowerCase();
  if (["delivered", "completed"].includes(v)) return "bg-emerald-50 text-emerald-700";
  if (["pending", "processing", "confirmed"].includes(v)) return "bg-amber-50 text-amber-700";
  if (["cancelled", "canceled", "rejected", "failed"].includes(v)) return "bg-rose-50 text-rose-700";
  if (["shipped", "packed", "out_for_delivery"].includes(v)) return "bg-sky-50 text-sky-700";
  return "bg-slate-100 text-slate-600";
};

const CARD = "bg-white rounded-2xl border border-slate-200/70 shadow-sm";

/* ================================================================== */
/* building blocks                                                     */
/* ================================================================== */
const Panel = ({ title, subtitle, icon, right, children, className = "" }: any) => (
  <section className={`${CARD} p-5 flex flex-col min-w-0 ${className}`}>
    <div className="flex items-start justify-between gap-3 mb-4">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 shrink-0 rounded-xl bg-indigo-50 text-indigo-600 grid place-items-center">
          <Ico name={icon} className="w-[18px] h-[18px]" />
        </span>
        <div className="min-w-0">
          <h3 className="font-semibold text-slate-900 leading-tight truncate">{title}</h3>
          {subtitle && <p className="text-xs text-slate-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
    {children}
  </section>
);

const ViewAll = ({ count, shown, onClick }: { count: number; shown: number; onClick: () => void }) =>
  count > shown ? (
    <div className="mt-auto pt-4">
      <button
        onClick={onClick}
        className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-slate-50 hover:bg-indigo-50 text-sm font-medium text-slate-600 hover:text-indigo-600 transition cursor-pointer"
      >
        View all {count} <Ico name="next" className="w-4 h-4" />
      </button>
    </div>
  ) : null;

const Empty = ({ text }: { text: string }) => (
  <div className="flex-1 flex flex-col items-center justify-center py-8 text-sm text-slate-400">
    <span className="w-11 h-11 rounded-full bg-slate-50 grid place-items-center text-slate-300 mb-2">
      <Ico name="inbox" className="w-5 h-5" />
    </span>
    {text}
  </div>
);

const Skeleton = () => (
  <div className="space-y-4 animate-pulse">
    <div className="h-16 rounded-2xl bg-slate-200/70" />
    <div className="flex flex-wrap gap-4">
      <div className="flex-[2_1_420px] h-36 rounded-2xl bg-slate-200/70" />
      {[...Array(6)].map((_, i) => <div key={i} className="flex-[1_1_200px] h-[84px] rounded-2xl bg-slate-200/70" />)}
    </div>
    <div className="h-80 rounded-2xl bg-slate-200/70" />
  </div>
);

/* ---------------- popup with search + pagination ------------------- */
const PagedModal = ({
  title, items, renderItem, searchText, pageSize = 8, onClose,
}: {
  title: string;
  items: any[];
  renderItem: (item: any, index: number) => any;
  searchText?: (item: any) => string;
  pageSize?: number;
  onClose: () => void;
}) => {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term || !searchText) return items;
    return items.filter((i) => searchText(i).toLowerCase().includes(term));
  }, [items, q, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages);
  const from = (cur - 1) * pageSize;
  const slice = filtered.slice(from, from + pageSize);
  const winStart = Math.max(1, Math.min(cur - 2, pages - 4));
  const winEnd = Math.min(pages, winStart + 4);
  const nums = Array.from({ length: winEnd - winStart + 1 }, (_, i) => winStart + i);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full sm:max-w-2xl max-h-[92vh] flex flex-col bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl">
        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-400">{filtered.length} records</p>
          </div>
          <button onClick={onClose} className="w-9 h-9 rounded-full grid place-items-center text-slate-500 hover:bg-slate-100 cursor-pointer" aria-label="Close">
            <Ico name="close" className="w-5 h-5" />
          </button>
        </div>

        {searchText && (
          <div className="px-6 pb-3">
            <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-3 py-2 focus-within:ring-2 focus-within:ring-indigo-200 focus-within:border-indigo-300">
              <Ico name="search" className="w-4 h-4 text-slate-400" />
              <input
                value={q}
                onChange={(e) => { setQ(e.target.value); setPage(1); }}
                placeholder="Search"
                className="flex-1 text-sm outline-none bg-transparent"
                autoFocus
              />
            </div>
          </div>
        )}

        <div className="px-6 overflow-y-auto flex-1 min-h-[220px] flex flex-col">
          {slice.length === 0 ? (
            <Empty text="No records found" />
          ) : (
            <ul className="divide-y divide-slate-100">{slice.map((it, i) => renderItem(it, from + i))}</ul>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-slate-100">
          <p className="text-xs text-slate-500">
            {filtered.length ? `Showing ${from + 1}-${Math.min(from + pageSize, filtered.length)} of ${filtered.length}` : "0 results"}
          </p>
          <div className="flex items-center gap-1">
            <button
              disabled={cur === 1}
              onClick={() => setPage(cur - 1)}
              className="w-8 h-8 grid place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 enabled:hover:bg-slate-50 enabled:cursor-pointer"
              aria-label="Previous page"
            >
              <Ico name="prev" className="w-4 h-4" />
            </button>
            {nums.map((n) => (
              <button
                key={n}
                onClick={() => setPage(n)}
                className={`min-w-8 h-8 px-2 rounded-lg text-sm cursor-pointer ${n === cur ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
              >
                {n}
              </button>
            ))}
            <button
              disabled={cur === pages}
              onClick={() => setPage(cur + 1)}
              className="w-8 h-8 grid place-items-center rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40 enabled:hover:bg-slate-50 enabled:cursor-pointer"
              aria-label="Next page"
            >
              <Ico name="next" className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ================================================================== */
/* page                                                                */
/* ================================================================== */
const PREVIEW = 5;

const Dashboard = () => {
  const navigate = useNavigate();
  const [period, setPeriod] = useState("month");
  const [branchId, setBranchId] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [modal, setModal] = useState<string | null>(null);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const closeModal = useCallback(() => setModal(null), []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    api
      .get("dashboard-v2/", { params: { period, branch_id: branchId || undefined } })
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setUpdatedAt(new Date());
      })
      .catch((e) => active && setError(e.response?.data?.error || "Failed to load the dashboard"))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [period, branchId, tick]);

  /* ---------- normalised data (role-safe: only what the API returns) ---------- */
  const cards: any[] = useMemo(() => (data?.cards || []).map((c: any) => ({ ...c, label: L(c.label) })), [data]);
  const actions: any[] = useMemo(() => (data?.actions || []).map((a: any) => ({ ...a, label: L(a.label) })), [data]);

  const val = useCallback((label: string): number | null => {
    const c = cards.find((x) => x.label === label);
    return c ? Number(c.value) : null;
  }, [cards]);

  const sales = cards.find((c) => c.label === "Sales");
  const otherCards = cards.filter((c) => c.label !== "Sales");
  const trend: any[] = data?.trend || [];
  const trendTotal = useMemo(() => trend.reduce((s, t) => s + t.sales, 0), [trend]);
  const trendAvg = trend.length ? trendTotal / trend.length : 0;
  const bestDay = useMemo(() => trend.reduce((b: any, t: any) => (!b || t.sales > b.sales ? t : b), null), [trend]);

  const insights = useMemo(() => {
    const list: { label: string; value: string; hint: string; icon: string; tone: string }[] = [];
    const s = val("Sales"), bills = val("Bills"), gp = val("Gross Profit"), r = val("Receipts"), p = val("Payments");
    if (s !== null && trend.length)
      list.push({ label: "Avg. daily sales", value: compact(trendAvg), hint: `Across ${trend.length} days`, icon: "sales", tone: "bg-indigo-50 text-indigo-600" });
    if (s !== null && bills)
      list.push({ label: "Avg. bill value", value: compact(s / bills), hint: `${bills} bills`, icon: "bills", tone: "bg-sky-50 text-sky-600" });
    if (s && gp !== null)
      list.push({ label: "Gross margin", value: `${((gp / s) * 100).toFixed(1)}%`, hint: `Profit ${compact(gp)}`, icon: "percent", tone: "bg-emerald-50 text-emerald-600" });
    if (r !== null && p !== null)
      list.push({ label: "Net cash flow", value: compact(r - p), hint: `In ${compact(r)} / Out ${compact(p)}`, icon: "wallet", tone: r - p >= 0 ? "bg-teal-50 text-teal-600" : "bg-rose-50 text-rose-600" });
    return list;
  }, [val, trend.length, trendAvg]);

  const overview = useMemo(() => {
    const defs: [string, string, string][] = [
      ["Sales", "Sales", "#6366f1"],
      ["Purchase", "Purchase", "#06b6d4"],
      ["Sales Return", "Sales Ret.", "#f59e0b"],
      ["Purchase Return", "Purch. Ret.", "#fb923c"],
      ["Receipts", "Receipts", "#10b981"],
      ["Payments", "Payments", "#f43f5e"],
    ];
    return defs.filter(([l]) => val(l) !== null).map(([l, name, color]) => ({ name, value: val(l) as number, color }));
  }, [val]);

  const receivable = val("Receivable");
  const payable = val("Payable");
  const hasDues = receivable !== null || payable !== null;
  const dues = [
    { name: "Receivable", value: receivable || 0, color: "#10b981" },
    { name: "Payable", value: payable || 0, color: "#f43f5e" },
  ];

  const branches: any[] = data?.branches || [];
  const branchTotal = useMemo(() => branches.reduce((s, b) => s + b.sales, 0), [branches]);
  const maxBranch = Math.max(1, ...branches.map((b) => b.sales));

  const top: any[] = data?.top || [];
  const maxTop = Math.max(1, ...top.map((t) => t.amount));
  const web: any[] = data?.web || [];
  const activity: any[] = data?.activity || [];
  const stockList: any[] = data?.stock?.list || [];

  if (error && !data)
    return (
      <div className="p-10 text-center">
        <div className="mx-auto w-14 h-14 rounded-full bg-rose-50 text-rose-500 grid place-items-center mb-3">
          <Ico name="alert" className="w-7 h-7" />
        </div>
        <p className="text-rose-600 font-medium">{error}</p>
        <button onClick={reload} className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm cursor-pointer hover:bg-indigo-700">
          Try again
        </button>
      </div>
    );

  if (!data) return <Skeleton />;

  const periodLabel = periods.find(([id]) => id === period)?.[1];

  /* ---------- row renderers (shared by preview + popup) ---------- */
  const branchRow = (b: any, i: number) => (
    <li key={b.id} className="py-3">
      <div className="flex items-center justify-between text-sm gap-3">
        <span className="flex items-center gap-2.5 font-medium text-slate-800 min-w-0">
          <span className="w-6 h-6 shrink-0 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-500 grid place-items-center">{i + 1}</span>
          <span className="truncate">{b.name}</span>
        </span>
        <span className="font-semibold text-slate-900 shrink-0">{compact(b.sales)}</span>
      </div>
      <div className="h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
        <div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: `${(b.sales / maxBranch) * 100}%` }} />
      </div>
      <p className="text-[11px] text-slate-400 mt-1.5">
        {b.type} · {b.bills} bills · {branchTotal ? ((b.sales / branchTotal) * 100).toFixed(1) : 0}% share
      </p>
    </li>
  );

  const topRow = (t: any, i: number) => (
    <li key={t.name + i} className="flex items-center gap-3 py-3">
      <span
        className={`w-7 h-7 shrink-0 rounded-lg grid place-items-center text-xs font-bold ${
          i === 0 ? "bg-amber-100 text-amber-700" : i === 1 ? "bg-slate-200 text-slate-600" : i === 2 ? "bg-orange-100 text-orange-700" : "bg-slate-50 text-slate-400"
        }`}
      >
        {i + 1}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex justify-between gap-2 text-sm">
          <span className="truncate font-medium text-slate-800">{t.name}</span>
          <span className="font-semibold text-slate-900 shrink-0">{compact(t.amount)}</span>
        </div>
        <div className="h-1.5 rounded-full bg-slate-100 mt-1.5 overflow-hidden">
          <div className="h-full rounded-full bg-indigo-500" style={{ width: `${(t.amount / maxTop) * 100}%` }} />
        </div>
        <p className="text-[11px] text-slate-400 mt-1">{t.qty} units sold</p>
      </div>
    </li>
  );

  const webRow = (w: any, i: number) => (
    <li key={w.order + "-" + i} className="flex items-center justify-between gap-3 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="w-9 h-9 shrink-0 rounded-full bg-indigo-50 text-indigo-600 grid place-items-center text-sm font-semibold">
          {(w.name || "?").charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800 truncate">{w.name || "Guest"}</p>
          <p className="text-xs text-slate-400">#{w.order}</p>
        </div>
      </div>
      <div className="text-right shrink-0">
        <p className="text-sm font-semibold text-slate-900">{money(w.amount)}</p>
        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-medium capitalize ${statusTone(w.status)}`}>
          {(w.status || "").replace(/_/g, " ")}
        </span>
      </div>
    </li>
  );

  const activityRow = (a: any, i: number) => (
    <li key={i} className="flex items-center justify-between gap-3 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className={`shrink-0 px-2.5 py-1 rounded-lg text-xs font-medium ${TYPE_TONE[a.type] || "bg-slate-100 text-slate-600"}`}>{a.type}</span>
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-800 truncate">
            {a.ref}
            {a.party && <span className="font-normal text-slate-500"> · {a.party}</span>}
          </p>
          <p className="text-xs text-slate-400 truncate">{a.branch}</p>
        </div>
      </div>
      <div className="text-right shrink-0">
        {a.amount !== null && <p className="text-sm font-semibold text-slate-900">{money(a.amount)}</p>}
        <p className="text-xs text-slate-400" title={new Date(a.at).toLocaleString("en-IN")}>{timeAgo(a.at)}</p>
      </div>
    </li>
  );

  const stockRow = (s: any, i: number) => (
    <li key={s.name + i} className="flex items-center justify-between gap-3 text-sm py-3">
      <span className="truncate text-slate-700">{s.name}</span>
      <span className={`shrink-0 px-2 py-0.5 rounded-full text-xs font-medium ${s.qty === 0 ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>
        {s.qty === 0 ? "Out of stock" : `${s.qty} left`}
      </span>
    </li>
  );

  return (
    <div className="space-y-5 pb-8">
      {/* top loading bar */}
      <div className={`fixed top-0 left-0 right-0 h-0.5 z-40 overflow-hidden transition-opacity ${loading ? "opacity-100" : "opacity-0"}`}>
        <div className="h-full w-1/3 bg-indigo-500" style={{ animation: "dashSlide 1s ease-in-out infinite" }} />
      </div>
      <style>{`@keyframes dashSlide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}`}</style>

      {/* ---------------- header ---------------- */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{greeting()}</h2>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500 mt-1">
            <span className="flex items-center gap-1.5"><Ico name="branch" className="w-4 h-4 text-slate-400" />{data.title}</span>
            <span className="flex items-center gap-1.5">
              <Ico name="calendar" className="w-4 h-4 text-slate-400" />
              {new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.options.length > 0 && (
            <select
              value={data.selected}
              onChange={(e) => setBranchId(e.target.value)}
              className="h-10 border border-slate-200 rounded-xl px-3 bg-white text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 cursor-pointer"
            >
              <option value="all">All Branches</option>
              {data.options.map((b: any) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          )}
          <div className="flex bg-slate-100 rounded-xl p-1 h-10">
            {periods.map(([id, label]) => (
              <button
                key={id}
                onClick={() => setPeriod(id)}
                className={`px-3 rounded-lg text-sm transition cursor-pointer ${
                  period === id ? "bg-white text-indigo-700 shadow-sm font-medium" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            onClick={reload}
            title={updatedAt ? `Last updated ${updatedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : "Refresh"}
            className="w-10 h-10 grid place-items-center rounded-xl bg-white border border-slate-200 shadow-sm text-slate-500 hover:text-indigo-600 cursor-pointer"
            aria-label="Refresh"
          >
            <Ico name="refresh" className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </header>

      {/* ---------------- pending tasks ---------------- */}
      {actions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-amber-900 mr-1">
            <Ico name="bell" className="w-4 h-4" /> Pending tasks
          </span>
          {actions.map((a: any) => (
            <button
              key={a.label}
              disabled={!a.to}
              onClick={() => a.to && navigate(a.to)}
              className="group flex items-center gap-2 bg-white border border-amber-200 rounded-full pl-1 pr-3 py-1 text-sm text-amber-900 enabled:hover:border-amber-400 enabled:cursor-pointer disabled:opacity-70"
            >
              <span className="min-w-6 h-6 px-1.5 rounded-full bg-amber-500 text-white text-xs font-bold grid place-items-center">{a.count}</span>
              {a.label}
              {a.to && <Ico name="next" className="w-3.5 h-3.5 text-amber-500 group-hover:translate-x-0.5 transition" />}
            </button>
          ))}
        </div>
      )}

      {/* ---------------- KPI cards (flex-fill: no empty cells) ---------------- */}
      <div className="flex flex-wrap gap-4">
        {sales && (
          <div
            onClick={() => sales.to && navigate(sales.to)}
            title={money(sales.value)}
            className="flex-[2_1_420px] min-w-0 relative overflow-hidden rounded-2xl p-5 text-white shadow-lg cursor-pointer bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 flex flex-col justify-between min-h-[150px]"
          >
            <div className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/10" />
            <div className="absolute right-16 -bottom-10 w-28 h-28 rounded-full bg-white/10" />
            <div className="relative flex items-start justify-between">
              <div>
                <p className="flex items-center gap-2 text-indigo-100 text-sm">
                  <Ico name="sales" className="w-4 h-4" /> Total sales · {periodLabel}
                </p>
                <p className="text-4xl font-bold mt-2 tracking-tight">{compact(sales.value)}</p>
                <p className="text-indigo-200 text-xs mt-1">{money(sales.value)}</p>
              </div>
              {sales.to && <Ico name="next" className="w-5 h-5 text-indigo-200" />}
            </div>
            {trend.length > 1 && (
              <div className="relative h-14 mt-3 -mx-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend}>
                    <Area dataKey="sales" stroke="#fff" strokeWidth={2} fill="rgba(255,255,255,0.22)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        )}

        {otherCards.map((c: any) => {
          const st = CARD_STYLE[c.label] || { icon: "items", tone: "bg-slate-100 text-slate-600" };
          return (
            <div
              key={c.label}
              onClick={() => c.to && navigate(c.to)}
              title={c.money ? money(c.value) : undefined}
              className={`flex-[1_1_200px] min-w-0 flex items-center gap-3 ${CARD} p-4 transition ${
                c.to ? "cursor-pointer hover:shadow-md hover:border-indigo-200" : ""
              }`}
            >
              <span className={`w-11 h-11 shrink-0 rounded-xl grid place-items-center ${st.tone}`}>
                <Ico name={st.icon} className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-500 truncate">{c.label}</p>
                <p className="text-xl font-bold text-slate-900 truncate">
                  {c.money ? compact(c.value) : Number(c.value).toLocaleString("en-IN")}
                </p>
              </div>
              {c.to && <Ico name="next" className="w-4 h-4 text-slate-300 shrink-0" />}
            </div>
          );
        })}
      </div>

      {/* ---------------- insights ---------------- */}
      {insights.length > 0 && (
        <div className="flex flex-wrap gap-4">
          {insights.map((i) => (
            <div key={i.label} className={`flex-[1_1_230px] min-w-0 flex items-center gap-3 ${CARD} p-4`}>
              <span className={`w-11 h-11 shrink-0 rounded-xl grid place-items-center ${i.tone}`}>
                <Ico name={i.icon} className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">{i.label}</p>
                <p className="text-lg font-bold text-slate-900 truncate">{i.value}</p>
                <p className="text-[11px] text-slate-400 truncate">{i.hint}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ---------------- analytics 1: trend + dues ---------------- */}
      {(trend.length > 0 || hasDues) && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
          {trend.length > 0 && (
            <Panel
              title="Sales trend"
              subtitle={`${periodLabel} · total ${compact(trendTotal)} · avg ${compact(trendAvg)} per day`}
              icon="activity"
              className={hasDues ? "xl:col-span-2" : "xl:col-span-3"}
              right={
                bestDay && bestDay.sales > 0 ? (
                  <span className="hidden sm:inline-block text-xs text-slate-500 bg-slate-50 rounded-full px-3 py-1 whitespace-nowrap">
                    Best day <b className="text-slate-800">{bestDay.label}</b> · {compact(bestDay.sales)}
                  </span>
                ) : null
              }
            >
              <div className="flex-1 min-h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend} margin={{ left: 0, right: 8, top: 8 }}>
                    <defs>
                      <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#6366f1" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                    <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis fontSize={11} width={60} tickLine={false} axisLine={false} tickFormatter={(v) => compact(Number(v))} />
                    <Tooltip formatter={(v) => [money(Number(v)), "Sales"]} contentStyle={tooltipStyle} />
                    {trendAvg > 0 && <ReferenceLine y={trendAvg} stroke="#94a3b8" strokeDasharray="4 4" />}
                    <Area dataKey="sales" stroke="#4f46e5" strokeWidth={2.5} fill="url(#salesGrad)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          )}

          {hasDues && (
            <Panel
              title="Receivable vs payable"
              subtitle="Outstanding balance right now"
              icon="pie"
              className={trend.length ? "xl:col-span-1" : "xl:col-span-3"}
            >
              {(receivable || 0) + (payable || 0) > 0 ? (
                <div className="flex-1 flex flex-col justify-center">
                  <div className="relative h-[200px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={dues} dataKey="value" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">
                          {dues.map((d) => <Cell key={d.name} fill={d.color} />)}
                        </Pie>
                        <Tooltip formatter={(v) => money(Number(v))} contentStyle={tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 grid place-items-center pointer-events-none">
                      <div className="text-center">
                        <p className="text-[11px] text-slate-400">Net position</p>
                        <p className="text-lg font-bold text-slate-900">{compact((receivable || 0) - (payable || 0))}</p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2.5 mt-4">
                    {dues.map((d) => (
                      <div key={d.name} className="flex items-center justify-between text-sm rounded-xl bg-slate-50 px-3 py-2.5">
                        <span className="flex items-center gap-2 text-slate-600">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ background: d.color }} />
                          {d.name}
                        </span>
                        <span className="font-semibold text-slate-900">{compact(d.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <Empty text="No outstanding balance" />
              )}
            </Panel>
          )}
        </div>
      )}

      {/* ---------------- analytics 2: overview + branches ---------------- */}
      {(overview.length > 0 || branches.length > 0) && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
          {overview.length > 0 && (
            <Panel
              title="Business overview"
              subtitle={`Sales, purchases, returns and cash movement · ${periodLabel}`}
              icon="chart"
              className={branches.length ? "xl:col-span-2" : "xl:col-span-3"}
            >
              <div className="flex-1 min-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={overview} margin={{ left: 0, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eef2f7" />
                    <XAxis dataKey="name" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis fontSize={11} width={60} tickLine={false} axisLine={false} tickFormatter={(v) => compact(Number(v))} />
                    <Tooltip formatter={(v) => money(Number(v))} cursor={{ fill: "#f8fafc" }} contentStyle={tooltipStyle} />
                    <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={56}>
                      {overview.map((o) => <Cell key={o.name} fill={o.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          )}

          {branches.length > 0 && (
            <Panel
              title="Branch performance"
              subtitle={`${branches.length} branches · ${compact(branchTotal)} total`}
              icon="branch"
              className={overview.length ? "xl:col-span-1" : "xl:col-span-3"}
            >
              <ul className="divide-y divide-slate-100">{branches.slice(0, PREVIEW).map(branchRow)}</ul>
              <ViewAll count={branches.length} shown={PREVIEW} onClick={() => setModal("branches")} />
            </Panel>
          )}
        </div>
      )}

      {/* ---------------- top items + web orders ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        <Panel title="Top selling items" subtitle={`By revenue · ${periodLabel}`} icon="award">
          {top.length === 0 ? <Empty text="No sales in this period" /> : <ul className="divide-y divide-slate-100">{top.slice(0, PREVIEW).map(topRow)}</ul>}
          <ViewAll count={top.length} shown={PREVIEW} onClick={() => setModal("top")} />
        </Panel>

        <Panel title="Website orders" subtitle="Latest online orders" icon="globe">
          {web.length === 0 ? <Empty text="No website orders yet" /> : <ul className="divide-y divide-slate-100">{web.slice(0, PREVIEW).map(webRow)}</ul>}
          <ViewAll count={web.length} shown={PREVIEW} onClick={() => setModal("web")} />
        </Panel>
      </div>

      {/* ---------------- stock + activity ---------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        {data.stock && (
          <Panel title="Stock health" subtitle="Low and out-of-stock items" icon="items" className="lg:col-span-1">
            <div className="grid grid-cols-3 gap-2 mb-2">
              <div className="rounded-xl bg-amber-50 p-3 text-center">
                <p className="text-xl font-bold text-amber-700">{data.stock.low}</p>
                <p className="text-[11px] text-amber-700/80">Low</p>
              </div>
              <div className="rounded-xl bg-rose-50 p-3 text-center">
                <p className="text-xl font-bold text-rose-700">{data.stock.out}</p>
                <p className="text-[11px] text-rose-700/80">Out</p>
              </div>
              <div className="rounded-xl bg-emerald-50 p-3 text-center">
                <p className="text-base font-bold text-emerald-700 leading-7">{compact(data.stock.value)}</p>
                <p className="text-[11px] text-emerald-700/80">Value</p>
              </div>
            </div>
            {stockList.length === 0 ? (
              <Empty text="No low stock items" />
            ) : (
              <ul className="divide-y divide-slate-100">{stockList.slice(0, PREVIEW).map(stockRow)}</ul>
            )}
            <ViewAll count={stockList.length} shown={PREVIEW} onClick={() => setModal("stock")} />
          </Panel>
        )}

        <Panel
          title="Recent activity"
          subtitle="Latest entries across all modules"
          icon="clock"
          className={data.stock ? "lg:col-span-2" : "lg:col-span-3"}
        >
          {activity.length === 0 ? <Empty text="No recent activity" /> : <ul className="divide-y divide-slate-100">{activity.slice(0, PREVIEW).map(activityRow)}</ul>}
          <ViewAll count={activity.length} shown={PREVIEW} onClick={() => setModal("activity")} />
        </Panel>
      </div>

      {error && <p className="text-center text-sm text-rose-500">{error}</p>}

      {/* ---------------- popups ---------------- */}
      {modal === "branches" && (
        <PagedModal title="All branches" items={branches} renderItem={branchRow} searchText={(b) => `${b.name} ${b.type}`} pageSize={8} onClose={closeModal} />
      )}
      {modal === "top" && (
        <PagedModal title="Top selling items" items={top} renderItem={topRow} searchText={(t) => t.name} pageSize={8} onClose={closeModal} />
      )}
      {modal === "web" && (
        <PagedModal title="Website orders" items={web} renderItem={webRow} searchText={(w) => `${w.name} ${w.order} ${w.status}`} pageSize={8} onClose={closeModal} />
      )}
      {modal === "activity" && (
        <PagedModal title="Recent activity" items={activity} renderItem={activityRow} searchText={(a) => `${a.type} ${a.ref} ${a.party} ${a.branch}`} pageSize={8} onClose={closeModal} />
      )}
      {modal === "stock" && (
        <PagedModal title="Low and out-of-stock items" items={stockList} renderItem={stockRow} searchText={(s) => s.name} pageSize={10} onClose={closeModal} />
      )}
    </div>
  );
};

export default Dashboard;