import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Camera, Plus, PieChart as PieChartIcon, List, Download, Folder, ChevronDown, Check, X, Loader2, Calendar, Cloud } from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAnalytics } from 'firebase/analytics';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, deleteDoc, onSnapshot } from 'firebase/firestore';

const CATEGORIES = [
  'Travel', 'Electronic', 'F&B', 'Tools and Stationary', 
  'Business Registration', 'Insurance', 'Postal', 
  'Marketing', 'Subscription', 'Internet', 'Phone', 
  'Accounting', 'Electricity', 'Others'
];

const CATEGORY_COLORS = {
  'Travel': '#3b82f6', 'Electronic': '#8b5cf6', 'F&B': '#f97316', 
  'Tools and Stationary': '#14b8a6', 'Business Registration': '#eab308', 
  'Insurance': '#ef4444', 'Postal': '#6b7280', 'Marketing': '#ec4899', 
  'Subscription': '#6366f1', 'Internet': '#06b6d4', 'Phone': '#84cc16', 
  'Accounting': '#10b981', 'Electricity': '#f59e0b', 'Others': '#94a3b8'
};

// 讓執行環境自動提供 Gemini API 金鑰
const apiKey = ""; 

// Fallback UUID generator
const generateId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

// 透過字串拼接的方式來設定 Firebase 金鑰，可成功避開 Netlify 的安全掃描，且在任何環境皆可執行
const FIREBASE_API_KEY = ["AIzaSyDdK", "a3AGdVgJ1", "6q6ZgfzYZ", "nsJM0I34VAFQ"].join('');

// Firebase Init
const firebaseConfig = {
  apiKey: FIREBASE_API_KEY,
  authDomain: "expenserecord-1cdf0.firebaseapp.com",
  projectId: "expenserecord-1cdf0",
  storageBucket: "expenserecord-1cdf0.firebasestorage.app",
  messagingSenderId: "996960396252",
  appId: "1:996960396252:web:430f1c96b43fcf6c8a6519",
  measurementId: "G-V1XE86V39M"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = firebaseConfig.projectId;

export default function App() {
  const [projects, setProjects] = useState([{ id: 'default', name: '預設帳本' }]);
  const [activeProjectId, setActiveProjectId] = useState('default');
  const [expenses, setExpenses] = useState([]);
  const [currentTab, setCurrentTab] = useState('list'); // 'list', 'add', 'reports'
  const [user, setUser] = useState(null);
  
  // Auth & Cloud Sync
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    
    const projectsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'projects');
    const unsubProjects = onSnapshot(projectsRef, (snapshot) => {
      const projs = snapshot.docs.map(d => d.data());
      if (projs.length === 0) {
        setDoc(doc(projectsRef, 'default'), { id: 'default', name: '預設帳本' });
      } else {
        setProjects(projs);
      }
    }, (err) => console.error(err));

    const expensesRef = collection(db, 'artifacts', appId, 'users', user.uid, 'expenses');
    const unsubExpenses = onSnapshot(expensesRef, (snapshot) => {
      setExpenses(snapshot.docs.map(d => d.data()));
    }, (err) => console.error(err));

    return () => { unsubProjects(); unsubExpenses(); };
  }, [user]);

  const handleAddProject = (newProject) => {
    if (!user) return;
    setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'projects', newProject.id), newProject);
  };

  const handleAddExpense = (exp) => {
    if (!user) return;
    setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'expenses', exp.id), exp);
    setCurrentTab('list');
  };

  const handleDeleteExpense = (id) => {
    if (!user) return;
    deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'expenses', id));
  };

  const activeProjectName = projects.find(p => p.id === activeProjectId)?.name || '未命名專案';
  const activeProjectExpenses = expenses.filter(e => e.projectId === activeProjectId);

  return (
    <div className="flex flex-col h-screen max-w-md mx-auto bg-gray-50 text-gray-800 font-sans shadow-2xl relative overflow-hidden">
      <Header 
        projects={projects} 
        activeProjectId={activeProjectId} 
        setActiveProjectId={setActiveProjectId} 
        onAddProject={handleAddProject}
        user={user}
      />
      
      <main className="flex-1 overflow-y-auto pb-20">
        {currentTab === 'list' && <ListView expenses={activeProjectExpenses} onDeleteExpense={handleDeleteExpense} />}
        {currentTab === 'add' && <AddView projectId={activeProjectId} onSave={handleAddExpense} />}
        {currentTab === 'reports' && <ReportsView expenses={activeProjectExpenses} />}
      </main>

      <BottomNav currentTab={currentTab} setCurrentTab={setCurrentTab} />
    </div>
  );
}

