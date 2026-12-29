import { Outlet, Link, NavLink, useLocation } from "react-router-dom";
import {
  Home,
  List,
  PieChart,
  BarChart3,
  Settings,
  Plus,
  Target,
  LogOut,
  X,
  Info,
  Sparkles,
  Menu,
  Sun,
  Moon,
  CalendarDays,
} from "lucide-react";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { db, auth, handleFirestoreError, OperationType, getReadableFirestoreErrorMessage } from "../lib/firebase";
import { collection, addDoc, serverTimestamp } from "firebase/firestore";
import { useCurrency } from "../services/currencyService";
import { useTheme } from "../context/ThemeContext";
import { useToast } from "../context/ToastContext";
import { CategoryGridPicker } from "./transactions/CategoryGridPicker";

interface NavItemProps {
  to: string;
  name: string;
  icon: React.ComponentType<{ size?: number; className?: string; strokeWidth?: number }>;
  onClick?: () => void;
}

function NavItem({ to, name, icon: Icon, onClick }: NavItemProps) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      onClick={onClick}
      className={({ isActive }) =>
        `nav-item min-h-[44px] flex items-center gap-3.5 px-4 py-3 md:px-5 md:py-3.5 rounded-2xl text-sm transition-all group cursor-pointer ${
          isActive ? "font-semibold" : "font-medium"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icon
            size={20}
            strokeWidth={isActive ? 2.5 : 2}
            className="shrink-0 text-current transition-transform group-hover:scale-105"
          />
          <span className="tracking-tight">{name}</span>
          {isActive && (
            <span
              className="ml-auto w-1.5 h-1.5 bg-[#7C3AED] dark:bg-[#A78BFA] rounded-full shrink-0"
              aria-hidden="true"
            />
          )}
        </>
      )}
    </NavLink>
  );
}

interface LayoutProps {
  onLogout: () => void;
}

export default function Layout({ onLogout }: LayoutProps) {
  const location = useLocation();
  const { currency } = useCurrency();
  const { resolvedTheme, toggleTheme } = useTheme();
  const { success: toastSuccess, error: toastError } = useToast();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [newTx, setNewTx] = useState<{
    name: string;
    amount: string;
    type: "expense" | "income";
    category: string;
  }>({
    name: "",
    amount: "",
    type: "expense",
    category: "Food",
  });

  const isSavingsChallengePage = location.pathname === "/savings-challenge";

  const navItems = [
    { name: "Home", path: "/", icon: Home },
    { name: "Activity", path: "/activity", icon: List },
    { name: "Planning", path: "/planning", icon: Target },
    { name: "Savings Challenge", path: "/savings-challenge", icon: CalendarDays },
    { name: "AI Coach", path: "/ai-advisor", icon: Sparkles },
    { name: "Reports", path: "/reports", icon: BarChart3 },
    { name: "About", path: "/about", icon: Info },
    { name: "Settings", path: "/settings", icon: Settings },
  ];

  // Close drawer on route change
  useEffect(() => {
    setIsDrawerOpen(false);
  }, [location.pathname]);

  // Close drawer on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser || isSubmitting) return;
    const trimmedName = newTx.name.trim();
    const amount = Number(newTx.amount);

    if (!trimmedName) {
      setFormError("Please enter a transaction description.");
      return;
    }
    if (isNaN(amount) || amount <= 0) {
      setFormError("Please enter a valid amount greater than 0.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      await addDoc(collection(db, "transactions"), {
        userId: auth.currentUser.uid,
        name: trimmedName.slice(0, 200),
        amount,
        type: newTx.type,
        category: (newTx.category || "Others").slice(0, 50),
        date: serverTimestamp(),
      });
      setIsAddModalOpen(false);
      setNewTx({ name: "", amount: "", type: "expense", category: "Food" });
      toastSuccess("Transaction added successfully!");
    } catch (error) {
      toastError(getReadableFirestoreErrorMessage(error));
      handleFirestoreError(error, OperationType.CREATE, "transactions");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`flex min-h-screen text-gray-900 dark:text-[#F8FAFC] font-sans overflow-x-hidden ${isSavingsChallengePage ? "bg-[#f3f1ff] dark:bg-[#0F172A]" : "bg-[#f8fafc] dark:bg-[#0F172A]"}`}>
      {/* ============================================================== */}
      {/* 1. Mobile Top Navigation Bar (Shown strictly below md / 768px)  */}
      {/* ============================================================== */}
      <header className="md:hidden fixed top-0 left-0 right-0 h-16 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border-b border-gray-100 dark:border-slate-800 px-4 z-40 flex items-center justify-between shadow-xs">
        {/* Hamburger Button (44px min touch target) */}
        <button
          type="button"
          onClick={() => setIsDrawerOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={isDrawerOpen}
          className="w-11 h-11 flex items-center justify-center rounded-xl text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
        >
          <Menu size={22} />
        </button>

        {/* Brand Logo & Name */}
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-violet-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-violet-200 dark:shadow-none">
            <PieChart size={18} />
          </div>
          <span className="text-xl font-black tracking-tight text-gray-900 dark:text-white">FinFlow</span>
        </Link>

        {/* Top Bar Actions: Theme Toggle & Settings */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="w-11 h-11 flex items-center justify-center rounded-xl text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
            title={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {resolvedTheme === "dark" ? (
              <Sun size={20} className="text-amber-400" />
            ) : (
              <Moon size={20} className="text-violet-600" />
            )}
          </button>

          <Link
            to="/settings"
            aria-label="Go to settings"
            className="w-11 h-11 flex items-center justify-center rounded-xl text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-800 active:scale-95 transition-all"
          >
            <Settings size={20} />
          </Link>
        </div>
      </header>

      {/* ============================================================== */}
      {/* 2. Mobile Slide-in Drawer with Overlay (below md)               */}
      {/* ============================================================== */}
      <AnimatePresence>
        {isDrawerOpen && (
          <>
            {/* Backdrop Overlay */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsDrawerOpen(false)}
              className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-xs z-[55]"
              aria-hidden="true"
            />

            {/* Slide-in Drawer Panel */}
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 250 }}
              className="md:hidden fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-white dark:bg-[#111827] border-r border-gray-100 dark:border-slate-800 z-[60] p-6 flex flex-col shadow-2xl"
              aria-label="Mobile navigation drawer"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-6 border-b border-gray-100 dark:border-slate-800 mb-4">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 bg-violet-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-violet-200 dark:shadow-none">
                    <PieChart size={20} />
                  </div>
                  <div>
                    <h2 className="text-xl font-black tracking-tight text-gray-900 dark:text-white">FinFlow</h2>
                    <p className="text-[10px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-wider">
                      Pro Finance
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                    className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-500 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {resolvedTheme === "dark" ? <Sun size={18} className="text-amber-400" /> : <Moon size={18} className="text-violet-600" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    aria-label="Close navigation menu"
                    className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              {/* Drawer Links */}
              <nav className="flex-1 space-y-1.5 overflow-y-auto pr-1">
                {navItems.map((item) => (
                  <NavItem
                    key={item.path}
                    to={item.path}
                    name={item.name}
                    icon={item.icon}
                    onClick={() => setIsDrawerOpen(false)}
                  />
                ))}
              </nav>

              {/* Sign Out Button at Bottom */}
              <div className="pt-4 mt-auto border-t border-gray-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onLogout();
                  }}
                  className="nav-action-item min-h-[44px] flex items-center gap-3.5 px-4 py-3 w-full rounded-2xl font-semibold text-sm cursor-pointer"
                >
                  <LogOut size={20} className="shrink-0 text-current" />
                  <span className="tracking-tight">Sign Out</span>
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ============================================================== */}
      {/* 3. Desktop Fixed Sidebar (Unchanged from md / 768px upward)      */}
      {/* ============================================================== */}
      <aside className="hidden md:flex flex-col w-72 bg-white dark:bg-[#111827] border-r border-gray-100 dark:border-slate-800 p-8 fixed h-full z-50">
        <div className="flex items-center justify-between mb-10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-violet-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-violet-100 dark:shadow-none">
              <PieChart size={24} />
            </div>
            <h1 className="text-2xl font-black tracking-tighter text-gray-900 dark:text-white">FinFlow</h1>
          </div>

          {/* Desktop Sun/Moon Quick Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-500 dark:text-slate-300 hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title={resolvedTheme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {resolvedTheme === "dark" ? (
              <Sun size={20} className="text-amber-400" />
            ) : (
              <Moon size={20} className="text-violet-600" />
            )}
          </button>
        </div>

        <nav className="flex-1 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => (
            <NavItem
              key={item.path}
              to={item.path}
              name={item.name}
              icon={item.icon}
            />
          ))}
        </nav>

        <div className="pt-6 mt-auto border-t border-gray-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onLogout}
            className="nav-action-item min-h-[44px] flex items-center gap-3.5 px-5 py-3.5 w-full rounded-2xl font-semibold text-sm cursor-pointer"
          >
            <LogOut size={20} className="shrink-0 text-current" />
            <span className="tracking-tight">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* ============================================================== */}
      {/* 4. Main Content Area (Full width on mobile, 16px side padding)  */}
      {/* ============================================================== */}
      <main className="flex-1 md:ml-72 flex flex-col relative w-full min-w-0 pt-16 md:pt-0">
        <div
          className={`w-full mx-auto px-4 sm:px-6 py-6 min-h-screen relative min-w-0 ${
            isSavingsChallengePage
              ? "max-w-7xl md:py-10 pb-16 md:pb-16"
              : "max-w-4xl md:py-12 pb-28 md:pb-16"
          }`}
        >
          <Outlet />
        </div>

        {/* Floating Action Button - Mobile (hidden on Savings Challenge to avoid sheet overlap) */}
        {!isSavingsChallengePage && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            aria-label="Add transaction"
            className="md:hidden fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] right-4 w-14 h-14 bg-gradient-to-tr from-[#7c3aed] via-[#a78bfa] to-[#f472b6] rounded-2xl shadow-2xl flex items-center justify-center text-white z-40 active:scale-95 transition-all"
          >
            <Plus size={28} />
          </button>
        )}

        {/* Global Desktop Add Button (hidden on Savings Challenge) */}
        {!isSavingsChallengePage && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            aria-label="Add transaction"
            className="hidden md:flex fixed bottom-10 right-10 w-16 h-16 bg-violet-600 text-white rounded-2xl shadow-xl shadow-violet-100 items-center justify-center hover:bg-violet-700 hover:scale-110 active:scale-95 transition-all z-50 group"
          >
            <Plus size={32} className="group-hover:rotate-90 transition-transform duration-300" />
          </button>
        )}
      </main>

      {/* ============================================================== */}
      {/* 5. Global Add Modal                                             */}
      {/* ============================================================== */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative bg-white dark:bg-[#1E293B] border border-gray-100 dark:border-slate-700 w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-[36px] shadow-2xl p-6 sm:p-8 space-y-6 text-gray-900 dark:text-white"
            >
              <button
                onClick={() => { setIsAddModalOpen(false); setFormError(null); }}
                className="absolute top-6 right-6 text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors p-2"
                aria-label="Close modal"
              >
                <X size={22} />
              </button>

              <div className="space-y-1">
                <h2 className="text-2xl sm:text-3xl font-black tracking-tighter text-gray-900 dark:text-white">Add Flow</h2>
                <p className="text-[10px] font-bold text-gray-400 dark:text-slate-400 uppercase tracking-widest">
                  Transaction Entry
                </p>
              </div>

              {formError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400 rounded-xl text-[10px] font-bold uppercase tracking-tight">
                  {formError}
                </div>
              )}

              <form onSubmit={handleAddTx} className="space-y-5">
                <div className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">
                      Description
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Groceries"
                      className="w-full bg-gray-50 dark:bg-slate-800/80 border border-gray-100 dark:border-slate-700 rounded-2xl p-3.5 text-sm font-bold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-violet-500 transition-all outline-none"
                      value={newTx.name}
                      onChange={(e) => setNewTx({ ...newTx, name: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">
                        Amount ({currency.symbol})
                      </label>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        placeholder="0"
                        className="w-full bg-gray-50 dark:bg-slate-800/80 border border-gray-100 dark:border-slate-700 rounded-2xl p-3.5 text-sm font-bold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-violet-500 transition-all outline-none"
                        value={newTx.amount}
                        onChange={(e) => setNewTx({ ...newTx, amount: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">
                        Type
                      </label>
                      <select
                        className="w-full bg-gray-50 dark:bg-slate-800/80 border border-gray-100 dark:border-slate-700 rounded-2xl p-3.5 text-sm font-bold text-gray-900 dark:text-white focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-violet-500 transition-all outline-none"
                        value={newTx.type}
                        onChange={(e) => setNewTx({ ...newTx, type: e.target.value as any })}
                      >
                        <option value="expense" className="dark:bg-slate-800">Expense (-)</option>
                        <option value="income" className="dark:bg-slate-800">Income (+)</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[10px] font-bold uppercase tracking-widest text-gray-400 dark:text-slate-400 ml-1">
                      Category
                    </label>
                    <CategoryGridPicker
                      value={newTx.category}
                      onChange={(cat) => setNewTx({ ...newTx, category: cat })}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-violet-600 text-white py-4 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-violet-100 dark:shadow-none hover:bg-violet-700 active:scale-95 transition-all cursor-pointer min-h-[44px] disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : "Save Transaction"}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
