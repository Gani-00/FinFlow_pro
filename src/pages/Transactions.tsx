import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Plus, Search, Trash2, X, AlertTriangle, Calendar, Clock, Target } from "lucide-react";
import { format } from "date-fns";
import { db, auth, handleFirestoreError, OperationType, getReadableFirestoreErrorMessage } from "../lib/firebase";
import { useCurrency, formatCurrency } from "../services/currencyService";
import { useToast } from "../context/ToastContext";
import { parseFirestoreDate } from "../utils/dateUtils";
import { onAuthStateChanged, User } from "firebase/auth";
import { 
  collection, 
  addDoc, 
  query, 
  where, 
  onSnapshot, 
  deleteDoc, 
  doc, 
  serverTimestamp, 
  updateDoc
} from "firebase/firestore";

import { 
  normalizeTransactionDoc, 
  calculateChronologicalBalances, 
  TransactionRecord 
} from "../services/financialCalculations";

import {
  CategoryIcon,
  getCategoryMeta,
  getDisplayCategoryLabel,
  CATEGORY_LIST,
} from "../components/transactions/categoryMeta";
import { CategoryGridPicker } from "../components/transactions/CategoryGridPicker";

export const TRANSACTION_CATEGORIES = CATEGORY_LIST.map((c) => c.label);

type Transaction = TransactionRecord;

