import { motion } from "motion/react";
import { Plus, PieChart, Target, FileText, Settings, ChevronRight, TrendingUp, TrendingDown, Sparkles, Bell, ArrowUpRight, ArrowDownRight, Database, Wallet } from "lucide-react";
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getFinancialInsights } from "../services/geminiService";
import { db, auth, handleFirestoreError, OperationType, getReadableFirestoreErrorMessage } from "../lib/firebase";
import { onAuthStateChanged, User } from "firebase/auth";
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  limit,
  writeBatch,
  doc,
  serverTimestamp
} from "firebase/firestore";
import { useCurrency, formatCurrency } from "../services/currencyService";
import { setDate, isBefore, startOfToday, addMonths, startOfMonth, format, getDaysInMonth } from "date-fns";
import { useToast } from "../context/ToastContext";
import { 
  calculateFinancialStats, 
  normalizeTransactionDoc, 
  TransactionRecord, 
  FinancialAggregates 
} from "../services/financialCalculations";
import { CategoryIcon, getDisplayCategoryLabel, getCategoryMeta } from "../components/transactions/categoryMeta";

type TransactionItem = TransactionRecord;

export default function Dashboard() {
  const navigate = useNavigate();
  const { currency } = useCurrency();
  const { success: toastSuccess, error: toastError } = useToast();
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [insights, setInsights] = useState<string[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [seeding, setSeeding] = useState(false);
  const [timeframe, setTimeframe] = useState<"month" | "all">("month");

  const [stats, setStats] = useState<FinancialAggregates>({
    allTimeIncome: 0,
    allTimeExpenses: 0,
    allTimeBalance: 0,
    allTimeSavingsRate: 0,
    monthlyIncome: 0,
    monthlyExpenses: 0,
    monthlyBalance: 0,
    monthlySavingsRate: 0,
    monthlySpentPct: 0,
    currentMonthName: "This Month",
  });

  const [bills, setBills] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [goals, setGoals] = useState<any[]>([]);
  const totalMonthlyUpcoming = bills.reduce((acc, b) => acc + (Number(b.amount) || 0), 0);

  // Monitor auth state changes reliably
  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsubAuth();
  }, []);

  // Fetch Firestore data
  useEffect(() => {
    if (!currentUser) {
      setTransactions([]);
      setBills([]);
      setBudgets([]);
      setGoals([]);
      setLoadingTransactions(false);
      return;
    }

    setLoadingTransactions(true);

    // Query transactions by userId only (sort in-memory to prevent missing composite index errors)
    const txQuery = query(
      collection(db, "transactions"),
      where("userId", "==", currentUser.uid)
    );

    const billsQuery = query(
      collection(db, "recurring"),
      where("userId", "==", currentUser.uid)
    );

    const budgetsQuery = query(
      collection(db, "budgets"),
      where("userId", "==", currentUser.uid),
      limit(2)
    );

    const goalsQuery = query(
      collection(db, "goals"),
      where("userId", "==", currentUser.uid),
      limit(2)
    );

    const unsubscribeTx = onSnapshot(
      txQuery,
      (snapshot) => {
        const txs: TransactionItem[] = snapshot.docs.map(docSnap => 
          normalizeTransactionDoc(docSnap.id, docSnap.data())
        );

        // Sort descending by transaction date
        txs.sort((a, b) => b.date.getTime() - a.date.getTime());

        const calculatedStats = calculateFinancialStats(txs);
        setStats(calculatedStats);

        // If this month has 0 income & spent, but all-time has data, smartly default to all-time
        if (calculatedStats.monthlyIncome === 0 && calculatedStats.monthlyExpenses === 0 && (calculatedStats.allTimeIncome > 0 || calculatedStats.allTimeExpenses > 0)) {
          setTimeframe("all");
        }

        setTransactions(txs);
        setLoadingTransactions(false);

        if (txs.length > 0 && insights.length === 0) {
          triggerInsights(txs);
        }
      },
      (error) => {
        setLoadingTransactions(false);
        console.error("Transactions snapshot error:", error);
        toastError(getReadableFirestoreErrorMessage(error));
        handleFirestoreError(error, OperationType.LIST, "transactions");
      }
    );

    const unsubscribeBills = onSnapshot(
      billsQuery,
      (snapshot) => {
        const today = new Date();
        const bList = snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          const rawDay = Math.max(1, Math.min(31, Number(data.dayOfMonth) || 1));
          let nextDate = setDate(today, Math.min(rawDay, getDaysInMonth(today)));
          if (isBefore(nextDate, startOfToday())) {
            const nextMonthDate = addMonths(today, 1);
            nextDate = setDate(nextMonthDate, Math.min(rawDay, getDaysInMonth(nextMonthDate)));
          }
          return { id: docSnap.id, ...data, nextDate };
        });
        const sorted = bList.sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime());
        setBills(sorted);
      },
      (error) => {
        console.error("Bills snapshot error:", error);
        toastError(getReadableFirestoreErrorMessage(error));
        handleFirestoreError(error, OperationType.LIST, "recurring");
      }
    );

    const unsubscribeBudgets = onSnapshot(
      budgetsQuery,
      (snapshot) => {
        setBudgets(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (error) => {
        console.error("Budgets snapshot error:", error);
        toastError(getReadableFirestoreErrorMessage(error));
        handleFirestoreError(error, OperationType.LIST, "budgets");
      }
    );

    const unsubscribeGoals = onSnapshot(
      goalsQuery,
      (snapshot) => {
        setGoals(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })));
      },
      (error) => {
        console.warn("Goals snapshot notice:", error);
      }
    );

    return () => {
      unsubscribeTx();
      unsubscribeBills();
      unsubscribeBudgets();
      unsubscribeGoals();
    };
  }, [currentUser, toastError]);

  const triggerInsights = async (txs: any[]) => {
    if (loadingInsights) return;
    setLoadingInsights(true);
    try {
      const newInsights = await getFinancialInsights(txs);
      setInsights(newInsights);
    } catch (err) {
      console.warn("Notice loading financial insights:", err);
    } finally {
      setLoadingInsights(false);
    }
  };

  const handleSeedDemoData = async () => {
    if (!currentUser) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      const demoItems = [
        { name: "Monthly Salary / Income", amount: 45000, type: "income", category: "Salary" },
        { name: "Grocery & Provisions", amount: 3800, type: "expense", category: "Food" },
        { name: "Internet & Utility Bills", amount: 1250, type: "expense", category: "Bills" },
        { name: "Weekend Dining & Cafe", amount: 950, type: "expense", category: "Dining" },
      ];

      demoItems.forEach((item) => {
        const newDocRef = doc(collection(db, "transactions"));
        batch.set(newDocRef, {
          userId: currentUser.uid,
          name: item.name,
          amount: item.amount,
          type: item.type,
          category: item.category,
          date: serverTimestamp(),
        });
      });

      await batch.commit();
      toastSuccess("Sample transactions added! Dashboard metrics updated.");
    } catch (err) {
      console.error("Error seeding demo data:", err);
      toastError(getReadableFirestoreErrorMessage(err));
      handleFirestoreError(err, OperationType.CREATE, "transactions");
    } finally {
      setSeeding(false);
    }
  };

  // Determine active metrics based on selected timeframe
  const displayIncome = timeframe === "month" ? stats.monthlyIncome : stats.allTimeIncome;
  const displaySpent = timeframe === "month" ? stats.monthlyExpenses : stats.allTimeExpenses;
  const displayBalance = timeframe === "month" ? stats.monthlyBalance : stats.allTimeBalance;
  const displayProgress = timeframe === "month" 
    ? stats.monthlySpentPct 
    : (stats.allTimeIncome > 0 ? (stats.allTimeExpenses / stats.allTimeIncome) * 100 : stats.allTimeExpenses > 0 ? 100 : 0);

  return (
    <div className="space-y-6 sm:space-y-8 pb-10 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex justify-between items-center w-full min-w-0">
        <div className="min-w-0 flex-1 pr-2">
          <p className="text-[10px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-widest leading-none mb-1 text-left truncate">
            HI, {currentUser?.displayName?.toUpperCase() || currentUser?.email?.split('@')[0]?.toUpperCase() || "YOU"}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tighter text-gray-900 dark:text-white leading-none truncate">FinFlow</h1>
        </div>
        <button 
          onClick={() => navigate('/settings')} 
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-600 dark:text-slate-300 hover:bg-gray-200 dark:hover:bg-slate-700 transition-colors shadow-xs shrink-0 active:scale-95"
          title="Settings"
          aria-label="Settings"
        >
          <Settings size={20} />
        </button>
      </div>

      {/* Main Balance Card (Full Width, No Horizontal Clipping) */}
      <div className="relative overflow-hidden group w-full max-w-full min-w-0">
        <div className="absolute inset-0 bg-gradient-to-br from-[#8b5cf6] via-[#a855f7] to-[#ec4899] rounded-[32px] sm:rounded-[36px] shadow-xl transition-transform duration-500 group-hover:scale-[1.005]" />
        
        <div className="relative p-5 sm:p-7 md:p-8 text-white space-y-4 sm:space-y-5 min-w-0">
          
          {/* Row 1: Full-width Segmented Period Toggle */}
          <div className="w-full">
            <div className="bg-black/25 backdrop-blur-md p-1 rounded-2xl flex items-center border border-white/15 shadow-inner w-full">
              <button
                type="button"
                onClick={() => setTimeframe("month")}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all min-h-[44px] flex items-center justify-center ${
                  timeframe === "month"
                    ? "bg-white text-violet-700 shadow-md font-black"
                    : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
                aria-pressed={timeframe === "month"}
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => setTimeframe("all")}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black uppercase tracking-wider transition-all min-h-[44px] flex items-center justify-center ${
                  timeframe === "all"
                    ? "bg-white text-violet-700 shadow-md font-black"
                    : "text-white/80 hover:text-white hover:bg-white/10"
                }`}
                aria-pressed={timeframe === "all"}
              >
                All Time
              </button>
            </div>
          </div>

          {/* Row 2: Net Balance with Explicit Period Caption */}
          <div className="space-y-1 min-w-0 pt-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-white/85">
                {timeframe === "month"
                  ? `${stats.currentMonthName} · This Month Net`
                  : `All-Time Net Balance (${transactions.length} transactions)`}
              </span>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/20 text-white/95 tracking-wide">
                {timeframe === "month" ? "Current Period" : "Complete History"}
              </span>
            </div>

            <h2 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white break-words drop-shadow-xs">
              {formatCurrency(displayBalance, currency)}
            </h2>
          </div>
          
          {/* Row 3: Income and Spent in 2 Equal Columns */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 pt-3 border-t border-white/20 min-w-0">
            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-3 sm:p-3.5 space-y-1 min-w-0 border border-white/10">
              <p className="flex items-center gap-1.5 text-[10px] sm:text-[11px] uppercase font-extrabold tracking-wider text-emerald-200 truncate">
                <span className="p-1 rounded-full bg-emerald-400/25 text-emerald-300 shrink-0">
                  <TrendingUp size={12} />
                </span>
                Total Income
              </p>
              <p className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">
                {formatCurrency(displayIncome, currency)}
              </p>
            </div>

            <div className="bg-white/10 backdrop-blur-xs rounded-2xl p-3 sm:p-3.5 space-y-1 min-w-0 border border-white/10">
              <p className="flex items-center gap-1.5 text-[10px] sm:text-[11px] uppercase font-extrabold tracking-wider text-rose-200 truncate">
                <span className="p-1 rounded-full bg-rose-400/25 text-rose-300 shrink-0">
                  <TrendingDown size={12} />
                </span>
                Total Spent
              </p>
              <p className="text-lg sm:text-2xl font-black tracking-tight text-white truncate">
                {formatCurrency(displaySpent, currency)}
              </p>
            </div>
          </div>

          {/* Row 4: Full-width Progress Bar & Ratio */}
          <div className="space-y-2 pt-1 min-w-0">
            <div className="h-2.5 w-full bg-black/25 rounded-full overflow-hidden p-0.5">
              <motion.div 
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(displayProgress, 100)}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                className={`h-full rounded-full ${displayProgress > 90 ? 'bg-rose-400' : 'bg-emerald-300'}`}
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] font-bold text-white/90">
              <span className="truncate">
                {displayIncome > 0
                  ? `${Math.round(displayProgress)}% of income spent`
                  : displaySpent > 0
                  ? `${formatCurrency(displaySpent, currency)} spent (no income logged)`
                  : "No spending recorded yet"}
              </span>
              <span className="text-[10px] text-white/75 uppercase tracking-wider shrink-0">
                {timeframe === "month" ? stats.currentMonthName : "All Records"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-4 gap-2 sm:gap-4 w-full">
        {[
          { label: 'Add', icon: Plus, path: '/activity', color: 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400' },
          { label: 'Planning', icon: Target, path: '/planning', color: 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400' },
          { label: 'Coach', icon: Sparkles, path: '/ai-advisor', color: 'bg-cyan-50 dark:bg-cyan-950/40 text-cyan-600 dark:text-cyan-400' },
          { label: 'Reports', icon: FileText, path: '/reports', color: 'bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400' },
        ].map((item) => (
          <Link key={item.label} to={item.path} className="flex flex-col items-center gap-1.5 sm:gap-2 group min-w-0">
            <div className={`w-13 h-13 sm:w-14 sm:h-14 min-w-[48px] min-h-[48px] ${item.color} rounded-2xl flex items-center justify-center transition-transform group-hover:-translate-y-1 group-active:scale-95 shadow-xs`}>
              <item.icon size={22} />
            </div>
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-slate-400 text-center truncate w-full">
              {item.label}
            </span>
          </Link>
        ))}
      </div>

      {/* Empty State / Quick-Start Banner if 0 Transactions */}
      {!loadingTransactions && transactions.length === 0 && (
        <div className="bg-gradient-to-br from-violet-50 to-fuchsia-50 dark:from-violet-950/30 dark:to-fuchsia-950/20 border border-violet-100 dark:border-violet-900/40 rounded-[32px] p-6 text-center space-y-4 shadow-sm">
          <div className="w-14 h-14 bg-white dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto text-violet-600 dark:text-violet-400 shadow-md">
            <Wallet size={28} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Start Tracking Your Finances</h3>
            <p className="text-xs text-gray-500 dark:text-slate-400 max-w-sm mx-auto mt-1">
              Add your first income or expense to see real-time cash flow and charts on your dashboard.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              onClick={() => navigate('/activity')}
              className="px-5 py-2.5 bg-violet-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-violet-700 transition shadow-sm active:scale-95"
            >
              + Add Transaction
            </button>
            <button
              onClick={handleSeedDemoData}
              disabled={seeding}
              className="px-5 py-2.5 bg-white dark:bg-slate-800 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-slate-700 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-violet-50 dark:hover:bg-slate-700 transition shadow-sm active:scale-95 disabled:opacity-50"
            >
              {seeding ? "Loading..." : "Load Sample Data"}
            </button>
          </div>
        </div>
      )}

      {/* Recent Transactions List on Dashboard */}
      {transactions.length > 0 && (
        <section className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-none">Recent Activity</h3>
            <Link to="/activity" className="text-xs font-bold text-violet-600 dark:text-violet-400 uppercase tracking-widest hover:underline">
              View All ({transactions.length})
            </Link>
          </div>

          <div className="bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-[32px] p-4 sm:p-5 shadow-sm divide-y divide-gray-50 dark:divide-slate-800">
            {transactions.slice(0, 4).map((tx) => {
              const isGoal = tx.category === "Savings & Goals" || tx.name.toLowerCase().includes("goal");
              const isExpense = tx.type === "expense";
              return (
                <div key={tx.id} className="py-3 flex items-center justify-between gap-3 first:pt-1 last:pb-1 min-w-0">
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <CategoryIcon category={tx.category} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <h4 className="font-bold text-sm text-gray-900 dark:text-white truncate">{tx.name}</h4>
                        {isGoal && (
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
                  </div>

                  <div className="text-right shrink-0">
                    <p className={`font-black text-sm sm:text-base font-mono tracking-tight tabular-nums ${
                      isGoal
                        ? "text-violet-600 dark:text-violet-400"
                        : isExpense
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-emerald-600 dark:text-emerald-400"
                    }`}>
                      {isExpense ? "-" : "+"}{formatCurrency(tx.amount, currency)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Budgets Summary */}
      {budgets.length > 0 && (
        <section className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-none">Your Budgets</h3>
            <button onClick={() => navigate('/planning')} className="text-xs font-bold text-[#7c3aed] dark:text-violet-400 uppercase tracking-widest hover:underline">
              View All
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {budgets.map((budget) => {
              const startOfThisMonth = startOfMonth(new Date());
              const budgetMeta = getCategoryMeta(budget.category);
              const spent = transactions
                .filter(t => t.type === 'expense' && t.date >= startOfThisMonth && getCategoryMeta(t.category).id === budgetMeta.id)
                .reduce((acc, t) => acc + Number(t.amount), 0);
              const progress = budget.limit > 0 ? Math.min((spent / budget.limit) * 100, 100) : 0;
              return (
                <div key={budget.id} className="bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-[32px] p-6 shadow-sm">
                  <div className="flex justify-between items-center mb-3">
                    <span className="font-bold text-sm text-gray-900 dark:text-white">{budget.category}</span>
                    <span className="text-[10px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-widest">
                       {formatCurrency(spent, currency)} / {formatCurrency(budget.limit, currency)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      className={`h-full ${progress > 90 ? 'bg-rose-500' : 'bg-emerald-500'} rounded-full`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Savings Goals Section */}
      {goals.length > 0 && (
        <section className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-none">Savings Goals</h3>
            <button onClick={() => navigate('/planning')} className="text-xs font-bold text-violet-600 dark:text-violet-400 uppercase tracking-widest hover:underline">
              View All
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {goals.map((goal) => {
              const current = Number(goal.current) || 0;
              const target = Number(goal.target) || 1;
              const progress = Math.min((current / target) * 100, 100);
              return (
                <div 
                  key={goal.id} 
                  onClick={() => navigate('/planning')}
                  className="bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-[32px] p-6 shadow-sm hover:border-violet-100 dark:hover:border-slate-700 transition cursor-pointer"
                >
                  <div className="flex justify-between items-center mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-violet-50 dark:bg-violet-950/50 text-violet-600 dark:text-violet-400 flex items-center justify-center">
                        <Target size={16} />
                      </div>
                      <span className="font-bold text-sm text-gray-900 dark:text-white">{goal.name}</span>
                    </div>
                    <span className="text-[10px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-widest">
                      {formatCurrency(current, currency)} / {formatCurrency(target, currency)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-gray-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      className="h-full bg-violet-600 rounded-full"
                    />
                  </div>
                  <div className="flex justify-between items-center pt-2 text-[10px] font-bold uppercase tracking-wider text-gray-400 dark:text-slate-400">
                    <span>{progress.toFixed(0)}% Saved</span>
                    <span className="text-violet-600 dark:text-violet-400">Goal Target</span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Coming up Section */}
      {bills.length > 0 && (
        <section className="space-y-4">
          <div className="flex justify-between items-center px-1">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-none">Coming up</h3>
            <button onClick={() => navigate('/recurring')} className="text-xs font-bold text-[#7c3aed] dark:text-violet-400 uppercase tracking-widest hover:underline">
              Manage
            </button>
          </div>
          
          <div 
            onClick={() => navigate('/recurring')}
            className="bg-amber-50 dark:bg-amber-950/25 p-6 rounded-[32px] flex items-center gap-4 group cursor-pointer border border-amber-100/50 dark:border-amber-900/30 active:scale-95 transition-all"
          >
             <div className="w-12 h-12 bg-amber-400 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-amber-200 dark:shadow-none">
                <Bell size={24} />
             </div>
             <div className="flex-1">
                <h4 className="font-bold text-gray-900 dark:text-white">{formatCurrency(totalMonthlyUpcoming, currency)} due this month</h4>
                <p className="text-xs text-gray-500 dark:text-slate-400 font-medium tracking-tight">{bills.length} {bills.length === 1 ? 'bill' : 'bills'}</p>
             </div>
             <ChevronRight className="text-amber-400 group-hover:translate-x-1 transition-transform" />
          </div>
          
          {bills.slice(0, 2).map((bill) => (
            <div 
              key={bill.id}
              onClick={() => navigate('/recurring')}
              className="bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-[32px] p-6 flex items-center gap-4 shadow-sm cursor-pointer active:scale-95 transition-all"
            >
              <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/40 text-rose-500 dark:text-rose-400 rounded-2xl flex items-center justify-center">
                  <FileText size={24} />
              </div>
              <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="px-2 py-0.5 bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 text-[8px] font-bold rounded-full uppercase tracking-widest">
                       Day {bill.dayOfMonth}
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-gray-900 dark:text-white">{bill.name}</h4>
                  <p className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">{formatCurrency(bill.amount, currency)}</p>
                  <p className="text-[10px] text-gray-400 dark:text-slate-400 font-bold uppercase">{bill.category}</p>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* AI Insights */}
      <section className="space-y-4">
        <div className="flex justify-between items-start px-1">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white leading-none">AI insights</h3>
            <p className="text-[11px] text-gray-500 dark:text-slate-400 font-medium mt-1">
              Financial habits analysis based on all logged records ({transactions.length} transactions)
            </p>
          </div>
          <Sparkles size={18} className="text-[#a78bfa] shrink-0 mt-0.5" />
        </div>
        <div className="space-y-4">
          {loadingInsights ? (
             <div className="h-40 bg-gray-50 dark:bg-slate-800/60 rounded-[40px] animate-pulse" />
          ) : (
            insights.map((insight, i) => (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.1 }}
                key={i} 
                className="bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-800 rounded-[32px] p-6 flex gap-4 shadow-sm hover:border-[#a78bfa]/40 transition-all cursor-default group"
              >
                 <div className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center ${i % 2 === 0 ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-500 dark:text-emerald-400' : 'bg-violet-50 dark:bg-violet-950/50 text-violet-500 dark:text-violet-400'}`}>
                    {i % 2 === 0 ? <TrendingDown className="rotate-180" size={24} /> : <PieChart size={24} />}
                 </div>
                 <div>
                    <h4 className="font-bold text-gray-900 dark:text-white text-sm mb-1">{insight.split(':')[0]}</h4>
                    <p className="text-[11px] text-gray-500 dark:text-slate-400 leading-relaxed font-medium">
                       {insight.includes(':') ? insight.split(':')[1] : insight}
                    </p>
                 </div>
              </motion.div>
            ))
          )}
        </div>
        
        {/* Chat Callout */}
        <div 
           onClick={() => navigate('/ai-advisor')}
           className="bg-gradient-to-r from-[#a78bfa] to-[#f472b6] rounded-[32px] p-1 shadow-lg group cursor-pointer active:scale-[0.98] transition-all"
        >
           <div className="bg-[#7c3aed] text-white rounded-[31px] p-6 flex justify-between items-center">
              <div className="flex items-center gap-4">
                 <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center">
                    <Bell size={20} />
                 </div>
                 <div>
                    <h4 className="font-bold text-sm">Talk to FinFlow Coach</h4>
                    <p className="text-[10px] opacity-70 uppercase font-bold tracking-widest">Ask anything about your money</p>
                 </div>
              </div>
              <ChevronRight className="group-hover:translate-x-1 transition-transform" />
           </div>
        </div>
      </section>
    </div>
  );
}
