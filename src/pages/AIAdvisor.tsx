import { useState, useRef, useEffect } from "react";
import { Send, Bot, User, Sparkles, ChevronLeft, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import { db, auth } from "../lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { parseFirestoreDate } from "../utils/dateUtils";
import { useNavigate } from "react-router-dom";
import { getApiUrl } from "../services/apiConfig";
import { useCurrency, formatCurrency } from "../services/currencyService";

interface Message {
  role: "user" | "model";
  content: string;
}

const DEFAULT_MESSAGES: Message[] = [
  {
    role: "model",
    content: "Hello! I'm your FinFlow Coach. I've analyzed your recent transactions. How can I help you optimize your wealth today?",
  },
];

function loadSavedMessages(): Message[] {
  try {
    const saved = localStorage.getItem("finflow_chat_history");
    if (!saved) return DEFAULT_MESSAGES;
    const parsed = JSON.parse(saved);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.filter(
        (m) => m && (m.role === "user" || m.role === "model") && typeof m.content === "string"
      );
    }
  } catch {
    // Ignore corrupted localStorage value
  }
  return DEFAULT_MESSAGES;
}

export default function AIAdvisor() {
  const navigate = useNavigate();
  const { currency } = useCurrency();
  const [messages, setMessages] = useState<Message[]>(loadSavedMessages);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [transactions, setTransactions] = useState<any[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem("finflow_chat_history", JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setTransactions([]);
        return;
      }
      try {
        const q = query(
          collection(db, "transactions"),
          where("userId", "==", user.uid)
        );
        const snapshot = await getDocs(q);
        const list = snapshot.docs.map(docSnap => {
          const data = docSnap.data();
          return {
            ...data,
            id: docSnap.id,
            date: parseFirestoreDate(data.date)
          };
        });
        list.sort((a, b) => b.date.getTime() - a.date.getTime());
        setTransactions(list);
      } catch (err) {
        console.warn("Failed fetching transactions for advisor:", err);
      }
    });
    return () => unsub();
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input.trim();
    setInput("");
    const newMessages = [...messages, { role: "user" as const, content: userMsg }];
    setMessages(newMessages);
    setLoading(true);

    try {
      const response = await fetch(getApiUrl("/api/gemini/chat"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: newMessages,
          transactions: transactions || [],
        }),
      });

      if (!response.ok) {
        throw new Error(`Server returned ${response.status}`);
      }

      const data = await response.json();
      const reply = data.reply || "I have reviewed your financial query.";
      setMessages(prev => [...prev, { role: "model", content: reply }]);
    } catch (err: any) {
      console.warn("AI Coach server query notice:", err?.message || err);
      // Fallback response based on data
      const totalSpent = transactions
        .filter(t => t.type === "expense")
        .reduce((acc, t) => acc + Number(t.amount || 0), 0);
      const totalEarned = transactions
        .filter(t => t.type === "income")
        .reduce((acc, t) => acc + Number(t.amount || 0), 0);

      const fallbackReply = transactions.length > 0
        ? `Here is your current financial summary:\n\n• Recorded Balance: ${formatCurrency(totalEarned - totalSpent, currency)}\n• Activity: ${transactions.length} entries tracked\n• Recommendation: Keep emergency funds liquid while investing surplus cash into diversified funds.`
        : "I'm ready to help you optimize your money! Add your first transactions in the Activity tab to get personalized recommendations.";

      setMessages(prev => [...prev, { role: "model", content: fallbackReply }]);
    } finally {
      setLoading(false);
    }
  };

  const clearChat = () => {
    const initial = [{ role: "model" as const, content: "Chat cleared. How can I assist you now?" }];
    setMessages(initial);
    try {
      localStorage.removeItem("finflow_chat_history");
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-180px)] md:h-[calc(100vh-120px)] bg-white dark:bg-[#1E293B] rounded-[40px] shadow-sm border border-gray-100 dark:border-slate-800 overflow-hidden relative">
      {/* Header */}
      <div className="p-6 border-b border-gray-100 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-[#1E293B] z-10">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate(-1)} className="p-2 text-gray-700 dark:text-slate-300 hover:bg-gray-50 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer" aria-label="Go back">
            <ChevronLeft size={20} />
          </button>
          <div>
            <h1 className="text-xl font-black tracking-tight text-gray-900 dark:text-white flex items-center gap-2">
              <Sparkles className="text-violet-600 dark:text-violet-400" size={20} />
              AI Coach
            </h1>
            <p className="text-[10px] font-bold text-gray-400 dark:text-slate-400 border-l border-gray-200 dark:border-slate-700 pl-2 uppercase tracking-widest">Active Intelligence</p>
          </div>
        </div>
        <button 
          onClick={clearChat}
          className="p-2 text-gray-400 dark:text-slate-400 hover:text-rose-500 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-all cursor-pointer"
          title="Clear History"
          aria-label="Clear chat history"
        >
          <Trash2 size={20} />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-8 bg-gray-50/30 dark:bg-[#0F172A]/40">
        {messages.map((m, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            key={i} 
            className={`flex gap-4 ${m.role === "user" ? "flex-row-reverse" : ""}`}
          >
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${m.role === "user" ? "bg-violet-600 text-white" : "bg-white dark:bg-slate-800 text-violet-600 dark:text-violet-400 border border-violet-100 dark:border-slate-700"}`}>
              {m.role === "user" ? <User size={20} /> : <Bot size={20} />}
            </div>
            <div className={`max-w-[85%] md:max-w-[70%] p-5 rounded-[32px] text-sm font-medium leading-relaxed shadow-sm ${
              m.role === "user" 
                ? "bg-violet-600 text-white rounded-tr-none" 
                : "bg-white dark:bg-slate-800 text-gray-800 dark:text-slate-100 border border-gray-100 dark:border-slate-700 rounded-tl-none whitespace-pre-wrap"
            }`}>
              {m.content}
            </div>
          </motion.div>
        ))}
        {loading && (
          <div className="flex gap-4">
            <div className="w-10 h-10 bg-white dark:bg-slate-800 border border-violet-100 dark:border-slate-700 rounded-2xl flex items-center justify-center text-violet-600 dark:text-violet-400 shadow-sm">
              <Bot size={20} />
            </div>
            <div className="bg-white dark:bg-slate-800 p-5 rounded-[32px] rounded-tl-none shadow-sm border border-gray-100 dark:border-slate-700 flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
              <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
              <div className="w-1.5 h-1.5 bg-violet-400 rounded-full animate-bounce" />
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="p-6 bg-white dark:bg-[#1E293B] border-t border-gray-100 dark:border-slate-800">
        <form onSubmit={handleSend} className="flex gap-4">
          <input 
            type="text"
            placeholder="Ask about your spending, saving tips, or future goals..."
            className="flex-1 bg-gray-50 dark:bg-slate-800 border-2 border-transparent dark:border-slate-700 rounded-[24px] px-6 py-4 text-sm font-bold text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-slate-500 focus:border-violet-200 dark:focus:border-violet-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-4 focus:ring-violet-50 dark:focus:ring-violet-900/30 transition-all outline-none"
            value={input}
            onChange={e => setInput(e.target.value)}
          />
          <button 
            type="submit"
            disabled={!input.trim() || loading}
            className="w-14 h-14 bg-violet-600 text-white rounded-[20px] flex items-center justify-center hover:bg-violet-700 disabled:opacity-50 transition-all shadow-xl shadow-violet-100 dark:shadow-none active:scale-95 cursor-pointer"
            aria-label="Send message"
          >
            <Send size={24} />
          </button>
        </form>
        <p className="text-[10px] text-gray-400 dark:text-slate-500 text-center mt-4 font-bold uppercase tracking-widest opacity-80">FinFlow Coach powered by AI • Real-time Financial Analysis</p>
      </div>
    </div>
  );
}
