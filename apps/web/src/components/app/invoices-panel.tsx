import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/page-header";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { financeService, guestService } from "@/services/api";
import { useSession } from "@/lib/session";
import { money, shortDate } from "@/lib/format";
import type { Guest, Invoice, InvoiceLine } from "@/services/types";

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};
const settleable = (invoice: Invoice) =>
  invoice.balance > 0 && !["paid", "cancelled", "voided"].includes(invoice.status.toLowerCase());

function RecordPaymentDialog({ invoice }: { invoice: Invoice }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(invoice.balance));
  const [method, setMethod] = useState("Cash");
  const [reference, setReference] = useState("");
  const query = useQueryClient();
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      await financeService.recordPayment(invoice.id, {
        amount: Number(amount),
        payment_method: method,
        transaction_reference: reference.trim() || undefined,
      });
      await Promise.all([
        query.invalidateQueries({ queryKey: ["invoices"] }),
        query.invalidateQueries({ queryKey: ["transactions"] }),
        query.invalidateQueries({ queryKey: ["finance-summary"] }),
      ]);
      toast.success("Payment recorded");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not record the payment");
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Record payment
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Payment for <span className="font-numbers">{invoice.number}</span>
          </DialogTitle>
          <DialogDescription>
            Balance due {money(invoice.balance, invoice.currency)}. Payments are mirrored into the
            finance ledger.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`amount-${invoice.id}`}>Amount</Label>
              <Input
                id={`amount-${invoice.id}`}
                type="number"
                min="0.01"
                step="0.01"
                max={invoice.balance}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`method-${invoice.id}`}>Payment method</Label>
              <select
                id={`method-${invoice.id}`}
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {[
                  "Cash",
                  "Bank_Transfer",
                  "Credit_Card",
                  "Debit_Card",
                  "Digital_Wallet",
                  "Payment_Gateway",
                  "Other",
                ].map((value) => (
                  <option key={value} value={value}>
                    {value.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`ref-${invoice.id}`}>Transaction reference</Label>
            <Input
              id={`ref-${invoice.id}`}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Optional bank or gateway reference"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Record payment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const emptyLine = (): InvoiceLine => ({ description: "", quantity: 1, unit_price: 0, tax_rate: 0 });

function NewInvoiceDialog() {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(today());
  const [dueDate, setDueDate] = useState(today());
  const [currency, setCurrency] = useState("EGP");
  const [lines, setLines] = useState<InvoiceLine[]>([emptyLine()]);
  const query = useQueryClient();
  const guests = useQuery({ queryKey: ["guests"], queryFn: guestService.list, enabled: open });
  const total = lines.reduce(
    (sum, line) => sum + line.quantity * line.unit_price * (1 + (line.tax_rate ?? 0) / 100),
    0,
  );
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!customerId) {
      toast.error("Select the guest this invoice belongs to");
      return;
    }
    if (
      lines.some((line) => !line.description.trim() || line.quantity <= 0 || line.unit_price < 0)
    ) {
      toast.error("Every invoice line needs a description, a quantity above zero and a unit price");
      return;
    }
    setSaving(true);
    try {
      await financeService.createInvoice({
        customer_id: customerId,
        invoice_date: invoiceDate,
        due_date: dueDate,
        currency: currency.toUpperCase(),
        items: lines,
        issue_immediately: true,
      });
      await query.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Invoice created");
      setLines([emptyLine()]);
      setCustomerId("");
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the invoice");
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" />
          New invoice
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">New invoice</DialogTitle>
          <DialogDescription>
            Issue an invoice to a guest. Totals are calculated and stored by the backend.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="invoice-customer">Guest</Label>
            <select
              id="invoice-customer"
              required
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
            >
              <option value="">Select guest</option>
              {(guests.data ?? []).map((guest: Guest) => (
                <option key={guest.id} value={guest.id}>
                  {guest.name}
                  {guest.phone ? ` · ${guest.phone}` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="invoice-date">Invoice date</Label>
              <Input
                id="invoice-date"
                type="date"
                required
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invoice-due">Due date</Label>
              <Input
                id="invoice-due"
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="invoice-currency">Currency</Label>
              <Input
                id="invoice-currency"
                maxLength={3}
                required
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Invoice lines</Label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setLines([...lines, emptyLine()])}
              >
                <Plus className="h-3.5 w-3.5" />
                Add line
              </Button>
            </div>
            {lines.map((line, index) => (
              <div
                key={index}
                className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]"
              >
                <Input
                  aria-label="Description"
                  placeholder="Description"
                  value={line.description}
                  onChange={(e) =>
                    setLines(
                      lines.map((item, i) =>
                        i === index ? { ...item, description: e.target.value } : item,
                      ),
                    )
                  }
                />
                <Input
                  aria-label="Quantity"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Qty"
                  value={line.quantity}
                  onChange={(e) =>
                    setLines(
                      lines.map((item, i) =>
                        i === index ? { ...item, quantity: Number(e.target.value) } : item,
                      ),
                    )
                  }
                />
                <Input
                  aria-label="Unit price"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Unit price"
                  value={line.unit_price}
                  onChange={(e) =>
                    setLines(
                      lines.map((item, i) =>
                        i === index ? { ...item, unit_price: Number(e.target.value) } : item,
                      ),
                    )
                  }
                />
                <Input
                  aria-label="Tax rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  placeholder="Tax %"
                  value={line.tax_rate ?? 0}
                  onChange={(e) =>
                    setLines(
                      lines.map((item, i) =>
                        i === index ? { ...item, tax_rate: Number(e.target.value) } : item,
                      ),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove line"
                  disabled={lines.length === 1}
                  onClick={() => setLines(lines.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Estimated total{" "}
            <span className="font-numbers font-semibold text-foreground">
              {money(total, currency.toUpperCase())}
            </span>
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}Create invoice
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function InvoicesPanel() {
  const { user } = useSession();
  const { data = [], isLoading } = useQuery({
    queryKey: ["invoices", user?.hotelId],
    queryFn: financeService.invoices,
  });
  const canManage = Boolean(
    user?.permissionCodes.some((code) => ["accounting.manage", "invoices.manage"].includes(code)),
  );
  const canRecordPayment = Boolean(
    user?.permissionCodes.some((code) => ["accounting.manage", "payments.record"].includes(code)),
  );
  const outstanding = data.reduce((sum, invoice) => sum + invoice.balance, 0);
  const columns: Column<Invoice>[] = [
    {
      key: "number",
      header: "Invoice",
      sort: (i) => i.number,
      cell: (i) => (
        <div>
          <p className="font-medium">{i.number || "—"}</p>
          <p className="text-xs text-muted-foreground">{i.customerName}</p>
        </div>
      ),
    },
    { key: "date", header: "Date", sort: (i) => i.date, cell: (i) => shortDate(i.date) },
    {
      key: "due",
      header: "Due",
      sort: (i) => i.dueDate,
      cell: (i) => <span className="text-muted-foreground">{shortDate(i.dueDate)}</span>,
    },
    {
      key: "total",
      header: "Total",
      align: "end",
      sort: (i) => i.total,
      cell: (i) => money(i.total, i.currency),
    },
    {
      key: "paid",
      header: "Paid",
      align: "end",
      sort: (i) => i.paid,
      cell: (i) => <span className="text-muted-foreground">{money(i.paid, i.currency)}</span>,
    },
    {
      key: "balance",
      header: "Balance",
      align: "end",
      sort: (i) => i.balance,
      cell: (i) => (
        <span className={i.balance > 0 ? "font-medium" : "text-muted-foreground"}>
          {money(i.balance, i.currency)}
        </span>
      ),
    },
    { key: "status", header: "Status", cell: (i) => <StatusBadge status={i.status} /> },
    {
      key: "action",
      header: "Manage",
      cell: (i) =>
        canRecordPayment && settleable(i) ? (
          <RecordPaymentDialog invoice={i} />
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
  ];
  return (
    <Panel title="Invoices" action={canManage ? <NewInvoiceDialog /> : undefined} className="mb-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />
          Outstanding balance
          <span className="font-numbers font-semibold text-foreground">{money(outstanding)}</span>
        </span>
        <span className="text-xs text-muted-foreground">Invoices issued from this property</span>
      </div>
      <DataTable
        rows={data}
        loading={isLoading}
        columns={columns}
        rowKey={(i) => i.id}
        searchText={(i) => `${i.number} ${i.customerName} ${i.status}`}
        searchPlaceholder="Search invoices…"
        pageSize={5}
        filters={[
          {
            key: "status",
            label: "Status",
            options: ["Draft", "Issued", "Partially_Paid", "Paid", "Cancelled", "Voided"].map(
              (value) => ({ value, label: value.replaceAll("_", " ") }),
            ),
            get: (i) => i.status,
          },
        ]}
        emptyTitle="No invoices yet"
        mobileCard={(i) => (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{i.number || "Invoice"}</p>
              <p className="truncate text-xs text-muted-foreground">
                {i.customerName} · {shortDate(i.date)}
              </p>
            </div>
            <div className="text-end">
              <p className="font-numbers font-medium">{money(i.total, i.currency)}</p>
              <p className="text-xs text-muted-foreground">
                Due <span className="font-numbers">{money(i.balance, i.currency)}</span>
              </p>
            </div>
          </div>
        )}
      />
    </Panel>
  );
}
