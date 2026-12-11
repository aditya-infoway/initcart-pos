// src/components/settings/InvoiceBankTermsForm.tsx(without theme)
import React from "react";
import RichTextEditor from "../common/RichTextEditor";

export interface InvoiceFormValues {
  account_holder: string;
  bank_name: string;
  account_number: string;
  ifsc: string;
  bank_branch: string;
  upi_id: string;
  terms: string;
}

export const EMPTY_INVOICE_FORM: InvoiceFormValues = {
  account_holder: "",
  bank_name: "",
  account_number: "",
  ifsc: "",
  bank_branch: "",
  upi_id: "",
  terms: "",
};

/** Settings API data -> form values (prefix: "stock_transfer" | "b2b") */
export const invoiceFormFromData = (data: any, prefix: string): InvoiceFormValues => ({
  account_holder: data?.[`${prefix}_bank_account_holder`] || "",
  bank_name: data?.[`${prefix}_bank_name`] || "",
  account_number: data?.[`${prefix}_bank_account_number`] || "",
  ifsc: data?.[`${prefix}_bank_ifsc`] || "",
  bank_branch: data?.[`${prefix}_bank_branch`] || "",
  upi_id: data?.[`${prefix}_bank_upi_id`] || "",
  terms: data?.[`${prefix}_terms_conditions`] || "",
});

/** Form values -> API payload */
export const invoiceFormToPayload = (v: InvoiceFormValues, prefix: string) => ({
  [`${prefix}_bank_account_holder`]: v.account_holder.trim(),
  [`${prefix}_bank_name`]: v.bank_name.trim(),
  [`${prefix}_bank_account_number`]: v.account_number.replace(/\s/g, ""),
  [`${prefix}_bank_ifsc`]: v.ifsc.trim().toUpperCase(),
  [`${prefix}_bank_branch`]: v.bank_branch.trim(),
  [`${prefix}_bank_upi_id`]: v.upi_id.trim(),
  [`${prefix}_terms_conditions`]: v.terms,
});

export const validateInvoiceForm = (v: InvoiceFormValues): string | null => {
  const ifsc = v.ifsc.trim().toUpperCase();
  const acc = v.account_number.replace(/\s/g, "");
  const upi = v.upi_id.trim();
  if (ifsc && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return "Invalid IFSC code (e.g. SBIN0001234)";
  if (acc && !/^\d{9,18}$/.test(acc)) return "Account number must be 9 to 18 digits";
  if (upi && !/^[\w.\-]{2,256}@[A-Za-z]{2,64}$/.test(upi)) return "Invalid UPI ID (e.g. name@bank)";
  return null;
};

interface Props {
  title: string;
  description?: string;
  values: InvoiceFormValues;
  onChange: (v: InvoiceFormValues) => void;
  onSave: () => void;
  saving: boolean;
  buttonClass?: string;
}

const InvoiceBankTermsForm: React.FC<Props> = ({
  title,
  description,
  values,
  onChange,
  onSave,
  saving,
  buttonClass = "bg-indigo-600 hover:bg-indigo-700",
}) => {
  const set = (key: keyof InvoiceFormValues, value: string) => onChange({ ...values, [key]: value });

  const inputCls = "w-full px-3 py-2 border border-gray-300 rounded-md";
  const labelCls = "text-sm font-medium text-gray-600";

  return (
    <div className="mt-6 border-t pt-4">
      <span className="font-medium text-gray-700 block">{title}</span>
      {description && <p className="text-xs text-gray-400 mt-1 mb-4">{description}</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Account Holder Name</label>
          <input type="text" value={values.account_holder} maxLength={150}
            onChange={(e) => set("account_holder", e.target.value)}
            placeholder="e.g. ABC Traders" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Bank Name</label>
          <input type="text" value={values.bank_name} maxLength={100}
            onChange={(e) => set("bank_name", e.target.value)}
            placeholder="e.g. State Bank of India" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Account Number</label>
          <input type="text" inputMode="numeric" value={values.account_number} maxLength={18}
            onChange={(e) => set("account_number", e.target.value.replace(/[^\d]/g, ""))}
            placeholder="9 to 18 digits" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>IFSC Code</label>
          <input type="text" value={values.ifsc} maxLength={11}
            onChange={(e) => set("ifsc", e.target.value.toUpperCase())}
            placeholder="e.g. SBIN0001234" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Bank Branch</label>
          <input type="text" value={values.bank_branch} maxLength={100}
            onChange={(e) => set("bank_branch", e.target.value)}
            placeholder="e.g. Navrangpura, Ahmedabad" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>UPI ID</label>
          <input type="text" value={values.upi_id} maxLength={100}
            onChange={(e) => set("upi_id", e.target.value)}
            placeholder="e.g. abctraders@sbi" className={inputCls} />
        </div>
      </div>

      <div className="mt-4">
        <label className="text-sm font-medium text-gray-600 block mb-1">
          Terms &amp; Conditions
          <span className="text-xs text-gray-400 font-normal ml-2">(invoice me declaration se upar dikhega)</span>
        </label>
        <RichTextEditor
          value={values.terms}
          onChange={(html) => set("terms", html)}
          placeholder="e.g. 1. Goods once sent will not be taken back..."
          minHeight={150}
        />
      </div>

      <div className="flex justify-center mt-4">
        <button onClick={onSave} disabled={saving}
          className={`px-6 h-10 text-white rounded disabled:opacity-50 ${buttonClass}`}>
          {saving ? "Saving..." : "Save Invoice Details"}
        </button>
      </div>
    </div>
  );
};

export default InvoiceBankTermsForm;