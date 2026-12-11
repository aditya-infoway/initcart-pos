// src/utils/printInvoiceA4.ts
// Reusable A4 invoice printer (Sales / Stock Transfer / B2B sab me use hoga)

import { sanitizeRichText, hasRichTextContent } from "./sanitizeRichText";

export interface InvoiceParty {
  name: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  pan?: string;
}

export interface InvoiceSeller extends InvoiceParty {
  logoUrl?: string;
  accountHolder?: string;
  bankName?: string;
  accountNumber?: string;
  ifsc?: string;
  bankBranch?: string;
  upiId?: string;
}

export interface InvoiceItem {
  name: string;
  variant?: string;
  hsn?: string;
  qty: number;
  unit?: string;
  rate: number;
  discountPercent?: number;
  taxable: number;
  taxPercent: number;
  cgst?: number;
  sgst?: number;
  igst?: number;
  amount: number;
}

export interface InvoiceData {
  title?: string;               // default "TAX INVOICE"
  copyLabel?: string;   
  invoiceNoLabel?: string;      // default "Invoice No"
  dateLabel?: string;           // default "Date"        // e.g. "(ORIGINAL FOR RECIPIENT)"
  buyerLabel?: string;          // default "Bill To"
  invoiceNo: string;
  date: string;
  time?: string;
  dueDate?: string;
  paymentTerms?: string;
  placeOfSupply?: string;
  createdBy?: string;
  extraMeta?: { label: string; value: string }[];
  seller: InvoiceSeller;
  buyer: InvoiceParty;
  items: InvoiceItem[];
  totalTaxable?: number;        // default = items taxable sum
  totalDiscount?: number;
  totalTax?: number;            // default = items tax sum
  freight?: number;
  otherExpense?: number;
  roundOff?: number;
  grandTotal: number;
  narration?: string;
  gstInclusive?: boolean;
  taxMode?: "cgst_sgst" | "igst"; // default: items se auto
  declaration?: string;
  termsHtml?: string;           // rich text (settings editor se) — print se pehle sanitize hota hai
  terms?: string[];             // plain list (termsHtml na ho tab use hota hai)
}

/* ───────── helpers ───────── */
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const esc = (v: unknown): string =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const escBr = (v: unknown): string => esc(v).replace(/\r?\n/g, "<br/>");

const money = (v: unknown): string =>
  num(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const qtyFmt = (v: unknown): string => String(Number(num(v).toFixed(3)));

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen",
  "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const twoDigits = (n: number): string =>
  n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? " " + ONES[n % 10] : "");

const threeDigits = (n: number): string => {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return (h ? ONES[h] + " Hundred" + (r ? " " : "") : "") + (r ? twoDigits(r) : "");
};

