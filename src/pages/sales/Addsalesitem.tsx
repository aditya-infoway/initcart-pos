//addsalesitem.tsx(without theme)
import React, { useEffect, useState, useRef } from "react";
import { FaEye, FaPrint, FaSearch, FaFilter, FaTimes, FaFileExcel, FaPlus } from "react-icons/fa"
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import * as XLSX from "xlsx";
import api from "../../api/api";
import { usePermission } from "../../hooks/usePermissions";
import Pagination from "../../components/common/pagination";
import { printInvoiceA4, type InvoiceData } from "../../utils/printInvoiceA4";

const VARIANTS_PER_PAGE = 10;

const COMMON_VARIANT_COLUMNS = [
  "item_name",
  "hsn_code",
  "qty",
  "price",
  "discount_percent",
  "basic_amount",
  "discount_amount",
  "tax_amount",
  "net_amount",
];

interface FilterOptions {
  terms: string;
  startDate: string;
  endDate: string;
}

const Addsalesitem: React.FC = () => {
  const navigate = useNavigate();

  // ✅ PERMISSIONS
  const { canAdd } = usePermission("/Addsalesitem");

  // ── Block A: states, fetchItems, exportToExcel, effects, handlers ──
  const [items, setItems] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [overallTotal, setOverallTotal] = useState(0);

  const [variants, setVariants] = useState<any[]>([]);
  const [selectedItem, setSelectedItem] = useState<number | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<any | null>(null);
  const [gstNumber, setGstNumber] = useState("");
  const [partyGstNumber, setPartyGstNumber] = useState("");

  const [initialLoading, setInitialLoading] = useState<boolean>(true);
  const [fetching, setFetching] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const [searchTerm, setSearchTerm] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [filters, setFilters] = useState<FilterOptions>({ terms: "", startDate: "", endDate: "" });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [variantPage, setVariantPage] = useState(1);

  const reqIdRef = useRef(0);   // late aaye purane response ignore karne ke liye

  useEffect(() => {
    const fetchGstNumber = async () => {
      try {
        const res = await api.get("/auth/me/");
        setGstNumber(res.data?.data?.gst_number || "");
      } catch (err) {
        console.error("Failed to fetch branch GST number:", err);
      }
    };
    fetchGstNumber();
  }, []);

  const mapSale = (item: any) => ({
    id: item.id,
    bill_no: item.bill_no,
    date: item.date,
    terms: item.payment_terms,
    narration: item.narration,
    total_basic: item.total_basic,
    total_tax: item.total_tax,
    grand_total: item.grand_total,
    customer_name: item.customer_name,
    dueDate: item.dueDate,
    F_O_R:
      (Number(item.frightcharge) || 0) +
      (Number(item.otherexpnse) || 0) +
      (Number(item.roundamount) || 0),
    variants: item.items || [],
    created_by: item.created_by,
    created_by_name: item.created_by_name,
  });

  // ── Search debounce (300 ms) ──
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const buildParams = (extra: Record<string, any> = {}) => {
    const params: Record<string, any> = { light: 1, ...extra };
    if (debouncedSearch) params.search = debouncedSearch;
    if (filters.terms) params.terms = filters.terms;
    if (filters.startDate) params.date_from = filters.startDate;
    if (filters.endDate) params.date_to = filters.endDate;
    return params;
  };

  // ── Sirf current page fetch ──
  useEffect(() => {
    const fetchPage = async () => {
      const reqId = ++reqIdRef.current;
      setFetching(true);
      try {
        const res = await api.get(`salesentry-list/`, {
          params: buildParams({ page: currentPage, page_size: pageSize }),
        });
        if (reqId !== reqIdRef.current) return;

        const data = res.data;
        const results = Array.isArray(data) ? data : data.results || [];
        setItems(results.map(mapSale));
        setTotalCount(Array.isArray(data) ? results.length : data.count ?? results.length);
        setOverallTotal(Number(data.overall_total || 0));
      } catch (err: any) {
        if (reqId !== reqIdRef.current) return;
        if (err?.response?.status === 404 && currentPage > 1) {
          setCurrentPage(1);
          return;
        }
        console.error("Failed to fetch sales entries:", err);
        toast.error("Failed to load sales records");
        setItems([]);
        setTotalCount(0);
        setOverallTotal(0);
      } finally {
        if (reqId === reqIdRef.current) {
          setFetching(false);
          setInitialLoading(false);
        }
      }
    };
    fetchPage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, pageSize, debouncedSearch, filters.terms, filters.startDate, filters.endDate]);

  // ── Excel: button dabane par hi saara filtered data ──
  const exportToExcel = async () => {
    if (totalCount === 0) {
      toast.warning("No data to export");
      return;
    }
    setExporting(true);
    try {
      let all: any[] = [];
      let page = 1;
      while (true) {
        const res = await api.get(`salesentry-list/`, {
          params: buildParams({ page, page_size: 5000 }),
        });
        all = all.concat((res.data.results || []).map(mapSale));
        if (!res.data.next) break;
        page += 1;
      }
      if (all.length === 0) {
        toast.warning("No data to export");
        return;
      }

      const exportData: any[] = all.map((item, index) => ({
        "SR No": index + 1,
        "Date": item.date || "-",
        "Terms": item.terms || "-",
        "Customer Name": item.customer_name || "-",
        "Bill No": item.bill_no || "-",
        "Due Date": item.dueDate || "-",
        "Narration": item.narration || "-",
        "Total Basic (₹)": Number(item.total_basic || 0).toFixed(2),
        "Total Tax (₹)": Number(item.total_tax || 0).toFixed(2),
        "F+O+R (₹)": Number(item.F_O_R || 0).toFixed(2),
        "Grand Total (₹)": Number(item.grand_total || 0).toFixed(2),
      }));

      const grandTotal = all.reduce((sum, item) => sum + Number(item.grand_total || 0), 0);
      exportData.push({
        "SR No": "", "Date": "", "Terms": "", "Customer Name": "TOTAL", "Bill No": "",
        "Due Date": "", "Narration": "", "Total Basic (₹)": "", "Total Tax (₹)": "",
        "F+O+R (₹)": "", "Grand Total (₹)": grandTotal.toFixed(2),
      });

      const ws = XLSX.utils.json_to_sheet(exportData);
      ws["!cols"] = [
        { wch: 6 }, { wch: 12 }, { wch: 10 }, { wch: 25 },
        { wch: 15 }, { wch: 12 }, { wch: 30 }, { wch: 15 },
        { wch: 15 }, { wch: 12 }, { wch: 15 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Sales Register");
      XLSX.writeFile(wb, `Sales_Register_${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.success(`Exported ${all.length} records successfully`);
    } catch (err) {
      console.error("Export error:", err);
      toast.error("Export failed");
    } finally {
      setExporting(false);
    }
  };

  // ── Handlers ──
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) setCurrentPage(page);
  };

  const handlePageSizeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setPageSize(parseInt(e.target.value));
    setCurrentPage(1);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchTerm(e.target.value);
  };

  const clearSearch = () => setSearchTerm("");

  const handleFilterChange = (key: keyof FilterOptions, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setFilters({ terms: "", startDate: "", endDate: "" });
    setCurrentPage(1);
  };

  const hasActiveFilters = () =>
    filters.terms !== "" || filters.startDate !== "" || filters.endDate !== "";
  // ── End Block A ──

  const paginatedVariants = variants.slice(
    (variantPage - 1) * VARIANTS_PER_PAGE,
    variantPage * VARIANTS_PER_PAGE
  );

  const modalColumns = COMMON_VARIANT_COLUMNS;

  const handleViewVariants = (itemId: number) => {
    const item = items.find(i => i.id === itemId);
    if (!item) return;
    setVariants(item.variants);
    setVariantPage(1);
    setSelectedItem(itemId);
  };

  const handleViewReceipt = async (itemId: number) => {
    try {
      const res = await api.get(`sale-receipt/${itemId}/`, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
      });
      const receipt = res.data;

      // ✅ Naya backend customer_gst_no deta hai -> extra API calls ki zarurat nahi.
      // Purana backend (key hi nahi) ho to neeche wala fallback chalega.
      let customerGstNumber: string = receipt.customer_gst_no ?? "";

      if (receipt.customer_gst_no === undefined) {
        const customer = receipt.customer;
        const customerId =
          receipt.customer_id ??
          receipt.account_id ??
          (typeof customer === "number" ? customer : customer?.id);
        customerGstNumber = customer?.gst_no || "";

        try {
          if (!customerGstNumber && customerId != null) {
            const accountRes = await api.get(`account/${customerId}/`);
            customerGstNumber = accountRes.data?.gst_no || "";
          } else if (!customerGstNumber && receipt.customer_name) {
            const accountsRes = await api.get("account/", {
              params: { search: receipt.customer_name },
            });
            const accounts = Array.isArray(accountsRes.data)
              ? accountsRes.data
              : accountsRes.data?.results || [];
            const customerAccount = accounts.find(
              (account: any) =>
                account.account_name?.trim().toLowerCase() ===
                receipt.customer_name.trim().toLowerCase()
            );
            customerGstNumber = customerAccount?.gst_no || "";
          }
        } catch (gstError) {
          console.error("Failed to fetch customer GST number:", gstError);
        }
      }

      setPartyGstNumber(customerGstNumber);
      setSelectedReceipt(receipt);
    } catch (err) {
      console.error("Failed to fetch receipt:", err);
      toast.error("Failed to load receipt");
    }
  };

  // ── 80mm thermal print (as it is) ──
  const handlePrint = () => {
    const printContents = document.getElementById("print-area")?.innerHTML;
    if (!printContents) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Popup blocked - please allow popups for this site");
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>Receipt</title>
          <style>
            @page { size: 80mm auto; margin: 2mm; }
            body { margin: 0; padding: 0; display: flex; justify-content: center; font-family: Arial, sans-serif; }
            .receipt-container { width: 80mm; padding: 6px; font-size: 11px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #000; padding: 2px; font-size: 11px; }
            hr { border: none; border-top: 1px dashed #000; margin: 6px 0; }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
          </style>
        </head>
        <body>
          <div class="receipt-container">
            ${printContents}
          </div>
        </body>
      </html>
    `);

    printWindow.document.close();

    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
      printWindow.close();
    }, 500);
  };

    const paymentsHtml = (r: any): string => {
    const rows = r.payments || [];
    const due = Number(r.balance_due || 0);
    if (!rows.length && due <= 0) return "";
    const esc = (s: any) =>
      String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" } as any)[c]);
    const lines = rows.map((p: any) =>
      `<tr><td>${esc(p.mode)} – ${esc(p.account)}${p.method ? ` (${esc(p.method)})` : ""}</td>` +
      `<td style="text-align:right">₹${Number(p.amount).toFixed(2)}</td></tr>`).join("");
    const dueLine = due > 0
      ? `<tr><td><b>Balance (Credit)</b></td><td style="text-align:right"><b>₹${due.toFixed(2)}</b></td></tr>` : "";
    return `<div style="margin-bottom:6px"><b>Payment Details</b>` +
      `<table style="width:100%;font-size:11px;border-collapse:collapse">${lines}${dueLine}</table></div>`;
  };

  // ── A4 invoice: receipt API data -> InvoiceData ──
  const buildInvoiceData = (r: any): InvoiceData => {
    const b = r.branch_details || {};
    const c = r.customer_details || {};
    const inv = r.invoice_settings || {};   // ✅ Settings se: bank details + terms

    return {
      title: "TAX INVOICE",
      invoiceNo: r.bill_no ?? "",
      date: r.date ?? "",
      time: r.time ?? "",
      dueDate: r.due_date ?? "",
      paymentTerms: r.payment_summary || r.payment_mode || "",
      placeOfSupply: r.customer_state || c.state || "",
      createdBy: r.created_by_name ?? "",
      seller: {
        name: b.name || r.branch_name || "Branch",
        address: b.address || r.address || "",
        city: b.city,
        state: b.state || r.branch_state,
        pincode: b.pincode,
        phone: b.phone,
        email: b.email,
        gstin: b.gst_number || gstNumber,
        pan: b.pan_number,
        logoUrl: b.logo_url,
        accountHolder: inv.bank_account_holder,
        bankName: inv.bank_name,
        accountNumber: inv.bank_account_number,
        ifsc: inv.bank_ifsc,
        bankBranch: inv.bank_branch,
        upiId: inv.bank_upi_id,
      },
      buyer: {
        name: c.name || r.customer_name || "-",
        address: c.address,
        city: c.city,
        state: c.state || r.customer_state,
        pincode: c.pincode,
        phone: c.mobile || c.phone || r.mobile,
        email: c.email,
        gstin: c.gst_no || partyGstNumber,
        pan: c.pan_no,
      },
      items: (r.items || []).map((it: any) => ({
        name: it.name ?? "-",
        variant: [it.size, it.color].filter((x: string) => x && x !== "-").join(" / "),
        hsn: it.hsn_code,
        qty: Number(it.qty ?? 0),
        unit: it.unit,
        rate: Number(it.price ?? 0),
        discountPercent: Number(it.discount_percent ?? 0),
        taxable: Number(it.basic ?? 0),
        taxPercent: Number(it.tax_percent ?? 0),
        cgst: Number(it.cgst ?? 0),
        sgst: Number(it.sgst ?? 0),
        igst: Number(it.igst ?? 0),
        amount: Number(it.amount ?? 0),
      })),
      totalTaxable: Number(r.total_basic ?? 0),
      totalDiscount: Number(r.total_discount ?? 0),
      totalTax: Number(r.tax_amount ?? 0),
      freight: Number(r.freight ?? 0),
      otherExpense: Number(r.other_expense ?? 0),
      roundOff: Number(r.round_off ?? 0),
      grandTotal: Number(r.grand_total ?? 0),
      narration: r.narration ?? "",
      gstInclusive: !!r.gst_inclusive,
      taxMode: r.is_igst ? "igst" : "cgst_sgst",
      termsHtml: paymentsHtml(r) + (inv.terms_conditions || ""), // ✅ declaration se upar dikhega
    };
  };

  const handlePrintA4 = () => {
    if (!selectedReceipt) return;
    const ok = printInvoiceA4(buildInvoiceData(selectedReceipt));
    if (!ok) toast.error("Popup blocked - please allow popups for this site");
  };

  if (initialLoading) {
    return (
      <div className="p-6 bg-white min-h-screen flex justify-center items-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const paginatedItems = items;
  const displayedTotal = items.reduce((sum, item) => sum + Number(item.grand_total || 0), 0);

  return (
    <div className="p-6 bg-white min-h-screen">

      {/* Header */}
      <div className="flex justify-between items-center mb-5">
        <h1 className="text-xl font-bold text-gray-800">Sales Register</h1>
        <div className="flex gap-2">
          <button
            onClick={exportToExcel}
            disabled={exporting}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg shadow transition disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <FaFileExcel size={16} />
            {exporting ? "Exporting..." : "Export Excel"}
          </button>

          {/* ✅ ADD BUTTON - Sirf canAdd wale ko dikhe */}
          {canAdd && (
            <button
              onClick={() => navigate("/sales")}
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded shadow flex items-center gap-2"
            >
              <FaPlus size={14} />
              Add Sales
            </button>
          )}
        </div>
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-gray-50 rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex gap-2 flex-1">
            <div className="relative flex-1 max-w-md">
              <div className="absolute inset-y-0 left-0 flex items-center pl-3">
                <FaSearch className="text-gray-400" />
              </div>
              <input
                type="text"
                placeholder="Search by Bill No, Customer Name..."
                value={searchTerm}
                onChange={handleSearchChange}
                className="w-full pl-10 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                autoComplete="off"
              />
              {searchTerm && (
                <button
                  onClick={clearSearch}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600"
                >
                  <FaTimes size={14} />
                </button>
              )}
            </div>

            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`px-4 py-2 rounded-lg flex items-center gap-2 transition ${showFilters || hasActiveFilters()
                  ? "bg-blue-600 text-white"
                  : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
            >
              <FaFilter size={14} />
              Filters
              {hasActiveFilters() && (
                <span className="ml-1 bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5">
                  {Object.values(filters).filter(v => v !== "").length}
                </span>
              )}
            </button>

            {hasActiveFilters() && (
              <button
                onClick={clearFilters}
                className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 flex items-center gap-2 transition"
              >
                <FaTimes size={12} />
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Payment Terms</label>
                <select
                  value={filters.terms}
                  onChange={(e) => handleFilterChange("terms", e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">All Terms</option>
                  <option value="cash">Cash</option>
                  <option value="bank">Bank</option>
                  <option value="credit">Credit</option>
                  <option value="split">Split</option>
                </select>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Results Count */}
      <div className="mb-4 text-sm text-gray-600">
        Showing {paginatedItems.length} of {totalCount} sales records
        {searchTerm && ` matching "${searchTerm}"`}
        {filters.terms && ` with terms: ${filters.terms}`}
        {(filters.startDate || filters.endDate) && ` between ${filters.startDate || "start"} and ${filters.endDate || "end"}`}
      </div>

      {/* Sales Table */}
      <div className="overflow-x-auto bg-white rounded-lg shadow">
        <table className="w-full text-sm">
          <thead className="bg-gradient-to-r from-blue-600 to-blue-500 text-white">
            <tr>
{["SR", "Date", "Terms", "Party", "Bill No", "dueDate", "Narration", "Total Basic", "Total Tax", "F+O+R", "Grand Total", "Created By", "Action"]
  .map((h) => <th key={h} className="p-3 border border-gray-200 whitespace-nowrap text-left font-medium">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {paginatedItems.length === 0 ? (
              <tr>
                <td colSpan={13} className="text-center p-8 text-gray-500">
                  {searchTerm || hasActiveFilters()
                    ? "No sales records match your search/filters"
                    : "No sales records found"}
                </td>
              </tr>
            ) : (
              paginatedItems.map((item, index) => (
                <tr key={item.id} className="border-b hover:bg-blue-50">
                  <td className="p-3 border border-gray-200 whitespace-nowrap">
                    {(currentPage - 1) * pageSize + index + 1}
                  </td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">{item.date || "-"}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">
                    <span className={`px-2 py-1 rounded text-xs font-medium ${item.terms?.toLowerCase() === "credit"
                        ? "bg-yellow-100 text-yellow-800"
                        : item.terms?.toLowerCase() === "cash"
                          ? "bg-green-100 text-green-800"
                          : item.terms?.toLowerCase() === "bank"
                            ? "bg-blue-100 text-blue-800"
                              : item.terms?.toLowerCase() === "split"
                              ? "bg-purple-100 text-indigo-800"
                            : "bg-gray-100 text-gray-800"
                      }`}>
                      {item.terms || "-"}
                    </span>
                  </td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">{item.customer_name || "-"}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap font-medium">{item.bill_no}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">{item.dueDate || "-"}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap max-w-xs truncate">{item.narration || "-"}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">₹{Number(item.total_basic || 0).toFixed(2)}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">₹{Number(item.total_tax || 0).toFixed(2)}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap">₹{Number(item.F_O_R || 0).toFixed(2)}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap font-semibold">₹{Number(item.grand_total || 0).toFixed(2)}</td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap text-sm text-gray-600">
                    {item.created_by_name || "-"}
                  </td>
                  <td className="p-3 border border-gray-200 whitespace-nowrap text-center">
                    <button
                      onClick={() => handleViewVariants(item.id)}
                      className="bg-blue-100 p-2 rounded-full text-blue-600 hover:bg-blue-200"
                      title="View Items"
                    >
                      <FaEye />
                    </button>
                    <button
                      onClick={() => handleViewReceipt(item.id)}
                      className="bg-blue-100 p-2 rounded-full text-blue-500 hover:bg-blue-200 ml-1"
                      title="Print Receipt"
                    >
                      <FaPrint />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot className="bg-gray-50">
            <tr>
              <td colSpan={11} className="p-3 border border-gray-200 text-right font-semibold">Total (Current Page):</td>
              <td className="p-3 border border-gray-200 font-bold text-blue-600">₹{displayedTotal.toFixed(2)}</td>
              <td className="p-3 border border-gray-200"></td>
            </tr>
            {totalCount > pageSize && (
              <tr>
                <td colSpan={11} className="p-3 border border-gray-200 text-right font-semibold text-gray-500">Grand Total (All {totalCount} records):</td>
                <td className="p-3 border border-gray-200 font-bold text-green-600">₹{overallTotal.toFixed(2)}</td>
                <td className="p-3 border border-gray-200"></td>
              </tr>
            )}
          </tfoot>
        </table>
      </div>

      {/* ✅ Pagination Controls (reusable) */}
      {totalCount > 0 && (
        <div className="flex flex-col sm:flex-row justify-between items-center mt-4 gap-4">
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-700">
              Showing{" "}
              <span className="font-medium">
                {(currentPage - 1) * pageSize + 1}
              </span>{" "}
              to{" "}
              <span className="font-medium">
                {Math.min(currentPage * pageSize, totalCount)}
              </span>{" "}
              of <span className="font-medium">{totalCount}</span> items
            </span>

            <select
              value={pageSize}
              onChange={handlePageSizeChange}
              className="px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value={10}>10 per page</option>
              <option value={15}>15 per page</option>
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
            </select>
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            onPageChange={handlePageChange}
          />
        </div>
      )}

      {/* Receipt Modal */}
      {selectedReceipt && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex justify-center items-start pt-20 z-50">
          <div className="bg-white w-11/12 md:w-3/4 lg:w-1/2 rounded-xl shadow-2xl p-5 max-h-[85vh] overflow-y-auto">
            <div id="print-area">
              <div className="text-center mb-4">
                <h2 className="text-lg font-semibold">{selectedReceipt.branch_name ?? "Branch Name"}</h2>
                <p className="text-sm">{selectedReceipt.address ?? "Branch Address"}</p>
                {(selectedReceipt.branch_details?.gst_number || gstNumber) && (
                  <p className="text-sm">GST No: {selectedReceipt.branch_details?.gst_number || gstNumber}</p>
                )}
                <hr className="my-2 border-t" />
              </div>

              <div className="text-sm mb-2">
                <p><strong>Bill No:</strong> {selectedReceipt.bill_no ?? "-"} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<strong>Date:</strong> {selectedReceipt.date ?? "-"}</p>
                <p><strong>Customer:</strong> {selectedReceipt.customer_name ?? "-"} &nbsp; &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; <strong>Time:</strong> {selectedReceipt.time ?? "-"}</p>
                <p><strong>Mobile:</strong> {selectedReceipt.mobile ?? "-"}</p>
                <p><strong>Payment Mode:</strong> {selectedReceipt.payment_mode ?? "-"}</p>
                <p><strong>Party GST Number:</strong> {partyGstNumber}</p>
              </div>

              <hr className="my-2 border-t" />

              <table className="w-full text-sm border-collapse border">
                <thead>
                  <tr>
                    <th className="border p-1">SR</th>
                    <th className="border p-1">Item</th>
                    <th className="border p-1">Qty</th>
                    <th className="border p-1">Price</th>
                    <th className="border p-1">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedReceipt.items && selectedReceipt.items.length > 0 ? (
                    selectedReceipt.items.map((v: any, i: number) => (
                      <tr key={i} className="text-center">
                        <td className="border p-1">{i + 1}</td>
                        <td className="border p-1">{v.name ?? "-"}</td>
                        <td className="border p-1">{v.qty ?? 0}</td>
                        <td className="border p-1">{(v.price ?? 0).toFixed(2)}</td>
                        <td className="border p-1">{(v.amount ?? 0).toFixed(2)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="text-center p-2">No items found</td>
                    </tr>
                  )}
                </tbody>
              </table>

              <hr className="my-2 border-t" />

              <div className="text-sm space-y-1">
                <div className="flex justify-between">
                  <span><strong>Taxable Amount:</strong></span>
                  <span>{(selectedReceipt.total_basic ?? 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span><strong>Discount:</strong></span>
                  <span>-{(selectedReceipt.total_discount ?? 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span><strong>Tax (GST):</strong></span>
                  <span>{(selectedReceipt.tax_amount ?? 0).toFixed(2)}</span>
                </div>
                {(selectedReceipt.freight ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span><strong>Freight:</strong></span>
                    <span>{(selectedReceipt.freight ?? 0).toFixed(2)}</span>
                  </div>
                )}
                {(selectedReceipt.other_expense ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span><strong>Other Expense:</strong></span>
                    <span>{(selectedReceipt.other_expense ?? 0).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span><strong>Round Off:</strong></span>
                  <span>{(selectedReceipt.round_off ?? 0).toFixed(2)}</span>
                </div>
                <hr className="border-dashed my-1" />
                <div className="flex justify-between text-base font-bold">
                  <span>NET PAYABLE:</span>
                  <span>₹{(selectedReceipt.grand_total ?? 0).toFixed(2)}</span>
                </div>
              </div>

                              {selectedReceipt.payments?.length > 0 && (
                  <div className="mt-2 text-xs space-y-0.5">
                    <p className="font-bold">Payment Details</p>
                    {selectedReceipt.payments.map((p: any, i: number) => (
                      <div key={i} className="flex justify-between">
                        <span>{p.mode} – {p.account}{p.method ? ` (${p.method})` : ""}</span>
                        <span>₹{Number(p.amount).toFixed(2)}</span>
                      </div>
                    ))}
                    {Number(selectedReceipt.balance_due) > 0 && (
                      <div className="flex justify-between font-bold">
                        <span>Balance (Credit)</span>
                        <span>₹{Number(selectedReceipt.balance_due).toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}

              <hr className="my-2 border-t" />

              <div className="text-center mt-3 text-sm font-semibold">
                <p> THANKS FOR SHOPPING {selectedReceipt.customer_name}</p>
              </div>
            </div>

            <div className="text-center mt-5 flex flex-wrap justify-center gap-3">
              <button
                onClick={() => setSelectedReceipt(null)}
                className="bg-green-600 hover:bg-green-700 text-white px-8 py-2 rounded shadow"
              >
                OK
              </button>
              <button
                onClick={handlePrint}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded shadow"
                title="Thermal receipt (80mm)"
              >
                Print
              </button>
              <button
                onClick={handlePrintA4}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-2 rounded shadow flex items-center gap-2"
                title="Full A4 tax invoice"
              >
                <FaPrint size={13} />
                Print A4
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Variants Modal */}
      {selectedItem !== null && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex justify-center items-start pt-20 z-50">
          <div className="bg-white w-11/12 md:w-3/4 lg:w-1/2 rounded-xl shadow-2xl p-5">
            <div className="flex justify-between items-center border-b pb-2 mb-4">
              <h2 className="text-lg font-semibold text-blue-700">Item Variants</h2>
              <button
                onClick={() => setSelectedItem(null)}
                className="text-red-500 text-xl"
              >
                ✕
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto">
              <table className="w-full text-sm border">
                <thead className="bg-blue-600 text-white sticky top-0">
                  <tr>
                    <th className="p-2">SR</th>
                    {modalColumns.map(col => (
                      <th key={col} className="p-2">{col.toUpperCase()}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedVariants.length === 0 ? (
                    <tr>
                      <td colSpan={modalColumns.length + 1} className="text-center p-4 text-gray-500">
                        No variants found
                      </td>
                    </tr>
                  ) : (
                    paginatedVariants.map((v, i) => (
                      <tr key={i} className="text-center">
                        <td className="p-2 border">
                          {(variantPage - 1) * VARIANTS_PER_PAGE + i + 1}
                        </td>
                        {modalColumns.map(col => (
                          <td key={col} className="p-2 border">{v[col] ?? "-"}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* ✅ Variants Pagination (reusable) */}
            {Math.ceil(variants.length / VARIANTS_PER_PAGE) > 1 && (
              <div className="flex justify-center mt-4">
                <Pagination
                  currentPage={variantPage}
                  totalPages={Math.max(1, Math.ceil(variants.length / VARIANTS_PER_PAGE))}
                  onPageChange={(p) => setVariantPage(p)}
                />
              </div>
            )}

            <div className="text-center mt-5">
              <button
                onClick={() => setSelectedItem(null)}
                className="bg-green-600 hover:bg-green-700 text-white px-8 py-2 rounded shadow"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Addsalesitem;