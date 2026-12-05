import ExcelJS from "exceljs";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export async function exportToExcel(transactions: any[]) {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Transactions");

  worksheet.columns = [
    { header: "Date", key: "date", width: 15 },
    { header: "Description", key: "name", width: 30 },
    { header: "Category", key: "category", width: 15 },
    { header: "Type", key: "type", width: 10 },
    { header: "Amount", key: "amount", width: 15 },
  ];

  transactions.forEach((tx) => {
    worksheet.addRow({
      date: new Date(tx.date).toLocaleDateString("en-IN"),
      name: tx.name,
      category: tx.category,
      type: tx.type,
      amount: Number(tx.amount) || 0,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `FinFlow_Transactions_${new Date().toISOString().split("T")[0]}.xlsx`;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 1000);
}

export function exportToPDF(transactions: any[]) {
  const doc = new jsPDF();
  doc.text("FinFlow Pro - Transaction Report", 14, 15);

  const tableColumn = ["Date", "Description", "Category", "Type", "Amount"];
  const tableRows: any[] = transactions.map((tx) => [
    new Date(tx.date).toLocaleDateString("en-IN"),
    tx.name || "Untitled",
    tx.category || "Others",
    tx.type || "expense",
    (Number(tx.amount) || 0).toLocaleString("en-IN"),
  ]);

  autoTable(doc, {
    head: [tableColumn],
    body: tableRows,
    startY: 22,
  });
  doc.save(`FinFlow_Report_${new Date().toISOString().split("T")[0]}.pdf`);
}
