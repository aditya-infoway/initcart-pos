// src/utils/invoiceFromPayload.ts
import type { InvoiceData } from "./printInvoiceA4";

export interface InvoiceLabels {
  title: string;          // "STOCK TRANSFER INVOICE" / "TAX INVOICE"
  buyerLabel: string;     // "Transfer To" / "Bill To"
  invoiceNoLabel: string; // "Transfer No" / "Sale No"
  dateLabel: string;      // "Transfer Date" / "Sale Date"
}

const cap = (s?: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

/** Backend `invoice` payload (invoice_payload.py) -> printInvoiceA4 ka InvoiceData */
export const invoiceDataFromPayload = (p: any, labels: InvoiceLabels): InvoiceData => {
  const s = p?.seller || {};
  const b = p?.buyer || {};
  const inv = p?.invoice_settings || {};
  const t = p?.totals || {};

  return {
    title: labels.title,
    buyerLabel: labels.buyerLabel,
    invoiceNoLabel: labels.invoiceNoLabel,
    dateLabel: labels.dateLabel,
    invoiceNo: p?.doc_no ?? "",
    date: p?.doc_date ?? "",
    placeOfSupply: b.state || "",
    createdBy: p?.created_by_name ?? "",
    extraMeta: p?.status ? [{ label: "Status", value: cap(p.status) }] : [],
    seller: {
      name: s.name || "Branch",
      address: s.address,
      city: s.city,
      state: s.state,
      pincode: s.pincode,
      phone: s.phone,
      email: s.email,
      gstin: s.gstin,
      pan: s.pan,
      logoUrl: s.logo_url,
      accountHolder: inv.bank_account_holder,
      bankName: inv.bank_name,
      accountNumber: inv.bank_account_number,
      ifsc: inv.bank_ifsc,
      bankBranch: inv.bank_branch,
      upiId: inv.bank_upi_id,
    },
    buyer: {
      name: b.name || "-",
      address: b.address,
      city: b.city,
      state: b.state,
      pincode: b.pincode,
      phone: b.phone,
      email: b.email,
      gstin: b.gstin,
      pan: b.pan,
    },
    items: (p?.items || []).map((it: any) => ({
      name: it.name || "-",
      variant: it.variant,
      hsn: it.hsn,
      qty: Number(it.qty ?? 0),
      unit: it.unit,
      rate: Number(it.rate ?? 0),
      discountPercent: Number(it.discount_percent ?? 0),
      taxable: Number(it.taxable ?? 0),
      taxPercent: Number(it.tax_percent ?? 0),
      cgst: Number(it.cgst ?? 0),
      sgst: Number(it.sgst ?? 0),
      igst: Number(it.igst ?? 0),
      amount: Number(it.amount ?? 0),
    })),
    totalTaxable: Number(t.taxable ?? 0),
    totalDiscount: Number(t.discount ?? 0),
    totalTax: Number(t.tax ?? 0),
    roundOff: 0,
    grandTotal: Number(t.net ?? 0),
    narration: p?.note ?? "",
    gstInclusive: !!p?.gst_inclusive,
    taxMode: p?.is_igst ? "igst" : "cgst_sgst",
    termsHtml: inv.terms_conditions || "",
  };
};