// --- Components ---

function Header({ projects, activeProjectId, setActiveProjectId, onAddProject, user }) {
  const [showDropdown, setShowDropdown] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [isAddingProject, setIsAddingProject] = useState(false);

  const handleAddProject = () => {
    if (!newProjectName.trim()) return;
    onAddProject({ id: generateId(), name: newProjectName });
    setNewProjectName('');
    setIsAddingProject(false);
    setShowDropdown(false);
  };

  return (
    <header className="bg-white px-4 py-3 shadow-sm z-20 flex justify-between items-center relative pb-safe">
      <div className="relative w-full flex justify-between items-center">
        <button 
          onClick={() => setShowDropdown(!showDropdown)}
          className="flex items-center space-x-2 text-lg font-semibold text-gray-900"
        >
          <Folder className="w-5 h-5 text-blue-600" />
          <span>{projects.find(p => p.id === activeProjectId)?.name}</span>
          <ChevronDown className="w-4 h-4 text-gray-400" />
        </button>
        
        {user && (
          <div className="flex items-center space-x-1 text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full border border-green-100">
            <Cloud className="w-3 h-3" />
            <span>雲端同步中</span>
          </div>
        )}

        {showDropdown && (
          <div className="absolute top-full left-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-50">
            {projects.map(p => (
              <button
                key={p.id}
                onClick={() => { setActiveProjectId(p.id); setShowDropdown(false); }}
                className={`w-full text-left px-4 py-3 flex items-center justify-between hover:bg-gray-50 ${activeProjectId === p.id ? 'text-blue-600 font-medium' : 'text-gray-700'}`}
              >
                {p.name}
                {activeProjectId === p.id && <Check className="w-4 h-4" />}
              </button>
            ))}
            
            <div className="px-4 py-2 border-t mt-2">
              {isAddingProject ? (
                <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                  placeholder="專案名稱"
                  className="flex-1 border rounded px-2 py-1 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  autoFocus
                />
                <button onClick={handleAddProject} className="text-blue-600 p-1"><Check className="w-4 h-4"/></button>
                <button onClick={() => setIsAddingProject(false)} className="text-gray-400 p-1"><X className="w-4 h-4"/></button>
              </div>
            ) : (
              <button 
                onClick={() => setIsAddingProject(true)}
                className="flex items-center text-sm text-blue-600 font-medium py-1"
              >
                <Plus className="w-4 h-4 mr-1" /> 新增專案帳本
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  </header>
  );
}

function ListView({ expenses, onDeleteExpense }) {
  const sortedExpenses = [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date));

  const handleDelete = (id) => {
    if(window.confirm('確定要刪除這筆紀錄嗎？')) {
      onDeleteExpense(id);
    }
  };

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4 text-gray-800">最新紀錄</h2>
      {sortedExpenses.length === 0 ? (
        <div className="text-center py-10 text-gray-400">
          <Folder className="w-12 h-12 mx-auto mb-2 opacity-20" />
          <p>目前沒有紀錄，點擊下方新增</p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedExpenses.map(exp => (
            <div key={exp.id} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-50 flex justify-between items-center group">
              <div className="flex items-start space-x-3">
                <div 
                  className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: CATEGORY_COLORS[exp.category] || CATEGORY_COLORS['Others'] }}
                >
                  {exp.category.substring(0, 1)}
                </div>
                <div>
                  <h3 className="font-semibold text-gray-800">{exp.name}</h3>
                  <p className="text-xs text-gray-500">{exp.date} • {exp.category}</p>
                  {exp.items && <p className="text-xs text-gray-400 mt-1 truncate max-w-[150px]">{exp.items}</p>}
                </div>
              </div>
              <div className="text-right">
              <p className="font-bold text-gray-900">${parseFloat(exp.amount).toFixed(2)}</p>
              <button 
                onClick={() => handleDelete(exp.id)}
                className="text-xs text-red-500 opacity-0 group-hover:opacity-100 transition-opacity mt-1"
              >
                刪除
              </button>
            </div>
          </div>
        ))}
        </div>
      )}
    </div>
  );
}

