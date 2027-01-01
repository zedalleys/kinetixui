"use client";

import { DataGrid } from "@kinetixui/ui";

const rows = Array.from({ length: 200 }, (_, i) => ({ id: i, name: `Row ${i}`, amount: i * 3 }));
const columns = [
  { id: "name", header: "Name", cell: (r) => r.name, value: (r) => r.name, sortable: true },
  { id: "amount", header: "Amount", cell: (r) => r.amount, value: (r) => r.amount, sortable: true },
];

export default function Page() {
  return <DataGrid columns={columns} data={rows} height={320} getRowId={(r) => r.id} />;
}