export default function Transactions() {
  const { currency } = useCurrency();
  const { success: toastSuccess, error: toastError } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "income" | "expense">("all");
  const [newTx, setNewTx] = useState<{ name: string; amount: string; type: "expense" | "income"; category: string }>({ 
    name: "", 
    amount: "", 
    type: "expense", 
    category: "Food" 
  });

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!currentUser) {
      setTransactions([]);
      setLoading(false);
      return;
    }
    setLoading(true);

    const q = query(
      collection(db, "transactions"),
      where("userId", "==", currentUser.uid)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const txs = snapshot.docs.map(docSnap => 
          normalizeTransactionDoc(docSnap.id, docSnap.data())
        );

        // Sort descending by date
        txs.sort((a, b) => b.date.getTime() - a.date.getTime());
        setTransactions(txs);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        toastError(getReadableFirestoreErrorMessage(error));
        handleFirestoreError(error, OperationType.LIST, "transactions");
      }
    );

    return () => unsubscribe();
  }, [currentUser, toastError]);

  const totalIncome = transactions.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
  const totalExpense = transactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);

  // Calculate chronological running balance after each transaction using unified helper
  const balanceMap = useMemo(() => calculateChronologicalBalances(transactions), [transactions]);

  // Detect transactions that were erroneously marked as Income for goals or savings
  const misclassifiedGoalTxs = transactions.filter(t => 
    t.type === "income" && (
      t.name.toLowerCase().includes("goal") || 
      t.category.toLowerCase().includes("goal") ||
      t.category.toLowerCase().includes("saving")
    )
  );

  const [isFixingGoals, setIsFixingGoals] = useState(false);

  const handleFixMisclassifiedGoals = async () => {
    setIsFixingGoals(true);
    try {
      for (const t of misclassifiedGoalTxs) {
        await updateDoc(doc(db, "transactions", t.id), {
          type: "expense",
          category: "Savings & Goals"
        });
      }
      toastSuccess(`Updated ${misclassifiedGoalTxs.length} goal transaction(s) to Savings Outflow! Your Total Income is now accurate.`);
    } catch (err) {
      toastError(getReadableFirestoreErrorMessage(err));
      handleFirestoreError(err, OperationType.UPDATE, "transactions");
    } finally {
      setIsFixingGoals(false);
    }
  };

  const filtered = transactions.filter(t => {
    const q = searchTerm.toLowerCase();
    const matchesSearch = 
      t.name.toLowerCase().includes(q) || 
      t.category.toLowerCase().includes(q) ||
      getDisplayCategoryLabel(t.category).toLowerCase().includes(q);
    const matchesFilter = filter === "all" || t.type === filter;
    return matchesSearch && matchesFilter;
  });

  const grouped = filtered.reduce((acc: { [key: string]: Transaction[] }, t) => {
    const dateStr = format(t.date, "MMM dd, yyyy");
    if (!acc[dateStr]) acc[dateStr] = [];
    acc[dateStr].push(t);
    return acc;
  }, {});

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    const amount = Number(newTx.amount);
    if (!newTx.name.trim()) {
      setFormError("Please enter a transaction title");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setFormError("Please enter a valid amount greater than 0");
      return;
    }
    setFormError(null);
    try {
      await addDoc(collection(db, "transactions"), {
        userId: auth.currentUser.uid,
        name: newTx.name.trim().slice(0, 200),
        amount: amount,
        type: newTx.type,
        category: newTx.category.slice(0, 50),
        date: serverTimestamp()
      });
      setIsModalOpen(false);
      setNewTx({ name: "", amount: "", type: "expense", category: "Food" });
      toastSuccess("Transaction added successfully!");
    } catch (error) {
      toastError(getReadableFirestoreErrorMessage(error));
      handleFirestoreError(error, OperationType.CREATE, "transactions");
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const amount = Number(editingTx.amount);
    if (!editingTx.name.trim()) {
      setFormError("Please enter a transaction title");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setFormError("Please enter a valid amount greater than 0");
      return;
    }
    setFormError(null);
    try {
      await updateDoc(doc(db, "transactions", editingTx.id), {
        name: editingTx.name.trim().slice(0, 200),
        amount: amount,
        category: (editingTx.category || "Others").slice(0, 50),
        type: editingTx.type,
      });
      setEditingTx(null);
      toastSuccess("Transaction updated successfully!");
    } catch (error) {
      toastError(getReadableFirestoreErrorMessage(error));
      handleFirestoreError(error, OperationType.UPDATE, `transactions/${editingTx.id}`);
    }
  };

  const [isDeleting, setIsDeleting] = useState<string | null>(null);

  const removeTx = async (id: string) => {
    try {
      await deleteDoc(doc(db, "transactions", id));
      if (editingTx?.id === id) setEditingTx(null);
      setIsDeleting(null);
      toastSuccess("Transaction deleted.");
    } catch (error) {
      toastError(getReadableFirestoreErrorMessage(error));
      handleFirestoreError(error, OperationType.DELETE, `transactions/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-[10px] font-bold uppercase tracking-widest text-[#94a3b8] dark:text-slate-400">All Transactions</h2>
        <h1 className="text-3xl font-extrabold tracking-tighter text-gray-900 dark:text-white leading-none">Activity</h1>
      </div>

      {/* Misclassified Goals Alert & 1-Click Fix */}
      {misclassifiedGoalTxs.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/60 rounded-[28px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Target size={22} />
            </div>
            <div>
              <p className="text-xs font-black text-amber-950 dark:text-amber-200">
                {misclassifiedGoalTxs.length === 1 ? "1 Goal entry is counted as Income" : `${misclassifiedGoalTxs.length} Goal entries are counted as Income`}
              </p>
              <p className="text-[11px] text-amber-800 dark:text-amber-300/90 font-medium leading-tight mt-0.5">
                Goals represent savings set aside, not earnings. Reclassifying as Savings Outflow corrects your Total Income.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleFixMisclassifiedGoals}
            disabled={isFixingGoals}
            className="px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black uppercase tracking-wider transition shrink-0 active:scale-95 disabled:opacity-50 cursor-pointer shadow-sm"
          >
            {isFixingGoals ? "Correcting..." : "Fix to Savings (-)"}
          </button>
        </div>
      )}

      <div className="relative w-full min-w-0">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 dark:text-slate-500 pointer-events-none" />
        <input 
          type="text" 
          placeholder="Search notes or categories..."
          className="w-full bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-2xl py-3.5 pl-11 pr-4 text-sm font-medium text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 shadow-xs focus:outline-none focus:ring-2 focus:ring-[#a78bfa] transition-all min-h-[44px]"
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="flex bg-gray-100 dark:bg-slate-800/80 p-1 rounded-2xl w-full min-w-0">
         {(["all", "income", "expense"] as const).map((f) => (
           <button 
             key={f}
             onClick={() => setFilter(f)}
             className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wider rounded-xl transition-all min-h-[44px] flex items-center justify-center ${filter === f ? 'bg-white dark:bg-[#1E293B] shadow-xs text-gray-900 dark:text-white font-black' : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'}`}
             aria-pressed={filter === f}
           >
             {f === "all" ? "All" : f === "income" ? "Income" : "Expense"}
           </button>
         ))}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 w-full min-w-0">
         <div className="bg-white dark:bg-[#1E293B] rounded-2xl p-4 border border-gray-100 dark:border-slate-800 shadow-xs flex items-center gap-3 min-w-0">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
            <div className="min-w-0 flex-1">
               <p className="text-[9px] font-extrabold uppercase text-gray-400 dark:text-slate-400 tracking-wider leading-none mb-1.5 truncate">
                 All-Time Income
               </p>
               <p className="text-base sm:text-xl font-black tracking-tight text-gray-900 dark:text-white leading-none truncate">
                 {formatCurrency(totalIncome, currency)}
               </p>
            </div>
         </div>
         <div className="bg-white dark:bg-[#1E293B] rounded-2xl p-4 border border-gray-100 dark:border-slate-800 shadow-xs flex items-center gap-3 min-w-0">
            <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" />
            <div className="min-w-0 flex-1">
               <p className="text-[9px] font-extrabold uppercase text-gray-400 dark:text-slate-400 tracking-wider leading-none mb-1.5 truncate">
                 All-Time Expense
               </p>
               <p className="text-base sm:text-xl font-black tracking-tight text-gray-900 dark:text-white leading-none truncate">
                 {formatCurrency(totalExpense, currency)}
               </p>
            </div>
         </div>
      </div>

      <div className="space-y-8 pb-32">
        {loading ? (
             <div className="space-y-4">
                {[1,2,3].map(i => <div key={i} className="h-20 bg-gray-50 dark:bg-slate-800/60 rounded-[32px] animate-pulse" />)}
             </div>
        ) : Object.entries(grouped).map(([date, txs]) => (
          <div key={date} className="space-y-4">
             <h3 className="text-[10px] font-bold uppercase tracking-widest text-[#94a3b8] dark:text-slate-400 px-1">{date}</h3>
              <div className="space-y-3">
                {txs.map((tx) => {
                  const isGoalOrSavings = tx.category === "Savings & Goals" || tx.name.toLowerCase().includes("goal") || tx.category.toLowerCase().includes("goal");
                  const balanceAfter = balanceMap[tx.id] ?? 0;
                  const isExpense = tx.type === "expense";

                  return (
                    <motion.div 
                      layout
                      key={tx.id} 
                      onClick={() => setEditingTx(tx)}
                      className="bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-2xl sm:rounded-3xl p-3.5 sm:p-4 shadow-xs hover:shadow-md hover:border-violet-200/60 dark:hover:border-violet-700/60 transition-all cursor-pointer active:scale-[0.99] group"
                    >
                      <div className="flex items-center justify-between gap-3">
                        {/* Left: CategoryIcon Tile (40x40) */}
                        <CategoryIcon category={tx.category} size="md" />

                        {/* Center: Title + Category · Date · Time */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 mb-0.5">
                            <h4 className="font-bold text-gray-900 dark:text-white text-sm sm:text-base leading-snug truncate">
                              {tx.name}
                            </h4>
                            {isGoalOrSavings && (
                              <span className="px-1.5 py-0.5 bg-violet-100 dark:bg-violet-900/60 text-violet-700 dark:text-violet-300 text-[8px] font-black rounded-full uppercase tracking-wider shrink-0">
                                Savings
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-gray-400 dark:text-slate-400 truncate flex items-center gap-1.5">
                            <span className="font-semibold text-gray-600 dark:text-slate-300">
                              {getDisplayCategoryLabel(tx.category)}
                            </span>
                            <span aria-hidden="true" className="text-gray-300 dark:text-slate-600">·</span>
                            <span>{format(tx.date, "MMM dd, yyyy")}</span>
                            <span aria-hidden="true" className="text-gray-300 dark:text-slate-600">·</span>
                            <span>{format(tx.date, "h:mm a")}</span>
                          </p>
                        </div>

                        {/* Right: Amount (+/-) + Running Balance */}
                        <div className="text-right shrink-0">
                          <p className={`text-sm sm:text-base font-bold font-mono tracking-tight tabular-nums ${
                            isGoalOrSavings
                              ? 'text-violet-600 dark:text-violet-400'
                              : isExpense
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}>
                            {isExpense ? '-' : '+'}{formatCurrency(tx.amount, currency)}
                          </p>
                          <p className="text-[10px] sm:text-[11px] font-medium text-gray-400 dark:text-slate-500 tabular-nums">
                            Bal: <span className="font-semibold text-blue-600 dark:text-violet-400">{formatCurrency(balanceAfter, currency)}</span>
                          </p>
                        </div>

                        {/* Delete Button */}
                        <button 
                          type="button"
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            setIsDeleting(tx.id); 
                          }} 
                          title="Delete transaction"
                          aria-label="Delete transaction"
                          className="w-8 h-8 rounded-full bg-gray-50 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-gray-400 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 flex items-center justify-center transition-colors shrink-0 active:scale-95 cursor-pointer ml-0.5"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {editingTx && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/60 backdrop-blur-sm">
            <motion.div 
               initial={{ scale: 0.95, opacity: 0, y: 15 }} 
               animate={{ scale: 1, opacity: 1, y: 0 }} 
               exit={{ scale: 0.95, opacity: 0, y: 15 }} 
               className="relative bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[36px] shadow-2xl p-6 sm:p-8 space-y-6 text-gray-900 dark:text-white"
            >
               <button onClick={() => { setEditingTx(null); setFormError(null); }} className="absolute top-6 right-6 text-gray-400 dark:text-slate-400 hover:text-gray-900 dark:hover:text-white cursor-pointer p-2">
                  <X size={22} />
               </button>

               <div className="space-y-1">
                  <h2 className="text-2xl sm:text-3xl font-black tracking-tighter">Edit Flow</h2>
                  <p className="text-xs font-bold text-gray-400 dark:text-slate-400 uppercase tracking-widest">Update transaction details</p>
               </div>

               {formError && (
                 <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 rounded-xl text-[10px] font-bold uppercase tracking-tight">
                   {formError}
                 </div>
               )}

               <form onSubmit={handleEdit} className="space-y-5">
                  <div className="space-y-4">
                     <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">Description</label>
                        <input 
                           type="text" required 
                           className="w-full bg-gray-50 dark:bg-slate-800/90 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold focus:ring-4 focus:ring-violet-50 dark:focus:ring-violet-900/40 transition-all outline-none"
                           value={editingTx.name} onChange={e => setEditingTx({...editingTx, name: e.target.value})}
                        />
                     </div>
                     
                     <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                           <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">Amount ({currency.symbol})</label>
                           <input 
                              type="number" required step="any" min="0.01"
                              className="w-full bg-gray-50 dark:bg-slate-800/90 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold focus:ring-4 focus:ring-violet-50 dark:focus:ring-violet-900/40 transition-all outline-none"
                              value={editingTx.amount === 0 ? "" : editingTx.amount}
                              onChange={e => setEditingTx({...editingTx, amount: e.target.value === "" ? 0 : Number(e.target.value)})}
                           />
                        </div>
                        <div className="space-y-1">
                           <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">Flow Type</label>
                           <select 
                              className="w-full bg-gray-50 dark:bg-slate-800/90 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold focus:ring-4 focus:ring-violet-50 dark:focus:ring-violet-900/40 transition-all outline-none appearance-none cursor-pointer"
                              value={editingTx.type} onChange={e => setEditingTx({...editingTx, type: e.target.value as any})}
                           >
                              <option value="expense" className="dark:bg-slate-800">Expense / Savings (-)</option>
                              <option value="income" className="dark:bg-slate-800">Income / Earnings (+)</option>
                           </select>
                        </div>
                     </div>

                     <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">
                          Category
                        </label>
                        <CategoryGridPicker
                          value={editingTx.category}
                          onChange={(cat) => setEditingTx({ ...editingTx, category: cat })}
                        />
                     </div>

                     {editingTx.type === "income" && (editingTx.category === "Savings & Goals" || editingTx.name.toLowerCase().includes("goal") || editingTx.name.toLowerCase().includes("saving")) && (
                       <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl flex items-start gap-2.5 text-left">
                         <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                         <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-tight">
                           <strong>Notice:</strong> Goals represent money set aside into savings, not new earnings. Choose <strong>Expense / Savings (-)</strong> to prevent inflating your Total Income.
                         </p>
                       </div>
                     )}
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-4">
                     <button 
                       type="button" 
                       onClick={() => setIsDeleting(editingTx.id)}
                       className="bg-gray-100 dark:bg-slate-800 text-gray-500 dark:text-slate-400 py-4 sm:py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest hover:bg-rose-50 dark:hover:bg-rose-950/60 hover:text-rose-500 dark:hover:text-rose-400 transition-all cursor-pointer min-h-[44px]"
                     >
                        Delete
                     </button>
                     <button 
                       type="submit" 
                       className="bg-violet-600 text-white py-4 sm:py-5 rounded-3xl font-black text-[10px] uppercase tracking-widest shadow-xl shadow-violet-500/20 hover:bg-violet-700 transition-all cursor-pointer min-h-[44px]"
                     >
                        Save
                     </button>
                  </div>
               </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isDeleting && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 text-gray-900 dark:text-white">
             <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsDeleting(null)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
             <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="relative bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 w-full max-w-sm rounded-[44px] shadow-2xl p-8 sm:p-10 text-center space-y-6">
                <div className="w-20 h-20 bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 rounded-full flex items-center justify-center mx-auto">
                   <Trash2 size={40} />
                </div>
                <div className="space-y-2">
                   <h3 className="text-2xl font-black tracking-tight">Delete Transaction?</h3>
                   <p className="text-sm font-medium text-gray-400 dark:text-slate-400">This action cannot be undone. It will be removed from your reports instantly.</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                   <button onClick={() => setIsDeleting(null)} className="bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-300 py-4 rounded-2xl font-bold hover:bg-gray-100 dark:hover:bg-slate-700 transition-all cursor-pointer min-h-[44px]">Cancel</button>
                   <button onClick={() => removeTx(isDeleting)} className="bg-rose-500 text-white py-4 rounded-2xl font-bold shadow-xl shadow-rose-500/20 hover:bg-rose-600 transition-all cursor-pointer min-h-[44px]">Delete</button>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }} className="relative bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[36px] shadow-2xl p-6 sm:p-8 space-y-6 text-gray-900 dark:text-white">
               <div className="flex justify-between items-center">
                  <h2 className="text-2xl font-extrabold tracking-tight">New Transaction</h2>
                  <button onClick={() => { setIsModalOpen(false); setFormError(null); }} className="p-2 text-gray-400 dark:text-slate-400 hover:text-gray-600 dark:hover:text-white cursor-pointer"><X size={20} /></button>
               </div>

               {formError && (
                 <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 rounded-xl text-[10px] font-bold uppercase tracking-tight">
                   {formError}
                 </div>
               )}

               <form onSubmit={handleAdd} className="space-y-5">
                  <div className="space-y-4">
                     <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400">Description</label>
                        <input 
                           type="text" required 
                           placeholder="e.g. Groceries or Taxi"
                           className="w-full bg-gray-50 dark:bg-slate-800/90 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold focus:ring-2 focus:ring-[#a78bfa] transition-all outline-none"
                           value={newTx.name} onChange={e => setNewTx({...newTx, name: e.target.value})}
                        />
                     </div>
                     <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1">
                           <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400">Amount ({currency.symbol})</label>
                           <input 
                              type="number" required 
                              placeholder="0"
                              className="w-full bg-gray-50 dark:bg-slate-800/90 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold focus:ring-2 focus:ring-[#a78bfa] transition-all outline-none"
                              value={newTx.amount} onChange={e => setNewTx({...newTx, amount: e.target.value})}
                           />
                        </div>
                        <div className="space-y-1">
                           <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400">Flow Type</label>
                           <select 
                              className="w-full bg-gray-50 dark:bg-slate-800/90 text-gray-900 dark:text-white border border-gray-200 dark:border-slate-700 rounded-2xl p-4 text-sm font-bold focus:ring-2 focus:ring-[#a78bfa] transition-all outline-none appearance-none cursor-pointer"
                              value={newTx.type} onChange={e => setNewTx({...newTx, type: e.target.value as any})}
                           >
                              <option value="expense" className="dark:bg-slate-800">Expense / Savings (-)</option>
                              <option value="income" className="dark:bg-slate-800">Income / Earnings (+)</option>
                           </select>
                        </div>
                     </div>

                     <div className="space-y-2">
                        <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400">
                          Category
                        </label>
                        <CategoryGridPicker
                          value={newTx.category}
                          onChange={(cat) => setNewTx({ ...newTx, category: cat })}
                        />
                     </div>

                     {newTx.type === "income" && (newTx.category === "Savings & Goals" || newTx.name.toLowerCase().includes("goal") || newTx.name.toLowerCase().includes("saving")) && (
                       <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl flex items-start gap-2.5 text-left">
                         <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                         <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-tight">
                           <strong>Notice:</strong> Goals are savings set aside, not earnings. If this is money for a goal, choose <strong>Expense / Savings (-)</strong> to keep your Total Income accurate.
                         </p>
                       </div>
                     )}
                  </div>
                  <button type="submit" className="w-full bg-violet-600 hover:bg-violet-700 text-white py-4 rounded-2xl font-bold shadow-lg shadow-violet-500/20 transition-all cursor-pointer min-h-[44px]">Add Transaction</button>
               </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
