import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { DollarSign, TrendingDown, Receipt, Wallet } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { RoleGate } from "@/components/app/role-gate";
import { DataTable, type Column } from "@/components/app/data-table";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { NewTransactionDialog } from "@/components/app/create-dialogs";
import { InvoicesPanel } from "@/components/app/invoices-panel";
import {
  CategoriesPanel,
  DeleteTransactionButton,
  EditTransactionDialog,
} from "@/components/app/manage-dialogs";
import { useSession } from "@/lib/session";
import { financeService } from "@/services/api";
import { money, shortDate } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { hasPermissionCode } from "@/lib/navigation";
import type { Transaction } from "@/services/types";

export const Route = createFileRoute("/_app/finance")({
  head: pageHead("Finance", "Revenue, expenses and transactions."),
  component: () => (
    <RoleGate permission="finance">
      <Page />
    </RoleGate>
  ),
});

const columns: Column<Transaction>[] = [
  { key: "date", header: "Date", sort: (t) => t.date, cell: (t) => shortDate(t.date) },
  {
    key: "desc",
    header: "Description",
    cell: (t) => <span className="font-medium">{t.description}</span>,
  },
  { key: "cat", header: "Category", sort: (t) => t.category, cell: (t) => t.category },
  {
    key: "method",
    header: "Method",
    cell: (t) => <span className="text-muted-foreground">{t.method}</span>,
  },
  { key: "type", header: "Type", cell: (t) => <StatusBadge status={t.type} /> },
  {
    key: "manage",
    header: "Manage",
    cell: (t) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <EditTransactionDialog transaction={t} />
        <DeleteTransactionButton transaction={t} />
      </div>
    ),
  },
  {
    key: "amount",
    header: "Amount",
    align: "end",
    sort: (t) => (t.type === "income" ? t.amount : -t.amount),
    cell: (t) => (
      <span className={t.type === "income" ? "font-medium text-success" : "font-medium"}>
        {t.type === "income" ? "+" : "−"}
        {money(t.amount)}
      </span>
    ),
  },
];

function Page() {
  const { user } = useSession();
  const { data, isLoading } = useQuery({
    queryKey: ["transactions", user?.hotelId],
    queryFn: financeService.transactions,
  });
  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ["finance-summary", user?.hotelId],
    queryFn: financeService.summary,
  });
  const income = Number(summary?.total_income ?? 0);
  const expense = Number(summary?.total_expenses ?? 0);
  const byCat = Object.entries(
    (data ?? []).reduce<Record<string, number>>((acc, t) => {
      acc[t.category] = (acc[t.category] ?? 0) + t.amount;
      return acc;
    }, {}),
  ).map(([name, value]) => ({ name, value }));
  return (
    <>
      <PageHeader
        eyebrow="Management"
        title="Finance"
        description="Cash flow, revenue streams and every transaction in one ledger."
        actions={
          user && hasPermissionCode(user, "accounting.manage") ? (
            <NewTransactionDialog />
          ) : undefined
        }
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          accent
          label="Income this month"
          value={money(income)}
          hint="Posted finance transactions"
          icon={DollarSign}
          loading={summaryLoading}
        />
        <StatCard
          label="Expenses this month"
          value={money(expense)}
          hint="Posted finance transactions"
          icon={TrendingDown}
          loading={summaryLoading}
        />
        <StatCard
          label="Net this month"
          value={money(Number(summary?.net_profit ?? income - expense))}
          icon={Wallet}
          loading={summaryLoading}
        />
        <StatCard
          label="Transactions"
          value={String(summary?.transaction_count ?? 0)}
          hint="Current reporting period"
          icon={Receipt}
          loading={summaryLoading}
        />
      </div>
      <div className="my-6">
        <InvoicesPanel />
      </div>
      <div className="my-6">
        <CategoriesPanel scope="finance" />
      </div>
      <Panel title="Recent transactions by category" className="my-6">
        <div className="h-64 p-4">
          <ResponsiveContainer>
            <BarChart data={byCat}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tickLine={false}
                axisLine={false}
                tick={{
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                  fontFamily: "var(--font-numbers)",
                }}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tick={{
                  fill: "var(--muted-foreground)",
                  fontSize: 11,
                  fontFamily: "var(--font-numbers)",
                }}
                tickFormatter={(v: number) => money(v)}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                  fontFamily: "var(--font-numbers)",
                }}
                cursor={{ fill: "var(--muted)" }}
                formatter={(v: number) => money(v)}
              />
              <Bar dataKey="value" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <DataTable
        rows={data}
        loading={isLoading}
        columns={columns}
        rowKey={(t) => t.id}
        searchText={(t) => `${t.description} ${t.category}`}
        searchPlaceholder="Search transactions…"
        filters={[
          {
            key: "type",
            label: "Type",
            options: [
              { value: "income", label: "Income" },
              { value: "expense", label: "Expense" },
            ],
            get: (t) => t.type,
          },
        ]}
        mobileCard={(t) => (
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <div className="min-w-0">
              <p className="truncate font-medium">{t.description}</p>
              <p className="text-xs text-muted-foreground">
                {shortDate(t.date)} · {t.category}
              </p>
            </div>
            <p
              className={
                t.type === "income"
                  ? "font-numbers font-medium text-success"
                  : "font-numbers font-medium"
              }
            >
              {t.type === "income" ? "+" : "−"}
              {money(t.amount)}
            </p>
          </div>
        )}
      />
    </>
  );
}