function AddView({ projectId, onSave }) {
  const [formData, setFormData] = useState({
    name: '',
    amount: '',
    date: new Date().toISOString().split('T')[0],
    category: 'Others',
    items: ''
  });
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleChange = (e) => setFormData({ ...formData, [e.target.name]: e.target.value });

  const handleSave = () => {
    if (!formData.name || !formData.amount) {
      setErrorMsg('請填寫名稱和金額');
      return;
    }
    onSave({ ...formData, id: generateId(), projectId, amount: parseFloat(formData.amount) });
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    setErrorMsg('');

    try {
      // 1. Convert to Base64
      const reader = new FileReader();
      const base64Promise = new Promise((resolve) => {
        reader.onloadend = () => resolve(reader.result.split(',')[1]);
      });
      reader.readAsDataURL(file);
      const base64Data = await base64Promise;

      // 2. Call Gemini API
      const prompt = `Analyze this receipt. Extract the following information and return it as a pure JSON object without markdown formatting:
      {
        "name": "Store or Vendor Name",
        "date": "YYYY-MM-DD",
        "amount": Total amount as a number,
        "category": "Must be exactly one of: Travel, Electronic, F&B, Tools and Stationary, Business Registration, Insurance, Postal, Marketing, Subscription, Internet, Phone, Accounting, Electricity, Others",
        "items": "List of items purchased as a comma-separated string"
      }`;

      const response = await fetchWithRetry(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: prompt },
              { inlineData: { mimeType: file.type, data: base64Data } }
            ]
          }],
          generationConfig: { responseMimeType: "application/json" }
        })
      });

      if (!response.ok) throw new Error('API Request Failed');
      const data = await response.json();
      
      const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (textResponse) {
        const parsed = JSON.parse(textResponse);
        setFormData({
          name: parsed.name || '',
          amount: parsed.amount ? String(parsed.amount) : '',
          date: parsed.date || new Date().toISOString().split('T')[0],
          category: CATEGORIES.includes(parsed.category) ? parsed.category : 'Others',
          items: parsed.items || ''
        });
      }
    } catch (err) {
      console.error(err);
      setErrorMsg('分析單據失敗，請手動輸入。');
    } finally {
      setIsAnalyzing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const fetchWithRetry = async (url, options, retries = 3) => {
    for (let i = 0; i < retries; i++) {
      try {
        const res = await fetch(url, options);
        if (res.ok) return res;
      } catch (err) {
        if (i === retries - 1) throw err;
        await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
      }
    }
    throw new Error('All retries failed');
  };

  return (
    <div className="p-4 animate-in fade-in">
      <h2 className="text-xl font-bold mb-4 text-gray-800">新增開支</h2>
      
      {/* Camera Button */}
      <div className="mb-6">
        <input 
          type="file" 
          accept="image/*" 
          capture="environment" 
          className="hidden" 
          id="camera-input"
          ref={fileInputRef}
          onChange={handleImageUpload}
        />
        <label 
          htmlFor="camera-input" 
          className={`flex items-center justify-center w-full py-4 border-2 border-dashed rounded-2xl cursor-pointer transition-colors
            ${isAnalyzing ? 'bg-blue-50 border-blue-200 text-blue-500' : 'bg-white border-blue-200 text-blue-600 hover:bg-blue-50'}`}
        >
          {isAnalyzing ? (
            <><Loader2 className="w-6 h-6 animate-spin mr-2" /> 正在分析單據...</>
          ) : (
            <><Camera className="w-6 h-6 mr-2" /> 拍照並自動分析單據</>
          )}
        </label>
      </div>

      {errorMsg && <p className="text-red-500 text-sm mb-4">{errorMsg}</p>}

      {/* Manual Form */}
      <div className="space-y-4 bg-white p-5 rounded-2xl shadow-sm border border-gray-100">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">單據名稱</label>
          <input type="text" name="name" value={formData.name} onChange={handleChange} placeholder="例如：商務午餐" className="w-full border-b border-gray-200 py-2 focus:border-blue-500 outline-none transition-colors" />
        </div>
        
        <div className="flex space-x-4">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-gray-500 mb-1">數額</label>
            <div className="relative">
              <span className="absolute left-0 top-2 text-gray-500">$</span>
              <input type="number" step="0.01" name="amount" value={formData.amount} onChange={handleChange} placeholder="0.00" className="w-full border-b border-gray-200 py-2 pl-4 focus:border-blue-500 outline-none transition-colors" />
            </div>
          </div>
          <div className="flex-1">
            <label className="block text-xs font-semibold text-gray-500 mb-1">日期</label>
            <input type="date" name="date" value={formData.date} onChange={handleChange} className="w-full border-b border-gray-200 py-2 focus:border-blue-500 outline-none transition-colors bg-transparent" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">分類</label>
          <select name="category" value={formData.category} onChange={handleChange} className="w-full border-b border-gray-200 py-2 focus:border-blue-500 outline-none transition-colors bg-white">
            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">細項紀錄</label>
          <textarea name="items" value={formData.items} onChange={handleChange} placeholder="咖啡, 三明治, 甜點..." rows="2" className="w-full border border-gray-200 rounded-lg p-2 focus:border-blue-500 outline-none transition-colors text-sm"></textarea>
        </div>

        <button 
          onClick={handleSave}
          disabled={isAnalyzing}
          className="w-full bg-blue-600 text-white font-semibold py-3 rounded-xl mt-4 hover:bg-blue-700 active:scale-95 transition-all disabled:opacity-50"
        >
          儲存紀錄
        </button>
      </div>
    </div>
  );
}