/** Indian numbering: Crore / Lakh / Thousand */
export const amountInWords = (amount: number): string => {
  const totalPaise = Math.round(Math.abs(num(amount)) * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  const crore = Math.floor(rupees / 10000000);
  const lakh = Math.floor(rupees / 100000) % 100;
  const thousand = Math.floor(rupees / 1000) % 100;
  const rest = rupees % 1000;

  const parts: string[] = [];
  if (crore) parts.push(threeDigits(crore) + " Crore");
  if (lakh) parts.push(twoDigits(lakh) + " Lakh");
  if (thousand) parts.push(twoDigits(thousand) + " Thousand");
  if (rest) parts.push(threeDigits(rest));

  const rupeeWords = parts.length ? parts.join(" ") : "Zero";
  const paiseWords = paise ? " and " + twoDigits(paise) + " Paise" : "";
  return `Rupees ${rupeeWords}${paiseWords} Only`;
};

/* ───────── HTML builder ───────── */
interface Col {
  label: string;
  w: string;
  cls: string;
  cell: (it: InvoiceItem, i: number) => string;
  total?: string;
}

export const buildInvoiceHtml = (d: InvoiceData): string => {
  const items = d.items || [];

  const sumCgst = items.reduce((s, i) => s + num(i.cgst), 0);
  const sumSgst = items.reduce((s, i) => s + num(i.sgst), 0);
  const sumIgst = items.reduce((s, i) => s + num(i.igst), 0);
  const sumQty = items.reduce((s, i) => s + num(i.qty), 0);
  const sumTaxable = items.reduce((s, i) => s + num(i.taxable), 0);
  const sumAmount = items.reduce((s, i) => s + num(i.amount), 0);

  const isIgst = d.taxMode ? d.taxMode === "igst" : sumIgst > 0 && sumCgst + sumSgst === 0;

  const totalTaxable = d.totalTaxable ?? sumTaxable;
  const totalTax = d.totalTax ?? sumCgst + sumSgst + sumIgst;
  const freight = num(d.freight);
  const other = num(d.otherExpense);
  const roundOff = num(d.roundOff);
  const discount = num(d.totalDiscount);

  const s = d.seller;
  const b = d.buyer;

  const locLine = (p: InvoiceParty) =>
    [[p.city, p.state].filter(Boolean).join(", "), p.pincode].filter(Boolean).join(" - ");

  /* ── Items table columns ── */
  const cols: Col[] = [
    { label: "Sr", w: "4%", cls: "c", cell: (_it, i) => String(i + 1) },
    {
      label: "Description of Goods",
      w: isIgst ? "33%" : "28%",
      cls: "l",
      cell: (it) =>
        `<b>${esc(it.name)}</b>${it.variant ? `<div class="sub">${esc(it.variant)}</div>` : ""}`,
    },
    { label: "HSN", w: "7%", cls: "c", cell: (it) => esc(it.hsn || "-") },
    {
      label: "Qty",
      w: "8%",
      cls: "r",
      cell: (it) => `${qtyFmt(it.qty)} ${esc(it.unit || "")}`,
      total: qtyFmt(sumQty),
    },
    { label: "Rate", w: "8%", cls: "r", cell: (it) => money(it.rate) },
    {
      label: "Disc %",
      w: "5%",
      cls: "r",
      cell: (it) => (num(it.discountPercent) ? num(it.discountPercent).toFixed(2) : "-"),
    },
    { label: "Taxable", w: "9%", cls: "r", cell: (it) => money(it.taxable), total: money(sumTaxable) },
    {
      label: "GST %",
      w: "5%",
      cls: "r",
      cell: (it) => (num(it.taxPercent) ? num(it.taxPercent).toFixed(2).replace(/\.00$/, "") : "0"),
    },
  ];

  if (isIgst) {
    cols.push({ label: "IGST", w: "11%", cls: "r", cell: (it) => money(it.igst), total: money(sumIgst) });
  } else {
    cols.push({ label: "CGST", w: "8%", cls: "r", cell: (it) => money(it.cgst), total: money(sumCgst) });
    cols.push({ label: "SGST", w: "8%", cls: "r", cell: (it) => money(it.sgst), total: money(sumSgst) });
  }
  cols.push({ label: "Amount", w: "10%", cls: "r", cell: (it) => money(it.amount), total: money(sumAmount) });

  const headHtml = cols.map((c) => `<th style="width:${c.w}">${c.label}</th>`).join("");

  const bodyHtml = items.length
    ? items
        .map(
          (it, i) =>
            `<tr>${cols.map((c) => `<td class="${c.cls}">${c.cell(it, i)}</td>`).join("")}</tr>`
        )
        .join("")
    : `<tr><td colspan="${cols.length}" class="c">No items</td></tr>`;

  const totalRowHtml =
    `<tr class="tot"><td colspan="3" class="r">Total</td>` +
    cols
      .slice(3)
      .map((c) => `<td class="${c.cls}">${c.total ?? ""}</td>`)
      .join("") +
    `</tr>`;

  /* ── HSN-wise tax summary ── */
  const hsnMap = new Map<
    string,
    { hsn: string; rate: number; taxable: number; cgst: number; sgst: number; igst: number }
  >();
  items.forEach((it) => {
    const key = `${it.hsn || "-"}|${num(it.taxPercent)}`;
    const row =
      hsnMap.get(key) ||
      { hsn: it.hsn || "-", rate: num(it.taxPercent), taxable: 0, cgst: 0, sgst: 0, igst: 0 };
    row.taxable += num(it.taxable);
    row.cgst += num(it.cgst);
    row.sgst += num(it.sgst);
    row.igst += num(it.igst);
    hsnMap.set(key, row);
  });
  const hsnRows = Array.from(hsnMap.values());

  const hsnHead = isIgst
    ? `<th>HSN</th><th>Taxable Value</th><th>GST %</th><th>IGST</th><th>Total Tax</th>`
    : `<th>HSN</th><th>Taxable Value</th><th>GST %</th><th>CGST</th><th>SGST</th><th>Total Tax</th>`;

  const hsnBody = hsnRows
    .map((r) => {
      const tax = r.cgst + r.sgst + r.igst;
      return isIgst
        ? `<tr><td class="c">${esc(r.hsn)}</td><td class="r">${money(r.taxable)}</td><td class="r">${r.rate}</td><td class="r">${money(r.igst)}</td><td class="r">${money(tax)}</td></tr>`
        : `<tr><td class="c">${esc(r.hsn)}</td><td class="r">${money(r.taxable)}</td><td class="r">${r.rate}</td><td class="r">${money(r.cgst)}</td><td class="r">${money(r.sgst)}</td><td class="r">${money(tax)}</td></tr>`;
    })
    .join("");

  const hsnFoot = isIgst
    ? `<tr class="tot"><td class="r">Total</td><td class="r">${money(sumTaxable)}</td><td></td><td class="r">${money(sumIgst)}</td><td class="r">${money(sumIgst)}</td></tr>`
    : `<tr class="tot"><td class="r">Total</td><td class="r">${money(sumTaxable)}</td><td></td><td class="r">${money(sumCgst)}</td><td class="r">${money(sumSgst)}</td><td class="r">${money(sumCgst + sumSgst)}</td></tr>`;

  /* ── Bill To + Invoice meta (label : value, koi vertical line nahi) ── */
  const kv = (label: string, valueHtml: string, bold = false): string =>
    valueHtml
      ? `<tr><td class="mk">${esc(label)}</td><td class="mc">:</td><td class="mv${bold ? " b" : ""}">${valueHtml}</td></tr>`
      : "";

  const buyerAddress = [b.address ? escBr(b.address) : "", locLine(b) ? esc(locLine(b)) : ""]
    .filter(Boolean)
    .join("<br/>");

  const buyerRows = [
    kv("Name", esc(b.name), true),
    kv("Address", buyerAddress),
    kv("Phone", esc(b.phone || "")),
    kv("Email", esc(b.email || "")),
    kv("GSTIN", esc(b.gstin || ""), true),
    kv("PAN", esc(b.pan || "")),
    kv("State", esc(b.state || "")),
  ].join("");

  const metaRows = [
    kv(d.invoiceNoLabel || "Invoice No", esc(d.invoiceNo), true), 
    kv(d.dateLabel || "Date", esc(d.date + (d.time ? "  " + d.time : "")), true),
    kv("Payment Terms", esc(d.paymentTerms || "")),
    kv("Due Date", esc(d.dueDate || "")),
    kv("Place of Supply", esc(d.placeOfSupply || "")),
    ...(d.extraMeta || []).map((m) => kv(m.label, esc(m.value))),
    kv("Created By", esc(d.createdBy || "")),
  ].join("");

  /* ── Totals (right) ── */
  const totalsRows: string[] = [];
  const tr = (label: string, val: string, cls = "") =>
    totalsRows.push(`<tr class="${cls}"><td>${label}</td><td class="r">${val}</td></tr>`);

  tr("Total Taxable Value", money(totalTaxable));
  if (isIgst) {
    tr("IGST", money(sumIgst || totalTax));
  } else {
    tr("CGST", money(sumCgst));
    tr("SGST", money(sumSgst));
  }
  tr("Total Tax", money(totalTax));
  if (freight) tr("Freight", money(freight));
  if (other) tr("Other Expense", money(other));
  tr("Round Off", (roundOff < 0 ? "-" : "") + money(Math.abs(roundOff)));
  tr("GRAND TOTAL", "₹ " + money(d.grandTotal), "grand");
  if (discount) tr("Discount given (already deducted)", money(discount), "info");

  /* ── Bank details ── */
  const bankLines = [
    s.accountHolder && `A/c Holder: <b>${esc(s.accountHolder)}</b>`,
    s.bankName && `Bank: <b>${esc(s.bankName)}</b>`,
    s.accountNumber && `A/c No: <b>${esc(s.accountNumber)}</b>`,
    s.ifsc && `IFSC: <b>${esc(s.ifsc)}</b>`,
    s.bankBranch && `Branch: <b>${esc(s.bankBranch)}</b>`,
    s.upiId && `UPI: <b>${esc(s.upiId)}</b>`,
  ].filter(Boolean);

  /* ── Terms & Conditions (declaration se upar) ── */
  const termsRich = d.termsHtml && hasRichTextContent(d.termsHtml) ? sanitizeRichText(d.termsHtml) : "";
  const termsPlain = (d.terms || []).filter(Boolean);
  const termsBlock = termsRich
    ? termsRich
    : termsPlain.length
    ? termsPlain.map((t, i) => `<div>${i + 1}. ${esc(t)}</div>`).join("")
    : "";

  const declaration =
    d.declaration ??
    "We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.";

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<title>${esc(d.title || "Invoice")} ${esc(d.invoiceNo)}</title>
<style>
  @page { size: A4 portrait; margin: 8mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 10px; color: #000; }
  table { width: 100%; border-collapse: collapse; }
  .sec { border: 1px solid #000; margin-top: -1px; }
  .sec:first-child { margin-top: 0; }
  .items th, .items td, .hsn th, .hsn td { border: 1px solid #000; padding: 3px 4px; }
  .items th, .hsn th { background: #e8e8e8; font-size: 9.5px; }
  .items thead, .hsn thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  .l { text-align: left; } .r { text-align: right; } .c { text-align: center; }
  .sub { font-size: 8.5px; color: #444; margin-top: 1px; }
  .tot td { font-weight: bold; background: #f3f3f3; }
  .title { text-align: center; font-size: 15px; font-weight: bold; padding: 5px 0; letter-spacing: 1px; position: relative; }
  .copy { position: absolute; right: 6px; top: 7px; font-size: 8px; font-weight: normal; letter-spacing: 0; }
  .seller td { padding: 6px 8px; vertical-align: middle; }
  .seller .name { font-size: 16px; font-weight: bold; }
  .logo { max-height: 55px; max-width: 110px; }

  /* Bill To + Invoice meta: koi vertical line nahi, label : value rows */
  .two > tbody > tr > td { vertical-align: top; padding: 6px 8px; width: 50%; border: none; }
  .two > tbody > tr > td + td { padding-left: 18px; }
  .lbl { font-size: 9px; font-weight: bold; text-transform: uppercase; color: #333; margin-bottom: 3px; }
  .kv td { padding: 1.5px 0; vertical-align: top; }
  .mk { width: 30%; color: #333; white-space: nowrap; }
  .mc { width: 3%; text-align: center; color: #333; }
  .mv { word-break: break-word; }
  .mv.b { font-weight: bold; }

  .keep { page-break-inside: avoid; break-inside: avoid; }
  .bottom td { vertical-align: top; }
  .bottom td.left { width: 55%; padding: 6px 8px; border-right: 1px solid #000; }
  .bottom td.right { width: 45%; padding: 0; }
  .sum td { padding: 3px 8px; border-bottom: 1px solid #ccc; }
  .sum tr.grand td { font-size: 13px; font-weight: bold; border-top: 1px solid #000; border-bottom: 1px solid #000; background: #f0f0f0; }
  .sum tr.info td { font-size: 8.5px; color: #555; font-style: italic; border-bottom: none; }
  .words { font-weight: bold; margin: 2px 0 6px; }
  .terms { padding: 6px 8px; }
  .rt { font-size: 9.5px; line-height: 1.35; }
  .rt ul { margin: 2px 0 2px 16px; padding: 0; list-style: disc; }
  .rt ol { margin: 2px 0 2px 16px; padding: 0; list-style: decimal; }
  .rt p, .rt div { margin: 0; }
  .sign td { padding: 6px 8px; vertical-align: bottom; height: 70px; }
  .small { font-size: 9px; }
  .foot { text-align: center; font-size: 8.5px; color: #555; padding-top: 4px; }
</style>
</head>
<body>

<div class="sec title">${esc(d.title || "TAX INVOICE")}${d.copyLabel ? `<span class="copy">${esc(d.copyLabel)}</span>` : ""}</div>

<div class="sec">
  <table class="seller"><tr>
    ${s.logoUrl ? `<td style="width:15%"><img class="logo" src="${esc(s.logoUrl)}" onerror="this.style.display='none'"/></td>` : ""}
    <td>
      <div class="name">${esc(s.name)}</div>
      ${s.address ? `<div>${escBr(s.address)}</div>` : ""}
      ${locLine(s) ? `<div>${esc(locLine(s))}</div>` : ""}
      ${s.phone || s.email ? `<div>${s.phone ? "Ph: " + esc(s.phone) : ""}${s.phone && s.email ? " &nbsp;|&nbsp; " : ""}${s.email ? "Email: " + esc(s.email) : ""}</div>` : ""}
      ${s.gstin || s.pan ? `<div>${s.gstin ? "<b>GSTIN: " + esc(s.gstin) + "</b>" : ""}${s.gstin && s.pan ? " &nbsp;|&nbsp; " : ""}${s.pan ? "PAN: " + esc(s.pan) : ""}</div>` : ""}
    </td>
  </tr></table>
</div>

<div class="sec">
  <table class="two"><tbody><tr>
    <td>
      <div class="lbl">${esc(d.buyerLabel || "Bill To")}</div>
      <table class="kv">${buyerRows}</table>
    </td>
    <td>
      <div class="lbl">Invoice Details</div>
      <table class="kv">${metaRows}</table>
    </td>
  </tr></tbody></table>
</div>

<div class="sec" style="border-top:none">
  <table class="items">
    <thead><tr>${headHtml}</tr></thead>
    <tbody>${bodyHtml}${totalRowHtml}</tbody>
  </table>
</div>

<div class="keep">
  <div class="sec">
    <table class="bottom"><tr>
      <td class="left">
        <div class="lbl">Amount in Words</div>
        <div class="words">${esc(amountInWords(d.grandTotal))}</div>
        ${d.gstInclusive ? `<div class="small"><i>Prices are inclusive of GST.</i></div>` : ""}
        ${d.narration ? `<div style="margin-top:6px"><div class="lbl">Narration</div><div>${escBr(d.narration)}</div></div>` : ""}
        ${bankLines.length ? `<div style="margin-top:6px"><div class="lbl">Bank Details</div><div style="line-height:1.5">${bankLines.join("<br/>")}</div></div>` : ""}
      </td>
      <td class="right"><table class="sum">${totalsRows.join("")}</table></td>
    </tr></table>
  </div>

  ${
    hsnRows.length
      ? `<div class="sec"><table class="hsn"><thead><tr>${hsnHead}</tr></thead><tbody>${hsnBody}${hsnFoot}</tbody></table></div>`
      : ""
  }

  ${
    termsBlock
      ? `<div class="sec"><div class="terms"><div class="lbl">Terms &amp; Conditions</div><div class="rt">${termsBlock}</div></div></div>`
      : ""
  }

  <div class="sec">
    <table class="sign"><tr>
      <td style="width:60%">
        <div class="lbl">Declaration</div>
        <div class="small">${esc(declaration)}</div>
      </td>
      <td class="r" style="border-left:1px solid #000">
        <div>For <b>${esc(s.name)}</b></div>
        <div style="margin-top:42px">Authorised Signatory</div>
      </td>
    </tr></table>
  </div>
  <div class="foot">This is a computer generated invoice.</div>
</div>

<script>
  window.onload = function () {
    setTimeout(function () { window.focus(); window.print(); }, 300);
  };
  window.onafterprint = function () { window.close(); };
</script>
</body>
</html>`;
};

/** A4 print window kholta hai. Popup block ho to false return karta hai. */
export const printInvoiceA4 = (data: InvoiceData): boolean => {
  const w = window.open("", "_blank", "width=900,height=1000");
  if (!w) return false;
  w.document.open();
  w.document.write(buildInvoiceHtml(data));
  w.document.close();
  return true;
};