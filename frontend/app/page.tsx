"use client";

import { useEffect, useState } from "react";

type Health = {
  status: string;
  service: string;
};

type ExtractedInvoice = {
  invoice_number?: string;
  sales_order_number?: string;
  customer_name: string;
  customer_id?: string;
  invoice_date?: string;
  order_date?: string;
  due_date?: string;
  ship_date?: string;
  purchase_order_number?: string;
  salesperson?: string;
  account_number?: string;
  subtotal?: number;
  tax_rate?: number;
  tax_amt?: number;
  freight?: number;
  other?: number;
  total_amount: number;
  total_due?: number;
  currency: string;
  bill_to_address?: string;
  ship_to_address?: string;
  ship_via?: string;
  terms?: string;
  line_items: {
    line_number: number;
    item_number?: string;
    product: string;
    product_id?: string;
    quantity: number;
    order_qty?: number;
    unit_price: number;
    unit_price_discount?: number;
    line_total: number;
  }[];
  source_file: string;
};

export default function HomePage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [invoice, setInvoice] = useState<ExtractedInvoice | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{
    success: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    async function fetchHealth() {
      try {
        const res = await fetch("http://127.0.0.1:5000/api/health");
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as Health;
        setHealth(data);
      } catch (err: any) {
        setError(err.message ?? "Failed to reach backend");
      }
    }
    fetchHealth();
  }, []);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    setUploading(true);
    setUploadError(null);
    setInvoice(null);

    try {
      const res = await fetch("http://127.0.0.1:5000/api/upload", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Upload failed with status ${res.status}`);
      }
      const json = (await res.json()) as { status: string; data: ExtractedInvoice };
      setInvoice(json.data);
    } catch (err: any) {
      setUploadError(err.message ?? "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    if (!invoice) return;

    setSaving(true);
    setSaveStatus(null);

    try {
      const res = await fetch("http://127.0.0.1:5000/api/save", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(invoice),
      });

      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `Save failed with status ${res.status}`);
      }

      const json = (await res.json()) as { status: string; data: any };
      setSaveStatus({
        success: true,
        message: `Invoice saved successfully! Sales Order ID: ${json.data.sales_order_id || "N/A"}`,
      });
    } catch (err: any) {
      setSaveStatus({
        success: false,
        message: err.message ?? "Failed to save invoice",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-6 px-4 py-10">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">
          Invoice Document Extraction
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Case study app using Next.js (frontend) and Flask (backend).
        </p>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-medium text-slate-800">Backend status</h2>
        <div className="mt-2 text-sm">
          {health && (
            <span className="text-emerald-700">
              Connected to {health.service} ({health.status})
            </span>
          )}
          {!health && !error && (
            <span className="text-slate-500">Checking backend...</span>
          )}
          {error && <span className="text-red-600">Error: {error}</span>}
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
        <h2 className="text-sm font-medium text-slate-800">Upload an invoice</h2>
        <p className="mt-1 text-xs text-slate-500">
          Upload a PDF or text invoice file. The AI will extract structured data matching the SalesOrderHeader/SalesOrderDetail schema.
        </p>
        <div className="mt-3 flex items-center gap-3">
          <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100">
            <span>{uploading ? "Uploading..." : "Choose file"}</span>
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
              className="hidden"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </label>
          {invoice?.source_file && (
            <span className="truncate text-xs text-slate-600">
              Last uploaded: {invoice.source_file}
            </span>
          )}
        </div>
        {uploadError && (
          <p className="mt-2 text-xs text-red-600">Upload error: {uploadError}</p>
        )}
      </section>

      {invoice && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-medium text-slate-800">Extracted invoice</h2>
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:bg-blue-400"
            >
              {saving ? "Saving..." : "Save to Database"}
            </button>
          </div>
          {saveStatus && (
            <div
              className={`mb-3 rounded-md px-3 py-2 text-xs ${
                saveStatus.success
                  ? "bg-emerald-50 text-emerald-700"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {saveStatus.message}
            </div>
          )}
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="font-semibold text-slate-700">Invoice #</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.invoice_number || invoice.sales_order_number || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, invoice_number: e.target.value, sales_order_number: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Customer ID</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.customer_id || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, customer_id: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Customer Name</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.customer_name}
                onChange={(e) =>
                  setInvoice({ ...invoice, customer_name: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Account Number</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.account_number || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, account_number: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Invoice Date</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.invoice_date || invoice.order_date || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, invoice_date: e.target.value, order_date: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Due Date</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.due_date || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, due_date: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">P.O. #</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.purchase_order_number || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, purchase_order_number: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Salesperson</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.salesperson || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, salesperson: e.target.value })
                }
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="font-semibold text-slate-700">Bill To Address</div>
              <textarea
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                rows={3}
                value={invoice.bill_to_address || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, bill_to_address: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Ship To Address</div>
              <textarea
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                rows={3}
                value={invoice.ship_to_address || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, ship_to_address: e.target.value })
                }
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="font-semibold text-slate-700">Ship Via</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.ship_via || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, ship_via: e.target.value })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Terms</div>
              <input
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.terms || ""}
                onChange={(e) =>
                  setInvoice({ ...invoice, terms: e.target.value })
                }
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="font-semibold text-slate-700">Subtotal</div>
              <input
                type="number"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.subtotal || 0}
                onChange={(e) =>
                  setInvoice({ ...invoice, subtotal: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Tax Rate (%)</div>
              <input
                type="number"
                step="0.01"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.tax_rate || 0}
                onChange={(e) =>
                  setInvoice({ ...invoice, tax_rate: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Tax Amount</div>
              <input
                type="number"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.tax_amt || 0}
                onChange={(e) =>
                  setInvoice({ ...invoice, tax_amt: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Freight</div>
              <input
                type="number"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.freight || 0}
                onChange={(e) =>
                  setInvoice({ ...invoice, freight: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Other</div>
              <input
                type="number"
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                value={invoice.other || 0}
                onChange={(e) =>
                  setInvoice({ ...invoice, other: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <div className="font-semibold text-slate-700">Total</div>
              <div className="mt-1 flex gap-2">
                <input
                  type="number"
                  className="w-full rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                  value={invoice.total_amount || invoice.total_due || 0}
                  onChange={(e) =>
                    setInvoice({
                      ...invoice,
                      total_amount: Number(e.target.value),
                      total_due: Number(e.target.value),
                    })
                  }
                />
                <input
                  className="w-20 rounded border border-slate-300 px-2 py-1 text-xs text-slate-800"
                  value={invoice.currency}
                  onChange={(e) =>
                    setInvoice({ ...invoice, currency: e.target.value })
                  }
                />
              </div>
            </div>
          </div>

          <div className="mt-4">
            <div className="mb-1 text-xs font-semibold text-slate-700">Line items</div>
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50">
                    <th className="border border-slate-200 px-2 py-1 text-left">#</th>
                    <th className="border border-slate-200 px-2 py-1 text-left">Item #</th>
                    <th className="border border-slate-200 px-2 py-1 text-left">Product</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Qty</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Unit price</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Discount</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Line total</th>
                  </tr>
                </thead>
                <tbody>
                  {invoice.line_items.map((item, idx) => (
                    <tr key={item.line_number ?? idx}>
                      <td className="border border-slate-200 px-2 py-1">
                        {item.line_number}
                      </td>
                      <td className="border border-slate-200 px-0 py-0">
                        <input
                          className="h-full w-full border-0 px-2 py-1 text-xs"
                          value={item.item_number || ""}
                          onChange={(e) => {
                            const copy = { ...invoice };
                            copy.line_items = [...copy.line_items];
                            copy.line_items[idx] = {
                              ...copy.line_items[idx],
                              item_number: e.target.value,
                            };
                            setInvoice(copy);
                          }}
                        />
                      </td>
                      <td className="border border-slate-200 px-0 py-0">
                        <input
                          className="h-full w-full border-0 px-2 py-1 text-xs"
                          value={item.product}
                          onChange={(e) => {
                            const copy = { ...invoice };
                            copy.line_items = [...copy.line_items];
                            copy.line_items[idx] = {
                              ...copy.line_items[idx],
                              product: e.target.value,
                            };
                            setInvoice(copy);
                          }}
                        />
                      </td>
                      <td className="border border-slate-200 px-0 py-0 text-right">
                        <input
                          type="number"
                          className="h-full w-full border-0 px-2 py-1 text-right text-xs"
                          value={item.quantity || item.order_qty || 0}
                          onChange={(e) => {
                            const copy = { ...invoice };
                            copy.line_items = [...copy.line_items];
                            const quantity = Number(e.target.value);
                            const unit_price = copy.line_items[idx].unit_price;
                            const discount = copy.line_items[idx].unit_price_discount || 0;
                            copy.line_items[idx] = {
                              ...copy.line_items[idx],
                              quantity,
                              order_qty: quantity,
                              line_total: quantity * (unit_price - discount),
                            };
                            setInvoice(copy);
                          }}
                        />
                      </td>
                      <td className="border border-slate-200 px-0 py-0 text-right">
                        <input
                          type="number"
                          step="0.01"
                          className="h-full w-full border-0 px-2 py-1 text-right text-xs"
                          value={item.unit_price}
                          onChange={(e) => {
                            const copy = { ...invoice };
                            copy.line_items = [...copy.line_items];
                            const unit_price = Number(e.target.value);
                            const quantity = copy.line_items[idx].quantity || copy.line_items[idx].order_qty || 0;
                            const discount = copy.line_items[idx].unit_price_discount || 0;
                            copy.line_items[idx] = {
                              ...copy.line_items[idx],
                              unit_price,
                              line_total: quantity * (unit_price - discount),
                            };
                            setInvoice(copy);
                          }}
                        />
                      </td>
                      <td className="border border-slate-200 px-0 py-0 text-right">
                        <input
                          type="number"
                          step="0.01"
                          className="h-full w-full border-0 px-2 py-1 text-right text-xs"
                          value={item.unit_price_discount || 0}
                          onChange={(e) => {
                            const copy = { ...invoice };
                            copy.line_items = [...copy.line_items];
                            const discount = Number(e.target.value);
                            const quantity = copy.line_items[idx].quantity || copy.line_items[idx].order_qty || 0;
                            const unit_price = copy.line_items[idx].unit_price;
                            copy.line_items[idx] = {
                              ...copy.line_items[idx],
                              unit_price_discount: discount,
                              line_total: quantity * (unit_price - discount),
                            };
                            setInvoice(copy);
                          }}
                        />
                      </td>
                      <td className="border border-slate-200 px-2 py-1 text-right">
                        {item.line_total.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