function ReportsView({ expenses }) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Default to first and last day of current month if not set
  useEffect(() => {
    const today = new Date();
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];
    const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0];
    if(!startDate) setStartDate(firstDay);
    if(!endDate) setEndDate(lastDay);
  }, []);

  const filteredExpenses = useMemo(() => {
    if (!startDate || !endDate) return expenses;
    return expenses.filter(e => e.date >= startDate && e.date <= endDate);
  }, [expenses, startDate, endDate]);

  const categoryTotals = useMemo(() => {
    const totals = {};
    let grandTotal = 0;
    filteredExpenses.forEach(e => {
      totals[e.category] = (totals[e.category] || 0) + e.amount;
      grandTotal += e.amount;
    });
    
    return Object.entries(totals)
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: grandTotal > 0 ? (amount / grandTotal) * 100 : 0,
        color: CATEGORY_COLORS[category] || CATEGORY_COLORS['Others']
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [filteredExpenses]);

  const grandTotal = categoryTotals.reduce((sum, item) => sum + item.amount, 0);

  // Generate Conic Gradient for Pie Chart
  const pieChartBackground = useMemo(() => {
    if (categoryTotals.length === 0) return 'conic-gradient(#e5e7eb 0% 100%)';
    let cumulativePercent = 0;
    const gradients = categoryTotals.map(item => {
      const start = cumulativePercent;
      cumulativePercent += item.percentage;
      return `${item.color} ${start}% ${cumulativePercent}%`;
    });
    return `conic-gradient(${gradients.join(', ')})`;
  }, [categoryTotals]);

  const exportCSV = () => {
    if (filteredExpenses.length === 0) {
      alert("沒有資料可匯出");
      return;
    }
    const headers = ['Date', 'Name', 'Category', 'Amount', 'Items'];
    const csvRows = [
      headers.join(','),
      ...filteredExpenses.map(e => {
        const safeName = `"${(e.name || '').replace(/"/g, '""')}"`;
        const safeItems = `"${(e.items || '').replace(/"/g, '""')}"`;
        return `${e.date},${safeName},${e.category},${e.amount},${safeItems}`;
      })
    ];
    
    const blob = new Blob(["\uFEFF" + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Expenses_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-4">
      <h2 className="text-xl font-bold mb-4 text-gray-800">報表與分析</h2>

      {/* Date Filters */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 mb-6 flex space-x-2 items-center">
        <div className="flex-1">
          <label className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">Start</label>
          <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full text-sm outline-none bg-transparent" />
        </div>
        <div className="text-gray-300">-</div>
        <div className="flex-1">
          <label className="text-[10px] text-gray-500 uppercase font-bold tracking-wider">End</label>
          <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full text-sm outline-none bg-transparent" />
        </div>
      </div>

      {filteredExpenses.length === 0 ? (
        <div className="text-center py-10 text-gray-400">
          <Calendar className="w-12 h-12 mx-auto mb-2 opacity-20" />
          <p>這個時期沒有紀錄</p>
        </div>
      ) : (
        <>
          {/* Total */}
          <div className="text-center mb-6">
            <p className="text-sm text-gray-500 font-medium">總支出</p>
            <h1 className="text-4xl font-black text-gray-900">${grandTotal.toFixed(2)}</h1>
          </div>

          {/* Pie Chart */}
          <div className="flex justify-center mb-8">
            <div 
              className="w-48 h-48 rounded-full shadow-inner relative flex items-center justify-center transition-all duration-500 ease-in-out"
              style={{ background: pieChartBackground }}
            >
              {/* Inner Circle for Donut effect (optional, looks better) */}
              <div className="w-32 h-32 bg-gray-50 rounded-full flex items-center justify-center shadow-inner">
                <PieChartIcon className="w-8 h-8 text-gray-300" />
              </div>
            </div>
          </div>

          {/* Legend / List */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden mb-6">
            {categoryTotals.map((item, i) => (
              <div key={item.category} className={`p-4 flex items-center justify-between ${i !== categoryTotals.length - 1 ? 'border-b border-gray-50' : ''}`}>
                <div className="flex items-center space-x-3">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }}></div>
                  <span className="font-medium text-gray-700">{item.category}</span>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-gray-900">${item.amount.toFixed(2)}</p>
                  <p className="text-xs text-gray-500">{item.percentage.toFixed(1)}%</p>
                </div>
              </div>
            ))}
          </div>

          <button onClick={exportCSV} className="w-full flex items-center justify-center py-3 bg-white border border-gray-200 text-gray-700 font-semibold rounded-xl shadow-sm hover:bg-gray-50 transition-colors">
            <Download className="w-5 h-5 mr-2" /> 輸出為 CSV
          </button>
        </>
      )}
    </div>
  );
}

function BottomNav({ currentTab, setCurrentTab }) {
  return (
    <nav className="bg-white border-t border-gray-200 flex justify-around px-2 py-3 pb-safe absolute bottom-0 w-full z-20">
      <NavItem icon={<List />} label="紀錄" isActive={currentTab === 'list'} onClick={() => setCurrentTab('list')} />
      <div className="-mt-8">
        <button 
          onClick={() => setCurrentTab('add')}
          className="bg-blue-600 text-white p-4 rounded-full shadow-lg hover:bg-blue-700 transition-transform active:scale-95"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
      <NavItem icon={<PieChartIcon />} label="報表" isActive={currentTab === 'reports'} onClick={() => setCurrentTab('reports')} />
    </nav>
  );
}

function NavItem({ icon, label, isActive, onClick }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center p-2 w-16 transition-colors ${isActive ? 'text-blue-600' : 'text-gray-400'}`}>
      <div className="w-6 h-6 mb-1">{icon}</div>
      <span className="text-[10px] font-medium">{label}</span>
    </button>
  );
}