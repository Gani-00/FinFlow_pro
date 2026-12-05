import { useState, useEffect } from "react";
import { auth, db, handleFirestoreError, OperationType, getReadableFirestoreErrorMessage } from "../lib/firebase";
import { signOut, updateProfile, onAuthStateChanged, User as FirebaseUser } from "firebase/auth";
import { collection, query, where, getDocs, writeBatch, doc, serverTimestamp } from "firebase/firestore";
import { motion, AnimatePresence } from "motion/react";
import { User, RefreshCw, Download, Plus, Bell, ChevronRight, Edit2, Check, X, Info, Sun, Moon, Laptop } from "lucide-react";
import { useNavigate } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useCurrency, currencies, formatCurrency } from "../services/currencyService";
import { useToast } from "../context/ToastContext";
import { useTheme } from "../context/ThemeContext";
import { parseFirestoreDate } from "../utils/dateUtils";

export default function Settings() {
  const navigate = useNavigate();
  const { success: toastSuccess, error: toastError } = useToast();
  const { theme, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);
  const { currency, updateCurrency } = useCurrency();
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(auth.currentUser);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState(auth.currentUser?.displayName || "");

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user?.displayName) {
        setNewName(user.displayName);
      }
    });
    return () => unsub();
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      toastError("Failed to sign out. Please try again.");
    }
  };

  const handleUpdateName = async () => {
    if (!auth.currentUser) return;
    if (!newName.trim()) {
      toastError("Please enter a valid display name.");
      return;
    }
    setLoading(true);
    try {
      await updateProfile(auth.currentUser, { displayName: newName.trim() });
      setIsEditingName(false);
      toastSuccess("Profile name updated successfully!");
    } catch (err: any) {
      console.error(err);
      toastError(err?.message || "Failed to update profile name.");
    } finally {
      setLoading(false);
    }
  };

  const [isResetting, setIsResetting] = useState(false);
  const [showDemoSuccess, setShowDemoSuccess] = useState(false);
  const [showResetSuccess, setShowResetSuccess] = useState(false);

  const handleDemoData = async () => {
    if (!auth.currentUser) return;
    setLoading(true);
    try {
      const txs = [
          { name: "Starbucks Coffee", amount: 450, type: "expense", category: "Food" },
          { name: "Salary Credit", amount: 85000, type: "income", category: "Salary" },
          { name: "Amazon Shopping", amount: 2400, type: "expense", category: "Shopping" },
          { name: "Uber Ride", amount: 320, type: "expense", category: "Travel" },
          { name: "Netflix Sub", amount: 649, type: "expense", category: "Entertainment" },
      ];
      
      const batch = writeBatch(db);
      txs.forEach(t => {
          const docRef = doc(collection(db, "transactions"));
          batch.set(docRef, {
              ...t,
              userId: auth.currentUser!.uid,
              date: serverTimestamp()
          });
      });
      await batch.commit();
      setShowDemoSuccess(true);
      toastSuccess("Demo financial transactions seeded successfully!");
      setTimeout(() => setShowDemoSuccess(false), 3000);
    } catch (err) {
      toastError(getReadableFirestoreErrorMessage(err));
      handleFirestoreError(err, OperationType.CREATE, "transactions");
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async () => {
    setLoading(true);
    try {
      if (!auth.currentUser) return;
      const uid = auth.currentUser.uid;
      const collections = ["transactions", "budgets", "recurring", "goals"];
      
      for (const coll of collections) {
        const q = query(collection(db, coll), where("userId", "==", uid));
        const snapshot = await getDocs(q);
        if (snapshot.empty) continue;

        const CHUNK_SIZE = 450;
        for (let i = 0; i < snapshot.docs.length; i += CHUNK_SIZE) {
          const batch = writeBatch(db);
          snapshot.docs.slice(i, i + CHUNK_SIZE).forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }

      setIsResetting(false);
      setShowResetSuccess(true);
      toastSuccess("All personal data reset successfully.");
      setTimeout(() => setShowResetSuccess(false), 3000);
    } catch (err) {
      toastError(getReadableFirestoreErrorMessage(err));
      handleFirestoreError(err, OperationType.DELETE, "all");
    } finally {
      setLoading(false);
    }
  };

  const getTransactions = async () => {
    if (!auth.currentUser) return [];
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    const q = query(
      collection(db, "transactions"),
      where("userId", "==", auth.currentUser.uid)
    );
    const snapshot = await getDocs(q);

    return snapshot.docs
      .map((docSnap) => {
        const raw = docSnap.data();
        return {
          ...raw,
          id: docSnap.id,
          name: String(raw.name || raw.description || "Untitled"),
          category: String(raw.category || "Others"),
          type: String(raw.type || "expense").toLowerCase() === "income" ? "income" : "expense",
          amount: Math.abs(Number(raw.amount) || 0),
          date: parseFirestoreDate(raw.date),
        };
      })
      .filter((t) => t.date >= startOfMonth)
      .sort((a, b) => b.date.getTime() - a.date.getTime());
  };

  const escapeCsvCell = (val: unknown): string => {
    const str = String(val ?? "");
    return `"${str.replace(/"/g, '""')}"`;
  };

  const formatPdfAmount = (amount: number): string => {
    const formatted = formatCurrency(amount, currency);
    return currency.symbol === "₹" ? formatted.replace("₹", "INR ") : formatted;
  };

  const downloadCSV = async () => {
    setLoading(true);
    try {
      const txs = await getTransactions();
      if (txs.length === 0) {
        toastError("No transactions found for this month to export.");
        return;
      }

      const headers = ["Date", "Name", "Category", "Type", "Amount"];
      const rows = txs.map((t) => [
        escapeCsvCell(t.date.toLocaleDateString("en-IN")),
        escapeCsvCell(t.name),
        escapeCsvCell(t.category),
        escapeCsvCell(t.type),
        t.amount.toFixed(2),
      ]);

      const csvContent =
        "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `FinFlow_Export_${new Date().toISOString().split("T")[0]}.csv`);
      link.style.visibility = "hidden";
      document.body.appendChild(link);
      link.click();
      setTimeout(() => {
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }, 1000);
      toastSuccess("CSV exported successfully!");
    } catch (err) {
      console.error(err);
      toastError(getReadableFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const downloadPDF = async () => {
    setLoading(true);
    try {
      const txs = await getTransactions();
      if (txs.length === 0) {
        toastError("No transactions found for this month to export.");
        return;
      }

      const pdfDoc = new jsPDF();

      // Header
      pdfDoc.setFontSize(22);
      pdfDoc.setTextColor(124, 58, 237); // #7c3aed
      pdfDoc.text("FinFlow Pro", 14, 22);

      pdfDoc.setFontSize(10);
      pdfDoc.setTextColor(100);
      pdfDoc.text("Monthly Spending Statement", 14, 30);
      pdfDoc.text(`Generated on: ${new Date().toLocaleDateString("en-IN")}`, 14, 35);

      const tableData = txs.map((t) => [
        t.date.toLocaleDateString("en-IN"),
        t.name,
        t.category,
        t.type.toUpperCase(),
        formatPdfAmount(t.amount),
      ]);

      autoTable(pdfDoc, {
        startY: 45,
        head: [["Date", "Description", "Category", "Type", "Amount"]],
        body: tableData,
        theme: "striped",
        headStyles: { fillColor: [124, 58, 237] },
        styles: { fontSize: 9, cellPadding: 4 },
      });

      const totalExpense = txs
        .filter((t) => t.type === "expense")
        .reduce((sum, t) => sum + t.amount, 0);

      const totalIncome = txs
        .filter((t) => t.type === "income")
        .reduce((sum, t) => sum + t.amount, 0);

      const finalY = ((pdfDoc as any).lastAutoTable?.finalY ?? 60) + 10;
      pdfDoc.setFontSize(12);
      pdfDoc.setTextColor(0);
      pdfDoc.text(`Total Income: ${formatPdfAmount(totalIncome)}`, 14, finalY);
      pdfDoc.text(`Total Expenses: ${formatPdfAmount(totalExpense)}`, 14, finalY + 7);
      pdfDoc.text(`Net Balance: ${formatPdfAmount(totalIncome - totalExpense)}`, 14, finalY + 14);

      pdfDoc.save(`FinFlow_Statement_${new Date().toISOString().split("T")[0]}.pdf`);
      toastSuccess("PDF statement downloaded!");
    } catch (err) {
      console.error(err);
      toastError(getReadableFirestoreErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 pb-32">
       <div className="flex flex-col gap-1">
        <h2 className="text-xs font-bold uppercase tracking-widest text-[#94a3b8] dark:text-slate-400">Personalise Your Finances</h2>
        <h1 className="text-3xl font-bold tracking-tight text-gray-900 dark:text-white">Settings</h1>
      </div>

      {/* User Card - Page 13 */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#a78bfa] to-[#f472b6] rounded-[40px] p-8 text-white shadow-xl">
          <div className="flex flex-col items-center text-center space-y-4">
             <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center text-3xl font-bold border-2 border-white/30">
                {(currentUser?.displayName?.[0] || currentUser?.email?.[0] || "Y").toUpperCase()}
             </div>
             
             <div className="w-full flex flex-col items-center">
               {isEditingName ? (
                 <div className="flex items-center gap-2 bg-white/20 p-2 rounded-2xl w-full max-w-xs">
                   <input 
                     type="text" 
                     className="bg-transparent border-none text-white placeholder-white/60 font-bold text-center w-full focus:ring-0 outline-none"
                     value={newName}
                     onChange={(e) => setNewName(e.target.value)}
                     autoFocus
                   />
                   <button onClick={handleUpdateName} className="p-2 hover:bg-white/20 rounded-xl transition-colors">
                     <Check size={18} />
                   </button>
                   <button onClick={() => setIsEditingName(false)} className="p-2 hover:bg-white/20 rounded-xl transition-colors">
                     <X size={18} />
                   </button>
                 </div>
               ) : (
                 <div className="group flex items-center gap-2 cursor-pointer" onClick={() => setIsEditingName(true)}>
                   <h2 className="text-2xl font-black">{currentUser?.displayName || "You"}</h2>
                   <Edit2 size={16} className="opacity-0 group-hover:opacity-60 transition-opacity" />
                 </div>
               )}
               <p className="text-sm opacity-80 mt-1">{currentUser?.email}</p>
             </div>
          </div>
      </div>

      {/* Appearance Section */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white border-l-4 border-violet-600 pl-4">Appearance</h3>
        <p className="text-xs text-gray-500 dark:text-slate-400">
          Choose whether FinFlow Pro uses a light, dark, or system-synchronized theme.
        </p>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          {[
            { id: "light", label: "Light", icon: Sun, desc: "Classic white" },
            { id: "dark", label: "Dark", icon: Moon, desc: "Deep slate" },
            { id: "system", label: "System", icon: Laptop, desc: "Auto sync" },
          ].map((item) => {
            const isSelected = theme === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id as any)}
                aria-pressed={isSelected}
                className={`min-h-[56px] py-3.5 px-3 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                  isSelected
                    ? "bg-violet-600 text-white border-violet-600 shadow-lg shadow-violet-200 dark:shadow-none"
                    : "bg-white dark:bg-[#1E293B] text-gray-700 dark:text-slate-300 border-gray-100 dark:border-slate-700 hover:border-violet-200 dark:hover:border-slate-600"
                }`}
              >
                <Icon size={20} className={isSelected ? "text-white" : "text-violet-600 dark:text-violet-400"} />
                <span className="text-xs font-bold">{item.label}</span>
                <span className={`text-[9px] font-medium tracking-tight ${isSelected ? "text-white/80" : "text-gray-400 dark:text-slate-500"}`}>
                  {item.desc}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Currency - Page 13 */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white border-l-4 border-violet-600 pl-4">Base Currency</h3>
        <div className="flex flex-wrap gap-2">
           {currencies.map((c) => (
             <button 
               key={c.code} 
               onClick={() => updateCurrency(c.code)}
               className={`px-5 py-4 rounded-2xl border transition-all flex items-center gap-3 ${currency.code === c.code ? 'bg-[#7c3aed] text-white border-[#7c3aed] shadow-lg shadow-violet-100 dark:shadow-none scale-105' : 'bg-white dark:bg-[#1E293B] text-gray-600 dark:text-slate-300 border-gray-100 dark:border-slate-700 hover:border-gray-200 dark:hover:border-slate-600'}`}
             >
                <span className="text-sm font-black">{c.symbol} {c.code}</span>
             </button>
           ))}
        </div>
      </section>

      {/* About - NEW */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">About</h3>
        <button 
           onClick={() => navigate('/about')}
           className="w-full bg-white dark:bg-[#1E293B] rounded-3xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center justify-between hover:border-violet-200 dark:hover:border-slate-700 transition-all group"
        >
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-violet-50 dark:bg-violet-950/50 rounded-2xl flex items-center justify-center text-violet-600 dark:text-violet-400">
                    <Info size={24} />
                </div>
                <div className="text-left">
                   <h4 className="font-bold text-gray-900 dark:text-white">How to use FinFlow</h4>
                   <p className="text-xs text-gray-500 dark:text-slate-400">Learn about our smart features and security.</p>
                </div>
            </div>
            <ChevronRight size={20} className="text-gray-400 dark:text-slate-500 group-hover:translate-x-1 transition-transform" />
        </button>
      </section>

      {/* Recurring - Page 13 */}
      <section className="space-y-4 text-gray-900 dark:text-white">
        <div className="flex justify-between items-center">
            <h3 className="text-lg font-bold">Recurring bills</h3>
            <button 
              onClick={() => navigate('/recurring')}
              className="text-[#7c3aed] dark:text-violet-400 text-sm font-bold flex items-center gap-1"
            >
                <Plus size={16} /> Add
            </button>
        </div>
        <div className="bg-[#f5f3ff] dark:bg-violet-950/25 border border-violet-100/50 dark:border-violet-900/30 rounded-3xl p-6 flex items-center justify-between cursor-pointer group" onClick={() => navigate('/recurring')}>
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center text-[#7c3aed] dark:text-violet-400">
                    <Bell size={24} />
                </div>
                <div>
                   <h4 className="font-bold text-gray-900 dark:text-white">Run subscriptions audit</h4>
                   <p className="text-xs text-gray-500 dark:text-slate-400">See your monthly total and spot bills you might not be using.</p>
                </div>
            </div>
            <ChevronRight size={20} className="text-[#7c3aed] dark:text-violet-400 group-hover:translate-x-1 transition-transform" />
        </div>
      </section>

      {/* Shared Dashboard - Page 14 */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Shared dashboard</h3>
        <div className="bg-white dark:bg-[#1E293B] rounded-3xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-[#f5f3ff] dark:bg-violet-950/40 rounded-full flex items-center justify-center text-[#7c3aed] dark:text-violet-400 border-2 border-white dark:border-slate-700 font-bold">
                    Y
                </div>
                <div>
                   <h4 className="font-bold text-gray-900 dark:text-white">Share with a partner</h4>
                   <p className="text-xs text-gray-500 dark:text-slate-400">Add a partner to view two budgets at once.</p>
                </div>
            </div>
            <button 
              onClick={() => navigate('/shared')}
              className="px-4 py-2 bg-[#f5f3ff] dark:bg-violet-950/50 text-[#7c3aed] dark:text-violet-400 rounded-xl text-sm font-bold hover:bg-violet-100 dark:hover:bg-violet-900/50 transition-colors"
            >
              Add
            </button>
        </div>
      </section>

      {/* Export - Page 14 */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Export this month</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button 
              onClick={downloadCSV}
              disabled={loading}
              className="bg-white dark:bg-[#1E293B] rounded-3xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center gap-4 hover:border-gray-200 dark:hover:border-slate-700 transition-all disabled:opacity-50"
            >
                <div className="w-12 h-12 bg-cyan-50 dark:bg-cyan-950/40 rounded-2xl flex items-center justify-center text-cyan-500 dark:text-cyan-400">
                    <Download size={24} />
                </div>
                <div className="text-left">
                   <h4 className="font-bold text-gray-900 dark:text-white text-sm">Download CSV</h4>
                   <p className="text-[10px] text-gray-500 dark:text-slate-400">Spreadsheet of this month's transactions.</p>
                </div>
            </button>
            <button 
              onClick={downloadPDF}
              disabled={loading}
              className="bg-white dark:bg-[#1E293B] rounded-3xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center gap-4 hover:border-gray-200 dark:hover:border-slate-700 transition-all disabled:opacity-50"
            >
                <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/40 rounded-2xl flex items-center justify-center text-rose-500 dark:text-rose-400">
                    <Download size={24} />
                </div>
                <div className="text-left">
                   <h4 className="font-bold text-gray-900 dark:text-white text-sm">Download PDF statement</h4>
                   <p className="text-[10px] text-gray-500 dark:text-slate-400">Branded monthly summary with totals.</p>
                </div>
            </button>
        </div>
      </section>

      {/* Data - Page 14 */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white">Data</h3>
        <div className="space-y-4">
            <button 
               disabled={loading}
               onClick={handleDemoData}
               className="w-full bg-white dark:bg-[#1E293B] rounded-3xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center justify-between hover:border-gray-200 dark:hover:border-slate-700 transition-all disabled:opacity-50"
            >
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-violet-50 dark:bg-violet-950/40 rounded-2xl flex items-center justify-center text-violet-500 dark:text-violet-400">
                        <Plus size={24} />
                    </div>
                    <div className="text-left">
                       <h4 className="font-bold text-gray-900 dark:text-white">Add demo transactions</h4>
                       <p className="text-xs text-gray-500 dark:text-slate-400">Inject a fresh batch of sample data to explore.</p>
                    </div>
                </div>
                <ChevronRight size={20} className="text-gray-400 dark:text-slate-500" />
            </button>
            <button 
                onClick={() => setIsResetting(true)}
                className="w-full bg-white dark:bg-[#1E293B] rounded-3xl p-6 shadow-sm border border-gray-100 dark:border-slate-800 flex items-center justify-between hover:border-rose-100 dark:hover:border-rose-900/40 transition-all group"
            >
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/40 rounded-2xl flex items-center justify-center text-rose-500 dark:text-rose-400 group-hover:bg-rose-100 dark:group-hover:bg-rose-900/50 transition-colors">
                        <RefreshCw size={24} />
                    </div>
                    <div className="text-left">
                       <h4 className="font-bold text-gray-900 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400">Reset everything</h4>
                       <p className="text-xs text-gray-500 dark:text-slate-400 uppercase font-medium">Wipe data and start over with demo content.</p>
                    </div>
                </div>
                <ChevronRight size={20} className="text-gray-300 dark:text-slate-600" />
            </button>
        </div>
      </section>

      <div className="text-center pt-10">
         <p className="text-[10px] uppercase font-bold tracking-widest text-gray-400 dark:text-slate-500 mb-6">FinFlow Pro • v1.0 • made with care</p>
         <button 
            onClick={handleLogout}
            className="px-8 py-3 bg-gray-900 dark:bg-slate-800 text-white dark:text-slate-100 rounded-2xl font-bold shadow-lg hover:bg-black dark:hover:bg-slate-700 transition-all"
         >
            Logout
         </button>
      </div>
      <AnimatePresence>
         {(showDemoSuccess || showResetSuccess) && (
            <motion.div 
               initial={{ y: 100, opacity: 0 }}
               animate={{ y: 0, opacity: 1 }}
               exit={{ y: 100, opacity: 0 }}
               className="fixed bottom-32 left-1/2 -translate-x-1/2 z-[60] bg-gray-900 text-white px-8 py-4 rounded-2xl shadow-2xl font-bold flex items-center gap-3"
            >
               <Bell size={20} className="text-violet-400" />
               {showDemoSuccess ? "Sample data injected!" : "All data wiped clean."}
            </motion.div>
         )}
      </AnimatePresence>

      <AnimatePresence>
        {isResetting && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 text-gray-900 dark:text-white">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsResetting(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
             <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 w-full max-w-sm rounded-[44px] shadow-2xl p-10 text-center space-y-6">
                <div className="w-20 h-20 bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 rounded-full flex items-center justify-center mx-auto">
                   <RefreshCw size={40} className="animate-spin-slow" />
                </div>
                <div className="space-y-2">
                   <h3 className="text-2xl font-black tracking-tight text-rose-600 dark:text-rose-400">Nuclear Option?</h3>
                   <p className="text-sm font-bold text-gray-400 dark:text-slate-400">This will wipe all transactions, budgets, goals, and recurring bills. This cannot be undone.</p>
                </div>
                <div className="grid grid-cols-1 gap-3">
                   <button onClick={handleReset} disabled={loading} className="bg-rose-500 text-white py-4 rounded-2xl font-bold shadow-xl shadow-rose-100 dark:shadow-none hover:bg-rose-600 transition-all cursor-pointer disabled:opacity-50">Confirm Wipeout</button>
                   <button onClick={() => setIsResetting(false)} className="bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 py-4 rounded-2xl font-bold hover:bg-gray-100 dark:hover:bg-slate-700 transition-all cursor-pointer">Cancel</button>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
