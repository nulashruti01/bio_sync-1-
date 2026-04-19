import { useState, useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, query, orderBy, limit, onSnapshot, serverTimestamp, getDocFromServer, where } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { useAuthState } from 'react-firebase-hooks/auth';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { 
  Activity, 
  Moon, 
  Footprints, 
  Brain, 
  Mic, 
  History, 
  ChevronRight, 
  LogOut, 
  Zap,
  RefreshCw,
  Code,
  Terminal,
  Cpu,
  Layers,
  Utensils,
  Target,
  Plus,
  Trash2,
  X,
  Dna,
  ShieldAlert,
  BookOpen,
  MessageSquare,
  Stethoscope,
  User as UserIcon,
  ShieldCheck,
  Database,
  Send,
  Users,
  ShoppingCart,
  ShoppingBag,
  ExternalLink,
  ChevronDown
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  GoogleGenAI, 
  Type, 
  GenerateContentParameters, 
  FunctionDeclaration 
} from "@google/genai";

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

// Initialize Gemini
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface HealthLog {
  id: string;
  date: string;
  timestamp: any;
  sleepScore: number;
  sleepDurationHours: number;
  hrv: number;
  steps: number;
}

interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'doctor';
  doctorId?: string; // For users
  doctorName?: string; // For manual doctor entry
  recommendationSource?: 'AI' | 'Dataset' | 'Doctor';
  createdAt: any;
  dietaryType: 'Vegetarian' | 'Non-Vegetarian' | 'Both';
  allergies: string[];
  moodExclusions: string[];
  hrvTarget: number;
  stepsTarget: number;
}

interface MedicalRecommendation {
  id: string;
  doctorId: string;
  doctorName?: string;
  patientId: string;
  content: string;
  recommendedFoods: string[];
  timestamp: any;
}

const PYTHON_SYLLABUS = [
  {
    unit: '01',
    title: 'Introduction to Python',
    desc: 'Python Features & History, Installation and IDEs (VS Code, PyCharm, Jupyter), Variables and data types, Operators (Arithmetic, Relational, Logical, Assignment)',
    hrs: 3
  },
  {
    unit: '02',
    title: 'Control Structures',
    desc: 'Conditional statements: if, if-else, elif, Loops: while, for, break, continue, pass, Loop control with range(), enumerate(), and zip',
    hrs: 3
  },
  {
    unit: '03',
    title: 'Data Structures',
    desc: 'Lists, Tuples, Sets, and Dictionaries, List and Dictionary Comprehensions, Common operations and methods, Nesting of data structures',
    hrs: 4
  },
  {
    unit: '04',
    title: 'Strings and Functions',
    desc: 'String operations and methods, String formatting (f-strings, format()), Defining and calling functions, Arguments, return values, Default, keyword, and variable-length arguments, Lambda functions',
    hrs: 4
  },
  {
    unit: '05',
    title: 'Object-Oriented Programming (OOP)',
    desc: 'Classes and objects, __init__ constructor, Inheritance and method overriding, Encapsulation and polymorphism',
    hrs: 3
  }
];

interface FoodItem {
  id: string;
  name: string;
  category: string;
  reason: string;
}

export default function App() {
  const [user, loading] = useAuthState(auth);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [logs, setLogs] = useState<HealthLog[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeModule, setActiveModule] = useState<'BIO' | 'DIET' | 'GOAL' | 'TREND' | 'PYTHON' | 'DOCTOR' | 'REC'>('BIO');
  const [isBooting, setIsBooting] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [metabolicInsight, setMetabolicInsight] = useState<string | null>(null);
  const [isGeneratingInsight, setIsGeneratingInsight] = useState(false);
  const [isGeneratingTargets, setIsGeneratingTargets] = useState(false);
  const [recipeSynthesis, setRecipeSynthesis] = useState<Record<string, string>>({});
  
  // Food Suggestions
  const [suggestedFoods, setSuggestedFoods] = useState<FoodItem[]>([]);
  const [shoppingCartOpen, setShoppingCartOpen] = useState<string | null>(null);
  
  // Doctor/Patient related state
  const [availableDoctors, setAvailableDoctors] = useState<UserProfile[]>([]);
  const [patients, setPatients] = useState<UserProfile[]>([]);
  const [activePatient, setActivePatient] = useState<UserProfile | null>(null);
  const [patientLogs, setPatientLogs] = useState<HealthLog[]>([]);
  const [recommendations, setRecommendations] = useState<MedicalRecommendation[]>([]);
  const [doctorRecommendation, setDoctorRecommendation] = useState("");
  const [doctorFoodInput, setDoctorFoodInput] = useState("");
  const [doctorFoodList, setDoctorFoodList] = useState<string[]>([]);
  const [newMoodExclusion, setNewMoodExclusion] = useState("");

  // Chat/Vocal Link State
  const [messages, setMessages] = useState<any[]>([
    { role: 'ai', text: 'Neural link established. I am Bio-Sync AI. Configure your Biometrics and Dietary Preferences, then describe your physical state to receive a precision nutritional protocol.' }
  ]);
  const [vocalInput, setVocalInput] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [newAllergy, setNewAllergy] = useState("");
  const [pendingRole, setPendingRole] = useState<'user' | 'doctor' | null>(null);
  const [doctorSearch, setDoctorSearch] = useState("");
  const [showDoctorDropdown, setShowDoctorDropdown] = useState(false);

  useEffect(() => {
    if (!user || !profile) return;

    // Users fetch doctors
    if (profile.role === 'user') {
      const q = query(collection(db, 'users'), where('role', '==', 'doctor'));
      onSnapshot(q, (snap) => {
        setAvailableDoctors(snap.docs.map(doc => ({ ...doc.data() } as UserProfile)));
      });

      // Users fetch their recommendations
      const rq = query(collection(db, 'recommendations'), where('patientId', '==', user.uid));
      onSnapshot(rq, (snap) => {
        setRecommendations(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as MedicalRecommendation)));
      });
    }

    // Doctors fetch their patients
    if (profile.role === 'doctor') {
      const q = query(collection(db, 'users'), where('doctorId', '==', user.uid));
      onSnapshot(q, (snap) => {
        setPatients(snap.docs.map(doc => ({ ...doc.data() } as UserProfile)));
      });

      // Doctors fetch recommendations they sent
      const rq = query(collection(db, 'recommendations'), where('doctorId', '==', user.uid));
      onSnapshot(rq, (snap) => {
        setRecommendations(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as MedicalRecommendation)));
      });
    }
  }, [user, profile?.role]);

  // Fetch active patient's logs when a doctor selects a patient
  useEffect(() => {
    if (!activePatient) return;
    const q = query(collection(db, 'users', activePatient.uid, 'logs'), orderBy('date', 'desc'), limit(14));
    onSnapshot(q, (snap) => {
      setPatientLogs(snap.docs.map(doc => ({ ...doc.data() } as HealthLog)).reverse());
    });
  }, [activePatient]);

  useEffect(() => {
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (err) {
        console.error("Connection failed", err);
      } finally {
        setTimeout(() => setIsBooting(false), 2000);
      }
    };
    testConnection();
  }, []);

  useEffect(() => {
    if (!user) return;
    
    const unsubscribeProfile = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (snap.exists()) {
        setProfile({ ...snap.data() } as UserProfile);
      }
    });

    const q = query(
      collection(db, 'users', user.uid, 'logs'),
      orderBy('date', 'desc'),
      limit(14)
    );
    const unsubscribeLogs = onSnapshot(q, (snapshot) => {
      const logsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as HealthLog[];
      const reversed = logsData.reverse();
      setLogs(reversed);
      if (reversed.length >= 3 && profile?.role === 'user') {
        generateMetabolicInsight(reversed);
      }
    });

    return () => {
      unsubscribeProfile();
      unsubscribeLogs();
    };
  }, [user]);

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return;
    await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
  };

  const generateMetabolicInsight = async (healthLogs: HealthLog[]) => {
    if (!user || healthLogs.length === 0 || isGeneratingInsight) return;
    setIsGeneratingInsight(true);
    try {
      const prompt = `Perform a high-density physiological metabolic analysis based on the following 14-day log history. 
      User Profile: ${JSON.stringify(profile)}
      Data History: ${JSON.stringify(healthLogs)}
      
      Task: 
      1. Identify the 'Neural Status' (one word: OPTIMIZED, STABILIZING, or CRITICAL).
      2. Provide a 2-sentence technical metabolic summary focusing on HRV and Sleep trends.
      3. Suggest one primary bio-optimization goal for the next 48 hours.
      
      Format your response exactly like this:
      STATUS: [STATUS]
      SUMMARY: [SUMMARY]
      GOAL: [GOAL]`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      setMetabolicInsight(response.text);
    } catch (err) {
      console.error("Metabolic link failure:", err);
    } finally {
      setIsGeneratingInsight(false);
    }
  };

  const synthesizeRecipe = async (foodName: string, foodId: string) => {
    if (recipeSynthesis[foodId]) return;
    
    try {
      const prompt = `Generate a high-performance clinical recipe for ${foodName}.
      User Profile: ${JSON.stringify(profile)}
      Constraint: High metabolic efficiency, 15-minute preparation.
      Output Format: Markdown with specific biological benefits for each ingredient.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      setRecipeSynthesis(prev => ({ ...prev, [foodId]: response.text }));
    } catch (err) {
      console.error("Recipe synthesis failure:", err);
    }
  };

  const generateSmartTargets = async () => {
    if (!user || isGeneratingTargets) return;
    setIsGeneratingTargets(true);
    try {
      const prompt = `Based on the following biometrics profile and averages, suggest optimal HRV, Sleep, and Steps targets.
      Profile: ${JSON.stringify(profile)}
      Averages: ${JSON.stringify(averages)}
      Output Format: JSON string matching { hrvTarget: number, sleepTarget: number, stepsTarget: number }`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      const cleanJson = response.text.match(/\{[\s\S]*\}/)?.[0];
      if (cleanJson) {
        const targets = JSON.parse(cleanJson);
        updateProfile(targets);
      }
    } catch (err) {
      console.error("Target synthesis failure:", err);
    } finally {
      setIsGeneratingTargets(false);
    }
  };

  const handleLogin = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err.code !== 'auth/cancelled-popup-request') {
        console.error("Link failed:", err);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRoleLogin = async (role: 'user' | 'doctor') => {
    if (isLoggingIn) return;
    setPendingRole(role);
    sessionStorage.setItem('pendingRole', role);
    await handleLogin();
  };

  useEffect(() => {
    const storedRole = sessionStorage.getItem('pendingRole') as 'user' | 'doctor' | null;
    const roleToUse = pendingRole || storedRole;

    if (user && !profile && !loading && roleToUse) {
      handleManualSync(roleToUse);
      setPendingRole(null);
      sessionStorage.removeItem('pendingRole');
    }
  }, [user, profile, loading, pendingRole]);

  const handleManualSync = async (selectedRole: 'user' | 'doctor' = 'user') => {
    if (!user) return;
    setIsSyncing(true);
    const today = new Date().toISOString().split('T')[0];
    const newLog = {
      date: today,
      timestamp: serverTimestamp(),
      sleepScore: Math.floor(Math.random() * 20) + 75,
      sleepDurationHours: (Math.random() * 2) + 7,
      hrv: Math.floor(Math.random() * 20) + 45,
      steps: Math.floor(Math.random() * 3000) + 7000,
    };
    try {
      if (!profile) {
        await setDoc(doc(db, 'users', user.uid), {
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          role: selectedRole,
          recommendationSource: 'AI',
          createdAt: serverTimestamp(),
          dietaryType: 'Both',
          allergies: [],
          moodExclusions: [],
          hrvTarget: 50,
          stepsTarget: 10000
        });
      }
      await setDoc(doc(db, 'users', user.uid, 'logs', today), newLog);
    } catch (err) {
      console.error("Sync failed:", err);
    } finally {
      setTimeout(() => setIsSyncing(false), 1000);
    }
  };

  const publishRecommendation = async () => {
    if (!user || !activePatient || !doctorRecommendation) return;
    try {
      const recId = doc(collection(db, 'recommendations')).id;
      await setDoc(doc(db, 'recommendations', recId), {
        id: recId,
        doctorId: user.uid,
        doctorName: profile?.displayName || user.displayName,
        patientId: activePatient.uid,
        content: doctorRecommendation,
        recommendedFoods: doctorFoodList,
        timestamp: serverTimestamp()
      });
      setDoctorRecommendation("");
      setDoctorFoodList([]);
    } catch (err) {
      console.error("Failed to publish recommendation:", err);
    }
  };

  const handleSendMessage = async () => {
    if (!vocalInput.trim() || isAnalyzing) return;
    
    const userMsg = { role: 'user', text: vocalInput };
    setMessages(prev => [...prev, userMsg]);
    setVocalInput("");
    setIsAnalyzing(true);

    try {
      const recentData = logs.slice(-3);
      const isDataset = profile?.recommendationSource === 'Dataset';
      const isDoctor = profile?.recommendationSource === 'Doctor';

      const prompt = `Bio-Sync AI Assistant analysis. 
      Protocol Mode: ${isDataset ? 'STANDARD MEDICAL DATASET' : isDoctor ? 'DOCTOR-ASSISTED' : 'NEURAL AI SYNTHESIS'}
      User Profile: ${JSON.stringify(profile)}
      Dietary Exclusions: ${profile?.moodExclusions?.join(', ')}
      Allergies: ${profile?.allergies?.join(', ')}
      Recent Data: ${JSON.stringify(recentData)}
      Latest Doctor Rec: ${JSON.stringify(recommendations[0] || 'None')}
      
      User Message: "${vocalInput}"
      
      Task: Provide a high-density physiological analysis and dietary protocol. 
      - If Mode is Dataset, use conservative, evidence-based medical guidelines.
      - If Mode is Doctor-Assisted, harmonize your advice with the Doctor's latest recommendation.
      - If Mode is Neural AI, be more exploratory with metabolic optimization.
      - Respect all Mood Exclusions (User specifically doesn't want these today).
      - Respect all Allergies.
      - Maintain a technical, clinical, yet encouraging tone.
      
      IMPORTANT: If you suggest specific foods, provide a systematic reply with a Markdown Table:
      | Protocol Item | Category | Physiological Reason |
      | :--- | :--- | :--- |
      | Spinach | Greens | High Magnesium for HRV |

      Then, at the end of your response, include a JSON block in this format:
      AUTO_SUGGEST: {"items": [{"name": "Blueberries", "category": "Antioxidant", "reason": "High HRV support"}]}
      Only include the json if you actually suggest items.`;
      
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
      });

      const text = response.text;
      
      // Extract suggestions
      const jsonMatch = text.match(/AUTO_SUGGEST:\s*({.*})/);
      let extractedItems: FoodItem[] = [];
      if (jsonMatch) {
         try {
           const data = JSON.parse(jsonMatch[1]);
           if (data.items) {
             extractedItems = data.items.map((it: any) => ({
                id: Math.random().toString(36).substr(2, 9),
                ...it
             }));
             setSuggestedFoods(extractedItems);
           }
         } catch(e) {
           console.error("Failed to parse suggestions", e);
         }
      }

      setMessages(prev => [...prev, { 
        role: 'ai', 
        text, 
        suggestedFoods: extractedItems 
      }]);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'ai', text: 'Synthesis error. Neural link unstable.' }]);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const averages = useMemo(() => {
    if (logs.length === 0) return { sleep: 0, hrv: 0, steps: 0 };
    return {
      sleep: Math.round(logs.reduce((acc, l) => acc + l.sleepScore, 0) / logs.length),
      hrv: Math.round(logs.reduce((acc, l) => acc + l.hrv, 0) / logs.length),
      steps: Math.round(logs.reduce((acc, l) => acc + l.steps, 0) / logs.length),
    };
  }, [logs]);

  if (isBooting) {
    return (
      <div className="min-h-screen bg-[#0A0B0D] flex items-center justify-center font-mono text-[#00F5FF]">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 border-t-2 border-b-2 border-[#00F5FF] rounded-full animate-spin shadow-[0_0_15px_rgba(0,245,255,0.3)]" />
          <motion.p animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 2 }} className="tracking-[0.4em] uppercase text-xs">
            Establishing Neural Handshake...
          </motion.p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0A0B0D] text-slate-300 font-sans selection:bg-[#00F5FF]/30">
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#00F5FF]/10 rounded-full blur-[150px] opacity-20" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[#00F5FF]/10 rounded-full blur-[150px] opacity-20" />
      </div>

      <nav className="relative z-20 border-b border-white/5 bg-black/40 backdrop-blur-xl px-6 py-4">
        <div className="max-w-[1600px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00F5FF] to-[#0055FF] flex items-center justify-center shadow-[0_0_20px_rgba(0,245,255,0.4)]">
              <Dna className="w-5 h-5 text-black" />
            </div>
            <div>
              <span className="font-mono font-bold tracking-tighter text-xl text-white block leading-none">BIO-SYNC AI</span>
              <span className="text-[10px] font-mono text-[#00F5FF] uppercase tracking-[0.2em] opacity-80">• NEURAL FEED LIVE</span>
            </div>
          </div>
          
          {user ? (
            <div className="flex items-center gap-6">
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10">
                <div className="w-2 h-2 rounded-full bg-[#00F5FF] animate-pulse" />
                <span className="text-[10px] font-mono uppercase tracking-widest text-[#00F5FF]">Status: Synced</span>
              </div>
              <button onClick={() => signOut(auth)} className="flex items-center gap-2 group">
                <div className="text-right hidden sm:block">
                  <p className="text-[10px] uppercase font-mono tracking-widest text-slate-500">Neural identity</p>
                  <p className="text-sm font-medium text-white group-hover:text-[#00F5FF] transition-colors">{user.displayName}</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-[#00F5FF]/10 transition-colors">
                  <LogOut className="w-5 h-5 text-slate-400 group-hover:text-[#00F5FF]" />
                </div>
              </button>
            </div>
          ) : !loading && (
            <div className="flex items-center gap-3">
              <button 
                onClick={() => handleRoleLogin('user')} 
                disabled={isLoggingIn}
                className="px-4 py-2 bg-white/5 border border-[#00F5FF]/30 text-[#00F5FF] rounded-xl font-bold text-[10px] uppercase tracking-widest hover:bg-[#00F5FF]/10 transition-all hidden sm:block disabled:opacity-50 disabled:cursor-wait"
              >
                {isLoggingIn && pendingRole === 'user' ? 'SYNCING...' : 'Patient Access'}
              </button>
              <button 
                onClick={() => handleRoleLogin('doctor')} 
                disabled={isLoggingIn}
                className="px-4 py-2 bg-white/5 border border-white/20 text-slate-500 rounded-xl font-bold text-[10px] uppercase tracking-widest hover:border-white/50 hover:text-white transition-all hidden sm:block disabled:opacity-50 disabled:cursor-wait"
              >
                {isLoggingIn && pendingRole === 'doctor' ? 'SYNCING...' : 'Doctor Access'}
              </button>
            </div>
          )}
        </div>
      </nav>

      <main className="relative z-10 max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-8 p-6 lg:p-10 h-[calc(100vh-80px)] overflow-hidden">
        
        {/* Left Panel: Identity & Stats */}
        <aside className="space-y-8 overflow-y-auto pr-2 custom-scrollbar lg:h-full">
          {!user ? (
            <div className="bg-white/5 border border-white/10 rounded-[40px] p-10 text-center space-y-6">
              <Cpu className="w-12 h-12 text-[#00F5FF] mx-auto opacity-50" />
              <h2 className="text-2xl font-bold text-white italic">HANDSHAKE REQUIRED</h2>
              <p className="text-sm text-slate-500 font-mono italic leading-relaxed">Neural biometric transmission cannot initiate without a secure identity bridge.</p>
              <div className="grid grid-cols-1 gap-3">
                <button 
                  onClick={() => handleRoleLogin('user')}
                  disabled={isLoggingIn}
                  className="w-full py-4 bg-[#00F5FF]/10 border border-[#00F5FF]/30 text-[#00F5FF] font-bold rounded-2xl hover:bg-[#00F5FF]/20 transition-all uppercase tracking-widest text-[10px] flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-wait"
                >
                  <UserIcon className="w-4 h-4" /> {isLoggingIn && pendingRole === 'user' ? 'Initializing...' : 'Patient Entrance'}
                </button>
                <button 
                  onClick={() => handleRoleLogin('doctor')}
                  disabled={isLoggingIn}
                  className="w-full py-4 bg-white/5 border border-white/10 text-slate-400 font-bold rounded-2xl hover:border-[#00F5FF]/50 hover:text-white transition-all uppercase tracking-widest text-[10px] flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-wait"
                >
                  <Stethoscope className="w-4 h-4" /> {isLoggingIn && pendingRole === 'doctor' ? 'Initializing...' : 'Doctor Terminal'}
                </button>
              </div>
            </div>
          ) : !profile ? (
            <div className="bg-white/5 border border-white/10 rounded-[40px] p-10 text-center space-y-8">
              <ShieldCheck className="w-12 h-12 text-[#00F5FF] mx-auto" />
              <div className="space-y-2">
                <h2 className="text-2xl font-bold text-white italic">SELECT ROLE</h2>
                <p className="text-xs text-slate-500 font-mono tracking-widest uppercase">Select your operational identity</p>
              </div>
              <div className="space-y-4">
                <button 
                  onClick={() => handleManualSync('user')}
                  className="w-full py-6 flex items-center justify-between px-8 bg-white/5 border border-white/10 rounded-2xl hover:border-[#00F5FF]/50 transition-all group"
                >
                  <div className="text-left">
                    <p className="font-bold text-white italic">USER</p>
                    <p className="text-[10px] text-slate-500 uppercase font-mono italic">Biological Synthesis</p>
                  </div>
                  <UserIcon className="w-6 h-6 text-slate-500 group-hover:text-[#00F5FF]" />
                </button>
                <button 
                  onClick={() => handleManualSync('doctor')}
                  className="w-full py-6 flex items-center justify-between px-8 bg-white/5 border border-white/10 rounded-2xl hover:border-[#00F5FF]/50 transition-all group"
                >
                  <div className="text-left">
                    <p className="font-bold text-white italic">DOCTOR</p>
                    <p className="text-[10px] text-slate-500 uppercase font-mono italic">Medical Oversight</p>
                  </div>
                  <Stethoscope className="w-6 h-6 text-slate-500 group-hover:text-[#00F5FF]" />
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="bg-white/5 border border-white/10 rounded-[32px] p-6 group hover:border-[#00F5FF]/30 transition-all cursor-default">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#00F5FF]/20 to-[#0055FF]/20 flex items-center justify-center border border-[#00F5FF]/30">
                      <span className="text-xl font-bold text-[#00F5FF]">{user.displayName?.[0]}</span>
                    </div>
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-500 mb-1 leading-none italic">{profile.role === 'doctor' ? 'Clinical Identity' : 'Neural Identity'}</p>
                      <h3 className="text-lg font-bold text-white leading-none italic">{user.displayName}</h3>
                      {profile.doctorName && (
                        <div className="flex items-center gap-1.5 mt-2">
                          <Stethoscope className="w-3 h-3 text-[#00F5FF]" />
                          <p className="text-[9px] font-mono text-[#00F5FF] uppercase tracking-widest truncate max-w-[150px]">Link: {profile.doctorName}</p>
                        </div>
                      )}
                    </div>
                  </div>
                  <LogOut className="w-5 h-5 text-slate-600 cursor-pointer hover:text-red-400" onClick={() => signOut(auth)} />
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 rounded-[32px] p-2 flex flex-wrap gap-1">
                <ModuleTab active={activeModule === 'BIO'} onClick={() => setActiveModule('BIO')} icon={<Activity className="w-4 h-4" />} label="BIO" />
                <ModuleTab active={activeModule === 'DIET'} onClick={() => setActiveModule('DIET')} icon={<Utensils className="w-4 h-4" />} label="DIET" />
                {profile.role === 'doctor' && (
                  <ModuleTab active={activeModule === 'REC'} onClick={() => setActiveModule('REC')} icon={<Stethoscope className="w-4 h-4" />} label="REC" />
                )}
                {profile.role === 'doctor' && (
                  <ModuleTab active={activeModule === 'DOCTOR'} onClick={() => setActiveModule('DOCTOR')} icon={<Users className="w-4 h-4" />} label="DR" />
                )}
                <ModuleTab active={activeModule === 'GOAL'} onClick={() => setActiveModule('GOAL')} icon={<Target className="w-4 h-4" />} label="GOAL" />
                <ModuleTab active={activeModule === 'TREND'} onClick={() => setActiveModule('TREND')} icon={<History className="w-4 h-4" />} label="TREND" />
                <ModuleTab active={activeModule === 'PYTHON'} onClick={() => setActiveModule('PYTHON')} icon={<Code className="w-4 h-4" />} label="PY" />
              </div>

              <div className="space-y-4">
                <h4 className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] px-4 font-bold border-l-2 border-[#00F5FF]/30">BIometric snapshot</h4>
                <SidebarStat 
                  label="Sleep Score" 
                  value={averages.sleep} 
                  target={85} 
                  unit="" 
                  icon={<Moon className="w-4 h-4" />} 
                  trend={averages.sleep >= 85 ? 'OPTIMAL' : `${averages.sleep - 85}% OF GOAL`}
                />
                <SidebarStat 
                  label="Sleep Duration" 
                  value={7.2} 
                  target={profile?.hrvTarget || 50} 
                  unit="hrs" 
                  icon={<Moon className="w-4 h-4" />} 
                />
                <SidebarStat 
                  label="HRV" 
                  value={averages.hrv} 
                  target={profile?.hrvTarget || 50} 
                  unit="ms" 
                  icon={<Activity className="w-4 h-4" />} 
                />
                <SidebarStat 
                  label="Daily Steps" 
                  value={averages.steps} 
                  target={profile?.stepsTarget || 10000} 
                  unit="" 
                  icon={<Footprints className="w-4 h-4" />} 
                />
              </div>

              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center group cursor-pointer hover:bg-[#00F5FF]/5 transition-all" onClick={() => handleManualSync()}>
                <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-[#00F5FF] group-hover:animate-pulse">Synthesis engine active</span>
              </div>
            </>
          )}
        </aside>

        {/* Right Panel: Content Area */}
        <section className="bg-white/5 border border-white/10 rounded-[40px] flex flex-col overflow-hidden backdrop-blur-md relative">
          <div className="p-8 border-b border-white/5 flex items-center justify-between bg-black/20">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center text-[#00F5FF] border border-white/10">
                {activeModule === 'BIO' && <Brain className="w-6 h-6" />}
                {activeModule === 'DIET' && <Utensils className="w-6 h-6" />}
                {activeModule === 'GOAL' && <Target className="w-6 h-6" />}
                {activeModule === 'TREND' && <History className="w-6 h-6" />}
                {activeModule === 'PYTHON' && <Code className="w-6 h-6" />}
                  {activeModule === 'REC' && <Stethoscope className="w-6 h-6" />}
              </div>
              <div>
                <h2 className="text-xl font-bold text-white italic tracking-tight">
                  {activeModule === 'BIO' && 'Bio-Sync AI'}
                  {activeModule === 'DIET' && 'Dietary Protocol'}
                  {activeModule === 'REC' && 'Recommendation Protocol'}
                  {activeModule === 'GOAL' && 'Neural Targets'}
                  {activeModule === 'TREND' && 'Historical Synthesis'}
                  {activeModule === 'PYTHON' && 'Neural Synthesis Academy'}
                </h2>
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#00F5FF] animate-pulse" />
                  <p className="text-[10px] font-mono uppercase tracking-widest text-slate-500">• Processing neural inputs</p>
                </div>
              </div>
            </div>
            
            {activeModule === 'TREND' && (
              <button 
                onClick={() => handleManualSync()}
                disabled={isSyncing}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-[10px] font-mono uppercase tracking-widest hover:bg-white/10 transition-all"
              >
                <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
                Resync
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
            <AnimatePresence mode="wait">
              {activeModule === 'BIO' && (
                <motion.div key="bio" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-6 h-full flex flex-col">
                  <div className="flex-1 space-y-6">
                    {messages.map((msg, i) => (
                      <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[90%] rounded-[24px] px-6 py-4 text-sm leading-relaxed ${
                          msg.role === 'user' 
                            ? 'bg-gradient-to-br from-[#00F5FF] to-[#0055FF] text-black font-semibold shadow-lg shadow-[#00F5FF]/10' 
                            : 'bg-white/5 border border-white/10 text-slate-200 backdrop-blur-md'
                        }`}>
                          <div className="prose prose-invert prose-sm max-w-none">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {msg.text.split('AUTO_SUGGEST:')[0]}
                            </ReactMarkdown>
                          </div>

                          {msg.suggestedFoods && msg.suggestedFoods.length > 0 && (
                            <div className="mt-8 pt-6 border-t border-white/10 space-y-6">
                              <h4 className="text-[10px] font-mono text-slate-400 uppercase tracking-[0.3em] font-bold">Targeted Nutritional Fixes</h4>
                              <div className="grid grid-cols-1 gap-4">
                                {msg.suggestedFoods.map((item: any) => (
                                  <div key={item.id} className="bg-black/60 border border-white/5 rounded-[32px] p-6 transition-all hover:border-[#00F5FF]/20 relative overflow-hidden group">
                                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                      <div className="flex items-center gap-4">
                                        <div className="w-12 h-12 rounded-2xl bg-[#00F5FF]/10 flex items-center justify-center border border-[#00F5FF]/20 text-[#00F5FF]">
                                           <Utensils className="w-6 h-6" />
                                        </div>
                                        <div>
                                          <h5 className="font-bold text-[#00F5FF] uppercase tracking-tighter text-lg">{item.name}</h5>
                                          <p className="text-xs text-slate-400 italic leading-snug max-w-[200px]">{item.reason}</p>
                                        </div>
                                      </div>
                                      <div className="w-full sm:w-auto flex flex-col gap-2">
                                         <ShoppingDropdown 
                                            item={item.name} 
                                            isOpen={shoppingCartOpen === item.id} 
                                            onToggle={() => setShoppingCartOpen(shoppingCartOpen === item.id ? null : item.id)} 
                                         />
                                         <button
                                           onClick={() => synthesizeRecipe(item.name, item.id)}
                                           className="w-full px-4 py-2 bg-[#A855F7]/10 border border-[#A855F7]/20 rounded-xl text-[10px] font-mono text-[#A855F7] hover:bg-[#A855F7]/20 transition-all font-bold flex items-center justify-center gap-2"
                                         >
                                           <Cpu className="w-3 h-3" />
                                           {recipeSynthesis[item.id] ? 'PROTOCOL SYNTIIESIZED' : 'SYNTIIESIZE PROTOCOL'}
                                         </button>
                                      </div>
                                    </div>
                                    <div className="mt-4 flex flex-wrap gap-2">
                                      <span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-[#00F5FF]/5 border border-[#00F5FF]/10 text-[#00F5FF] uppercase font-bold tracking-widest">{item.category}</span>
                                      <span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-[#A855F7]/5 border border-[#A855F7]/10 text-[#A855F7] uppercase font-bold tracking-widest">NEURAL PICK</span>
                                      <span className="text-[8px] font-mono px-2 py-0.5 rounded-full bg-green-500/5 border border-green-500/10 text-green-400 uppercase font-bold tracking-widest">EVOCATIVE SOURCE</span>
                                    </div>

                                    <AnimatePresence>
                                      {recipeSynthesis[item.id] && (
                                        <motion.div 
                                          initial={{ height: 0, opacity: 0 }}
                                          animate={{ height: 'auto', opacity: 1 }}
                                          exit={{ height: 0, opacity: 0 }}
                                          className="mt-6 pt-6 border-t border-white/5 overflow-hidden"
                                        >
                                          <div className="prose prose-invert prose-xs max-w-none bg-black/40 rounded-2xl p-6 border border-white/5">
                                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                              {recipeSynthesis[item.id]}
                                            </ReactMarkdown>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                    {isAnalyzing && (
                      <div className="flex justify-start">
                        <div className="flex gap-1.5 p-4 bg-white/5 rounded-2xl">
                          <div className="w-1.5 h-1.5 bg-[#00F5FF] rounded-full animate-bounce [animation-delay:-0.3s]" />
                          <div className="w-1.5 h-1.5 bg-[#00F5FF] rounded-full animate-bounce [animation-delay:-0.15s]" />
                          <div className="w-1.5 h-1.5 bg-[#00F5FF] rounded-full animate-bounce" />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="pt-6 relative">
                    <input 
                      value={vocalInput}
                      onChange={(e) => setVocalInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                      placeholder="Type a physiological query..."
                      className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 pr-14 text-sm focus:outline-none focus:border-[#00F5FF]/50 transition-all italic font-serif"
                    />
                    <button 
                      onClick={handleSendMessage}
                      disabled={!vocalInput || isAnalyzing}
                      className="absolute right-4 top-[calc(50%+3px)] -translate-y-1/2 p-2 text-[#00F5FF] opacity-50 hover:opacity-100 transition-all disabled:opacity-20"
                    >
                      <ChevronRight className="w-6 h-6" />
                    </button>
                  </div>
                </motion.div>
              )}

              {activeModule === 'REC' && (
                <motion.div key="rec" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-8">
                  {profile?.role === 'user' ? (
                    <>
                      <section className="bg-black/40 border border-white/10 rounded-[40px] p-8 space-y-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 rounded-2xl bg-[#00F5FF]/10 flex items-center justify-center text-[#00F5FF]">
                             <UserIcon className="w-6 h-6" />
                          </div>
                          <div>
                            <h3 className="text-lg font-bold text-white italic">Linked Clinical Authority</h3>
                            <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Authorized for physiological oversight</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <div className="space-y-2 relative">
                             <label className="text-[10px] font-mono text-slate-500 uppercase tracking-widest ml-1">Establish Clinical Link</label>
                             <div className="relative">
                               <input 
                                  value={doctorSearch || profile.doctorName || ""} 
                                  onChange={(e) => {
                                    setDoctorSearch(e.target.value);
                                    setShowDoctorDropdown(true);
                                  }}
                                  onFocus={() => setShowDoctorDropdown(true)}
                                  placeholder="Enter MD name or search network..."
                                  className="w-full bg-white/5 border border-white/10 rounded-2xl px-6 py-4 text-sm text-white focus:outline-none focus:border-[#00F5FF]/50"
                               />
                               <div className="absolute right-4 top-1/2 -translate-y-1/2 flex items-center gap-2">
                                  {profile.doctorId && <ShieldCheck className="w-4 h-4 text-[#00F5FF]" />}
                                  <ChevronDown className="w-4 h-4 text-slate-500" />
                               </div>
                             </div>

                             <AnimatePresence>
                               {showDoctorDropdown && (
                                 <motion.div 
                                   initial={{ opacity: 0, y: -10 }}
                                   animate={{ opacity: 1, y: 0 }}
                                   exit={{ opacity: 0, y: -10 }}
                                   className="absolute z-50 w-full mt-2 bg-[#1A1B1E] border border-white/10 rounded-2xl shadow-2xl overflow-hidden max-h-60 overflow-y-auto custom-scrollbar"
                                 >
                                   <div className="p-2 space-y-1">
                                     <p className="px-3 py-2 text-[8px] font-mono text-slate-500 uppercase tracking-widest border-b border-white/5">Neural Network Suggestions</p>
                                     {availableDoctors
                                       .filter(dr => dr.displayName.toLowerCase().includes(doctorSearch.toLowerCase()))
                                       .map(dr => (
                                         <button
                                           key={dr.uid}
                                           onClick={() => {
                                             updateProfile({ doctorId: dr.uid, doctorName: dr.displayName });
                                             setDoctorSearch("");
                                             setShowDoctorDropdown(false);
                                           }}
                                           className="w-full text-left px-4 py-3 rounded-xl hover:bg-[#00F5FF]/10 hover:text-[#00F5FF] transition-all flex items-center justify-between group"
                                         >
                                           <div className="flex items-center gap-3">
                                              <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-[10px] font-bold">MD</div>
                                              <div>
                                                <p className="text-xs font-bold">{dr.displayName}</p>
                                                <p className="text-[9px] text-slate-500 font-mono italic">{dr.email}</p>
                                              </div>
                                           </div>
                                           <ExternalLink className="w-3 h-3 opacity-0 group-hover:opacity-100 transition-opacity" />
                                         </button>
                                       ))}
                                     
                                     {doctorSearch && (
                                       <button
                                         onClick={() => {
                                           updateProfile({ doctorId: "", doctorName: doctorSearch });
                                           setDoctorSearch("");
                                           setShowDoctorDropdown(false);
                                         }}
                                         className="w-full text-left px-4 py-3 rounded-xl border border-dashed border-[#00F5FF]/30 text-[#00F5FF] hover:bg-[#00F5FF]/10 transition-all flex items-center gap-3"
                                       >
                                         <Plus className="w-4 h-4" />
                                         <div>
                                           <p className="text-xs font-bold">Neural Override: {doctorSearch}</p>
                                           <p className="text-[9px] text-[#00F5FF]/70 font-mono italic">Manual Clinical Entry</p>
                                         </div>
                                       </button>
                                     )}
                                   </div>
                                 </motion.div>
                               )}
                             </AnimatePresence>
                           </div>

                           <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center justify-between">
                             <div>
                               <p className="text-[9px] font-mono text-slate-500 uppercase">Handshake ID</p>
                               <p className="text-sm font-bold text-[#00F5FF] italic truncate max-w-[120px]">
                                 {profile.doctorId || (profile.doctorName ? 'CUSTOM_MD' : 'UNASSIGNED')}
                               </p>
                             </div>
                             <div className="flex items-center gap-2">
                               {profile.doctorName && (
                                 <button 
                                   onClick={() => updateProfile({ doctorId: "", doctorName: "" })}
                                   className="p-2 hover:bg-red-400/10 text-slate-600 hover:text-red-400 rounded-lg transition-all"
                                 >
                                   <Trash2 className="w-4 h-4" />
                                 </button>
                               )}
                               <ShieldCheck className={`w-6 h-6 ${(profile.doctorId || profile.doctorName) ? 'text-[#00F5FF]' : 'text-slate-700'}`} />
                             </div>
                           </div>
                        </div>
                      </section>

                      <section className="space-y-6">
                        <h3 className="text-[10px] font-mono text-slate-500 uppercase tracking-[0.3em] flex items-center gap-2 px-4">
                          <div className="w-1 h-3 rounded-full bg-[#00F5FF]" />
                          Latest Clinical Directives
                        </h3>
                        
                        <div className="space-y-4">
                          {recommendations.length > 0 ? (
                            recommendations.sort((a,b) => b.timestamp?.seconds - a.timestamp?.seconds).map(rec => (
                              <div key={rec.id} className="bg-white/5 border border-white/10 rounded-[32px] p-8 space-y-4 hover:border-[#00F5FF]/30 transition-all group">
                                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                                  <div className="flex items-center gap-3">
                                     <Stethoscope className="w-4 h-4 text-[#00F5FF]" />
                                     <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest">Directive {new Date(rec.timestamp?.seconds * 1000).toLocaleDateString()}</span>
                                  </div>
                                  <span className="text-[10px] font-mono text-[#00F5FF] bg-[#00F5FF]/10 px-2 py-0.5 rounded-full uppercase font-bold tracking-widest animate-pulse">Live</span>
                                </div>
                                <p className="text-slate-300 leading-relaxed italic text-lg font-serif">"{rec.content}"</p>
                                
                                {rec.recommendedFoods && rec.recommendedFoods.length > 0 && (
                                  <div className="bg-black/40 rounded-2xl p-4 space-y-3">
                                    <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">Prescribed Biological Fuel:</p>
                                    <div className="flex flex-wrap gap-2">
                                      {rec.recommendedFoods.map((food, idx) => (
                                        <div key={idx} className="flex items-center gap-2 px-3 py-1 bg-[#00F5FF]/10 border border-[#00F5FF]/20 rounded-full text-[10px] text-[#00F5FF] font-bold italic">
                                          <Utensils className="w-3 h-3" />
                                          {food}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                                <div className="flex items-center gap-2 pt-4">
                                  <div className="w-2 h-2 rounded-full bg-[#00F5FF]" />
                                  <p className="text-[9px] font-mono text-slate-500 uppercase tracking-widest">
                                    Verified by Clinical Authority: {rec.doctorName || `ID ${rec.doctorId.slice(0,8)}`}
                                  </p>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="bg-white/5 border border-white/10 border-dashed rounded-[40px] p-20 text-center space-y-4">
                               <Stethoscope className="w-12 h-12 text-slate-700 mx-auto" />
                               <p className="text-slate-500 italic font-mono uppercase tracking-[0.2em] text-[10px]">Awaiting physician synchronization</p>
                            </div>
                          )}
                        </div>
                      </section>
                    </>
                  ) : (
                    <div className="bg-black/40 border border-white/10 rounded-[40px] p-20 text-center space-y-6">
                      <Stethoscope className="w-16 h-16 text-[#00F5FF] mx-auto animate-pulse" />
                      <div>
                        <h3 className="text-2xl font-bold text-white tracking-tighter italic">Clinical Command Mode</h3>
                        <p className="text-slate-500 font-mono text-[10px] uppercase tracking-widest mt-2 max-w-md mx-auto">
                          As a verified Clinical Authority, use the Doctor Terminal tab to manage patient rosters and initialize protocols.
                        </p>
                      </div>
                      <button 
                        onClick={() => setActiveModule('DOCTOR')}
                        className="px-8 py-4 bg-[#00F5FF] text-black font-bold rounded-2xl hover:scale-105 transition-all text-sm uppercase tracking-widest"
                      >
                        Launch Doctor Terminal
                      </button>
                    </div>
                  )}
                </motion.div>
              )}

              {activeModule === 'DIET' && (
                <motion.div key="diet" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="space-y-12">
                  <section className="space-y-6">
                    <div className="space-y-1">
                      <h3 className="text-xs font-mono text-slate-500 uppercase tracking-[0.3em] flex items-center gap-2">
                        <div className="w-1 h-3 rounded-full bg-[#00F5FF]" />
                        Biological Fuel Source
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <DietCard 
                        active={profile?.dietaryType === 'Vegetarian'} 
                        label="Vegetarian" 
                        sub="Plant-based precision" 
                        icon={<Dna className="w-5 h-5" />} 
                        onClick={() => updateProfile({ dietaryType: 'Vegetarian' })}
                      />
                      <DietCard 
                        active={profile?.dietaryType === 'Non-Vegetarian'} 
                        label="Non-Vegetarian" 
                        sub="Omnivore protocol" 
                        icon={<Activity className="w-5 h-5" />} 
                        onClick={() => updateProfile({ dietaryType: 'Non-Vegetarian' })}
                      />
                      <DietCard 
                        active={profile?.dietaryType === 'Both'} 
                        label="Both" 
                        sub="Hybrid synthesis" 
                        icon={<Zap className="w-5 h-5" />} 
                        onClick={() => updateProfile({ dietaryType: 'Both' })}
                      />
                    </div>
                  </section>

                  <section className="space-y-6">
                    <div className="space-y-1">
                      <h3 className="text-xs font-mono text-slate-500 uppercase tracking-[0.3em] flex items-center gap-2">
                        <div className="w-1 h-3 rounded-full bg-orange-500" />
                        Mood-Based Exclusion Matrix
                      </h3>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-[32px] p-8 space-y-6">
                      <div className="flex gap-4">
                        <input 
                          value={newMoodExclusion}
                          onChange={(e) => setNewMoodExclusion(e.target.value)}
                          placeholder="Log mood aversion (e.g. no oily, no sweet)..."
                          className="flex-1 bg-black/40 border border-white/10 rounded-2xl px-6 py-4 text-sm focus:outline-none focus:border-[#00F5FF]/50"
                        />
                        <button 
                          onClick={() => {
                            if (!newMoodExclusion) return;
                            updateProfile({ moodExclusions: [...(profile?.moodExclusions || []), newMoodExclusion] });
                            setNewMoodExclusion("");
                          }}
                          className="p-4 bg-orange-500 text-black rounded-2xl shadow-lg shadow-orange-500/20 hover:scale-105 transition-transform"
                        >
                          <Plus className="w-6 h-6" />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(profile?.moodExclusions || []).map((m, i) => (
                          <div key={i} className="flex items-center gap-2 bg-orange-500/10 text-orange-400 border border-orange-500/30 px-4 py-2 rounded-xl text-xs font-mono group">
                            {m}
                            <Trash2 className="w-3.5 h-3.5 opacity-50 hover:opacity-100 cursor-pointer" onClick={() => updateProfile({ moodExclusions: profile?.moodExclusions.filter((_, idx) => idx !== i) })}/>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>

                  <section className="space-y-6">
                    <div className="space-y-1">
                      <h3 className="text-xs font-mono text-slate-500 uppercase tracking-[0.3em] flex items-center gap-2">
                        <div className="w-1 h-3 rounded-full bg-[#00F5FF]" />
                        Neural Shopping Synthesis
                      </h3>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-[32px] overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-white/5 border-b border-white/10">
                            <th className="px-6 py-4 text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold">Protocol Item</th>
                            <th className="px-6 py-4 text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold hidden md:table-cell">Biological Reason</th>
                            <th className="px-6 py-4 text-[10px] font-mono text-slate-500 uppercase tracking-widest font-bold text-right">Procurement</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {suggestedFoods.map((item) => (
                            <tr key={item.id} className="hover:bg-white/[0.02] transition-colors group">
                              <td className="px-6 py-6">
                                <div className="flex items-center gap-4">
                                  <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-[#00F5FF]">
                                    <ShoppingBag className="w-5 h-5" />
                                  </div>
                                  <div>
                                    <p className="font-bold text-white italic">{item.name}</p>
                                    <span className="text-[9px] font-mono text-[#00F5FF] uppercase tracking-widest px-2 py-0.5 bg-[#00F5FF]/10 rounded-full">{item.category}</span>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-6 hidden md:table-cell">
                                <p className="text-xs text-slate-500 italic leading-relaxed max-w-xs">{item.reason}</p>
                              </td>
                              <td className="px-6 py-6 text-right">
                                <ShoppingDropdown 
                                  item={item.name} 
                                  isOpen={shoppingCartOpen === item.id} 
                                  onToggle={() => setShoppingCartOpen(shoppingCartOpen === item.id ? null : item.id)} 
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {suggestedFoods.length === 0 && (
                        <div className="text-center py-20 opacity-30 italic font-mono uppercase tracking-[0.2em] text-[10px] border-t border-white/5">
                          Awaiting biological extraction for procurement suggestions
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="space-y-6">
                    <div className="space-y-1">
                      <h3 className="text-xs font-mono text-slate-500 uppercase tracking-[0.3em] flex items-center gap-2">
                        <div className="w-1 h-3 rounded-full bg-[#00F5FF]" />
                        Recommendation Protocol
                      </h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <DietCard 
                        active={profile?.recommendationSource === 'AI'} 
                        label="AI Synthesis" 
                        sub="Neural intelligence analysis" 
                        icon={<Brain className="w-5 h-5" />} 
                        onClick={() => updateProfile({ recommendationSource: 'AI' })}
                      />
                      <DietCard 
                        active={profile?.recommendationSource === 'Dataset'} 
                        label="Standard Dataset" 
                        sub="Global medical protocols" 
                        icon={<Database className="w-5 h-5" />} 
                        onClick={() => updateProfile({ recommendationSource: 'Dataset' })}
                      />
                      <DietCard 
                        active={profile?.recommendationSource === 'Doctor'} 
                        label="Trusted Doctor" 
                        sub="Personal medical oversight" 
                        icon={<Stethoscope className="w-5 h-5" />} 
                        onClick={() => updateProfile({ recommendationSource: 'Doctor' })}
                      />
                    </div>
                    
                    {profile?.recommendationSource === 'Doctor' && profile.role === 'doctor' && (
                      <div className="bg-white/5 border border-white/10 rounded-[32px] p-8 space-y-6">
                         <div className="flex items-center justify-between">
                            <h4 className="text-sm font-mono text-slate-300 uppercase tracking-widest">Active Clinical Protocol</h4>
                         </div>
                         <div className="bg-black/40 border border-[#00F5FF]/10 p-6 rounded-3xl space-y-4">
                           <p className="text-xs text-slate-400 italic leading-relaxed">
                            {profile.doctorId ? 'Biological data is currently synchronized with your clinical authority. Your nutritional protocol is being managed through the Recommendation Cluster.' : 'Clinical synchronization is currently inactive. Please connect with an authorized physician in the Recommendation Hub.'}
                           </p>
                           <button 
                             onClick={() => setActiveModule('REC')}
                             className="w-full py-4 bg-[#00F5FF]/10 border border-[#00F5FF]/20 text-[#00F5FF] text-[10px] font-mono font-bold uppercase tracking-widest rounded-2xl hover:bg-[#00F5FF]/20 transition-all font-sans"
                           >
                             Access Recommendation Hub
                           </button>
                         </div>
                      </div>
                    )}
                  </section>

                  <section className="space-y-6">
                    <div className="space-y-1">
                      <h3 className="text-xs font-mono text-slate-500 uppercase tracking-[0.3em] flex items-center gap-2">
                        <div className="w-1 h-3 rounded-full bg-orange-500" />
                        Neural Rejection Matrix (Allergies)
                      </h3>
                    </div>
                    <div className="bg-white/5 border border-white/10 rounded-[32px] p-8 space-y-6 relative overflow-hidden">
                      <div className="flex gap-4">
                        <input 
                          value={newAllergy}
                          onChange={(e) => setNewAllergy(e.target.value)}
                          placeholder="Log allergy signature (e.g. Soy, Shellfish)..."
                          className="flex-1 bg-black/40 border border-white/10 rounded-2xl px-6 py-4 text-sm focus:outline-none focus:border-[#00F5FF]/50"
                        />
                        <button 
                          onClick={() => {
                            if (!newAllergy) return;
                            updateProfile({ allergies: [...(profile?.allergies || []), newAllergy] });
                            setNewAllergy("");
                          }}
                          className="p-4 bg-[#22C55E] text-black rounded-2xl shadow-lg shadow-[#22C55E]/20 hover:scale-105 transition-transform"
                        >
                          <Plus className="w-6 h-6" />
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(profile?.allergies || []).length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-8 w-full gap-4 text-slate-500 italic opacity-40">
                             <ShieldAlert className="w-8 h-8" />
                             <span className="text-xs font-mono uppercase tracking-widest">No physiological triggers logged</span>
                          </div>
                        ) : (
                          profile?.allergies.map((a, i) => (
                            <div key={i} className="flex items-center gap-2 bg-[#00F5FF]/10 text-[#00F5FF] border border-[#00F5FF]/30 px-4 py-2 rounded-xl text-xs font-mono group">
                              {a}
                              <Trash2 
                                className="w-3.5 h-3.5 text-[#00F5FF]/50 hover:text-red-400 cursor-pointer transition-colors" 
                                onClick={() => updateProfile({ allergies: profile?.allergies.filter((_, idx) => idx !== i) })}
                              />
                            </div>
                          ))
                        )}
                      </div>

                      <div className="mt-8 bg-[#00F5FF]/5 border border-[#00F5FF]/10 rounded-2xl p-6 flex gap-4 items-start">
                        <div className="w-10 h-10 rounded-xl bg-[#00F5FF]/20 flex items-center justify-center flex-shrink-0">
                          <Activity className="w-5 h-5 text-[#00F5FF]" />
                        </div>
                        <div>
                          <p className="text-[10px] font-mono text-[#00F5FF] uppercase tracking-widest mb-1 font-bold">Biometric Analysis</p>
                          <p className="text-xs text-slate-500 leading-relaxed uppercase font-bold tracking-tighter">Engine will exclude all triggers identified in the rejection matrix from nutritional protocols.</p>
                        </div>
                      </div>
                    </div>
                  </section>
                </motion.div>
              )}

              {activeModule === 'GOAL' && (
                <motion.div key="goal" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-8">
                  <div className="bg-gradient-to-br from-[#00F5FF]/5 to-[#A855F7]/5 border border-white/10 rounded-[32px] p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#00F5FF]/10 flex items-center justify-center">
                        <Zap className="w-6 h-6 text-[#00F5FF]" />
                      </div>
                      <div>
                        <h4 className="text-lg font-bold text-white tracking-tighter">AI-OPTIMIZED CALIBRATION</h4>
                        <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Self-Adjusting Neural Targets</p>
                      </div>
                    </div>
                    <button
                      onClick={generateSmartTargets}
                      disabled={isGeneratingTargets}
                      className="w-full sm:w-auto px-8 py-4 bg-[#00F5FF] text-black font-bold text-xs font-mono uppercase tracking-widest rounded-2xl shadow-lg shadow-[#00F5FF]/20 hover:scale-105 transition-all flex items-center justify-center gap-3"
                    >
                      {isGeneratingTargets ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                      Synchronize Smart Targets
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    <GoalControl 
                      label="HRV TARGET" 
                      sub="COGNITIVE READINESS" 
                      value={profile?.hrvTarget || 50} 
                      current={averages.hrv}
                      min={20} 
                      max={120} 
                      unit="ms"
                      onChange={(v) => updateProfile({ hrvTarget: v })} 
                    />
                    <GoalControl 
                      label="DAILY STEPS" 
                      sub="KINETIC OUTPUT" 
                      value={profile?.stepsTarget || 10000} 
                      current={averages.steps}
                      min={2000} 
                      max={20000} 
                      unit=""
                      onChange={(v) => updateProfile({ stepsTarget: v })} 
                    />
                  </div>

                  <div className="bg-white/5 border border-white/10 rounded-[32px] p-8 space-y-6">
                    <div className="flex gap-4 items-start">
                      <div className="w-12 h-12 rounded-2xl bg-[#00F5FF]/10 flex items-center justify-center flex-shrink-0">
                        <Zap className="w-6 h-6 text-[#00F5FF]" />
                      </div>
                      <div className="space-y-3">
                        <h4 className="text-lg font-bold text-white italic tracking-tighter uppercase leading-tight">Neural targets are dynamic. Bio-Sync AI adjusts its physiological analysis based on your stated performance levels. Reach your targets to unlock optimized longevity signals.</h4>
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeModule === 'TREND' && (
                <motion.div key="trend" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-8">
                  {metabolicInsight && profile?.role === 'user' && (
                    <div className="bg-gradient-to-br from-[#A855F7]/10 to-[#00F5FF]/10 border border-white/10 rounded-[40px] p-8 relative overflow-hidden group">
                      <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:opacity-20 transition-opacity">
                         <Brain className="w-24 h-24 text-[#00F5FF]" />
                      </div>
                      <div className="relative z-10 space-y-6">
                        <div className="flex items-center gap-3">
                           <div className="px-3 py-1 bg-[#00F5FF]/20 border border-[#00F5FF]/30 rounded-full">
                             <span className="text-[10px] font-mono text-[#00F5FF] uppercase font-bold tracking-[0.2em]">Smart Metabolic Summary</span>
                           </div>
                           {isGeneratingInsight && <RefreshCw className="w-3 h-3 text-[#00F5FF] animate-spin" />}
                        </div>
                        
                        <div className="grid grid-cols-1 md:grid-cols-[150px_1fr] gap-8">
                           <div className="space-y-1">
                             <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Neural Status</p>
                             <p className={`text-2xl font-black italic tracking-tighter ${
                               metabolicInsight.includes('OPTIMIZED') ? 'text-green-400' : 
                               metabolicInsight.includes('CRITICAL') ? 'text-red-400' : 'text-[#00F5FF]'
                             }`}>
                               {metabolicInsight.match(/STATUS:\s*(.*)/)?.[1] || 'ANALYZING...'}
                             </p>
                           </div>
                           <div className="space-y-4">
                             <p className="text-slate-300 leading-relaxed font-serif italic text-lg">
                               "{metabolicInsight.match(/SUMMARY:\s*([\s\S]*?)GOAL:/)?.[1]?.trim()}"
                             </p>
                             <div className="flex items-start gap-3 bg-black/40 border border-white/5 rounded-2xl p-4">
                               <Target className="w-5 h-5 text-[#A855F7] mt-1" />
                               <div>
                                 <p className="text-[10px] font-mono text-[#A855F7] uppercase tracking-widest font-bold">48H Bio-Optimization Goal</p>
                                 <p className="text-sm text-slate-400 italic">{metabolicInsight.match(/GOAL:\s*(.*)/)?.[1]}</p>
                               </div>
                             </div>
                           </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="bg-white/5 border border-white/10 rounded-[40px] p-8">
                    <div className="flex items-center justify-between mb-10">
                       <h3 className="text-xl font-bold text-white flex items-center gap-3">
                         <History className="w-6 h-6 text-[#00F5FF]" />
                         Biological Retrospective
                       </h3>
                    </div>
                    <div className="h-[400px] w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={logs}>
                          <defs>
                            <linearGradient id="colorMain" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#00F5FF" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="#00F5FF" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                          <XAxis dataKey="date" stroke="rgba(255,255,255,0.2)" fontSize={10} tickFormatter={(val) => val.split('-').slice(1).join('/')} />
                          <YAxis stroke="rgba(255,255,255,0.2)" fontSize={10} domain={[0, 100]} />
                          <Tooltip contentStyle={{ backgroundColor: '#0A0B0D', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }} itemStyle={{ color: '#00F5FF' }} />
                          <Area type="monotone" dataKey="sleepScore" stroke="#00F5FF" fillOpacity={1} fill="url(#colorMain)" strokeWidth={3} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </motion.div>
              )}

              {activeModule === 'PYTHON' && (
                <motion.div key="python" initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="space-y-8 pb-10">
                  <div className="bg-black/40 border border-white/10 rounded-[40px] p-8">
                    <div className="grid grid-cols-1 gap-4">
                      {PYTHON_SYLLABUS.map((unit, i) => (
                        <div key={i} className="group bg-white/5 border border-white/10 hover:border-[#00F5FF]/40 rounded-3xl p-6 transition-all">
                          <div className="flex items-start justify-between mb-4">
                            <div className="flex items-center gap-4">
                              <div className="w-12 h-12 rounded-2xl bg-black/40 flex items-center justify-center text-xl font-bold font-mono text-[#00F5FF] border border-white/5 shadow-inner">
                                {unit.unit}
                              </div>
                              <div>
                                <h4 className="text-xl font-bold text-white tracking-tight italic">{unit.title}</h4>
                                <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest uppercase">Est. Duration: {unit.hrs} Hours</p>
                              </div>
                            </div>
                            <BookOpen className="w-5 h-5 text-slate-600 group-hover:text-[#00F5FF] transition-colors" />
                          </div>
                          <p className="text-sm text-slate-400 font-mono leading-relaxed border-t border-white/5 pt-4 opacity-80 group-hover:opacity-100">
                             {unit.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeModule === 'DOCTOR' && profile?.role === 'doctor' && (
                <motion.div key="doctor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-8 h-full">
                  <div className="bg-black/40 border border-white/10 rounded-[32px] p-6 space-y-4 overflow-y-auto h-full">
                     <h3 className="text-xs font-mono text-slate-500 uppercase tracking-widest flex items-center gap-2 mb-4">
                       <Users className="w-4 h-4" /> Patient Roster
                     </h3>
                     {patients.map(p => (
                       <button 
                        key={p.uid} 
                        onClick={() => setActivePatient(p)}
                        className={`w-full text-left p-4 rounded-2xl border transition-all ${
                          activePatient?.uid === p.uid ? 'bg-[#00F5FF]/10 border-[#00F5FF]/40' : 'bg-white/5 border-transparent hover:bg-white/10'
                        }`}
                       >
                         <p className="text-sm font-bold text-white">{p.displayName}</p>
                         <p className="text-[10px] text-slate-500 font-mono italic">{p.email}</p>
                       </button>
                     ))}
                     {patients.length === 0 && <p className="text-xs text-slate-600 italic">No linked patients found in neural network.</p>}
                  </div>

                  <div className="space-y-8 overflow-y-auto pr-2 custom-scrollbar">
                    {activePatient ? (
                      <>
                        <div className="bg-white/5 border border-white/10 rounded-[40px] p-8 space-y-6">
                           <div className="flex items-center justify-between">
                             <h3 className="text-xl font-bold text-white italic">Clinical Review: {activePatient.displayName}</h3>
                             <div className="px-3 py-1 bg-[#00F5FF]/10 rounded-full border border-[#00F5FF]/20">
                               <span className="text-[10px] font-mono text-[#00F5FF] uppercase font-bold tracking-widest">{activePatient.dietaryType} Protocol</span>
                             </div>
                           </div>
                           
                           <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                             <div className="bg-black/20 p-4 rounded-2xl border border-white/5">
                               <p className="text-[9px] font-mono text-slate-500 uppercase">Allergies</p>
                               <p className="text-xs text-white truncate">{activePatient.allergies?.join(', ') || 'None'}</p>
                             </div>
                             <div className="bg-black/20 p-4 rounded-2xl border border-white/5">
                               <p className="text-[9px] font-mono text-slate-500 uppercase">Exclusions</p>
                               <p className="text-xs text-white truncate">{activePatient.moodExclusions?.join(', ') || 'None'}</p>
                             </div>
                             <div className="bg-black/20 p-4 rounded-2xl border border-white/5">
                               <p className="text-[9px] font-mono text-slate-500 uppercase">Avg HRV</p>
                               <p className="text-xs text-[#00F5FF] font-bold">
                                 {patientLogs.length > 0 ? Math.round(patientLogs.reduce((acc, l) => acc + l.hrv, 0) / patientLogs.length) : 0}ms
                               </p>
                             </div>
                             <div className="bg-black/20 p-4 rounded-2xl border border-white/5">
                               <p className="text-[9px] font-mono text-slate-500 uppercase">Avg Sleep</p>
                               <p className="text-xs text-[#A855F7] font-bold">
                                 {patientLogs.length > 0 ? Math.round(patientLogs.reduce((acc, l) => acc + l.sleepScore, 0) / patientLogs.length) : 0}
                               </p>
                             </div>
                             <div className="bg-black/20 p-4 rounded-2xl border border-white/5">
                               <p className="text-[9px] font-mono text-slate-500 uppercase">HRV Target</p>
                               <p className="text-xs text-white uppercase">{activePatient.hrvTarget}ms</p>
                             </div>
                             <div className="bg-black/20 p-4 rounded-2xl border border-white/5">
                               <p className="text-[9px] font-mono text-slate-500 uppercase">Steps Target</p>
                               <p className="text-xs text-white uppercase">{activePatient.stepsTarget}</p>
                             </div>
                           </div>
                        </div>

                        <div className="bg-white/5 border border-white/10 rounded-[40px] p-8 shadow-inner">
                           <h4 className="text-xs font-mono text-slate-500 uppercase tracking-widest mb-6">Physiological Trend Analysis</h4>
                           <div className="h-[300px] w-full">
                              <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={patientLogs}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                                  <XAxis dataKey="date" stroke="rgba(255,255,255,0.2)" fontSize={10} tickFormatter={(val) => val.split('-').slice(1).join('/')} />
                                  <YAxis stroke="rgba(255,255,255,0.2)" fontSize={10} />
                                  <Tooltip contentStyle={{ backgroundColor: '#0A0B0D', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }} />
                                  <Area type="monotone" dataKey="hrv" stroke="#00F5FF" fillOpacity={0.1} fill="#00F5FF" strokeWidth={2} />
                                  <Area type="monotone" dataKey="sleepScore" stroke="#A855F7" fillOpacity={0.1} fill="#A855F7" strokeWidth={2} />
                                </AreaChart>
                              </ResponsiveContainer>
                           </div>
                        </div>

                        <div className="bg-white/5 border border-white/10 rounded-[40px] p-8 space-y-6">
                           <h4 className="text-xs font-mono text-slate-500 uppercase tracking-widest">Medical Directive Synthesis</h4>
                           <textarea 
                             value={doctorRecommendation}
                             onChange={(e) => setDoctorRecommendation(e.target.value)}
                             placeholder="Describe necessary biological or dietary protocol adjustments based on neurological trends..."
                             className="w-full h-40 bg-black/40 border border-white/10 rounded-3xl p-6 text-sm text-slate-300 focus:outline-none focus:border-[#00F5FF]/50 transition-all italic"
                           />
                           
                           <div className="space-y-4">
                             <label className="text-[10px] font-mono text-slate-500 uppercase tracking-widest block">Dietary Inclusions (Suggested Biological Fuel)</label>
                             <div className="flex gap-2">
                               <input 
                                 type="text"
                                 value={doctorFoodInput}
                                 onChange={(e) => setDoctorFoodInput(e.target.value)}
                                 placeholder="e.g. Magnesium-rich greens"
                                 className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-2 text-xs focus:outline-none focus:border-[#00F5FF]/50"
                                 onKeyDown={(e) => {
                                   if (e.key === 'Enter' && doctorFoodInput.trim()) {
                                     setDoctorFoodList(prev => [...prev, doctorFoodInput.trim()]);
                                     setDoctorFoodInput("");
                                   }
                                 }}
                               />
                               <button 
                                 onClick={() => {
                                   if (doctorFoodInput.trim()) {
                                     setDoctorFoodList(prev => [...prev, doctorFoodInput.trim()]);
                                     setDoctorFoodInput("");
                                   }
                                 }}
                                 className="px-4 py-2 bg-white/5 border border-white/10 rounded-xl text-xs hover:bg-white/10 transition-all font-bold"
                               >
                                 ADD
                               </button>
                             </div>
                             
                             <div className="flex flex-wrap gap-2 min-h-[40px]">
                               {doctorFoodList.map((food, i) => (
                                 <div key={i} className="flex items-center gap-2 px-3 py-1.5 bg-[#00F5FF]/10 border border-[#00F5FF]/20 rounded-full text-[10px] font-mono text-[#00F5FF]">
                                   {food}
                                   <button onClick={() => setDoctorFoodList(prev => prev.filter((_, idx) => idx !== i))}>
                                     <X className="w-3 h-3 hover:text-white transition-colors" />
                                   </button>
                                 </div>
                               ))}
                               {doctorFoodList.length === 0 && <span className="text-[10px] text-slate-600 italic">No specific fuels suggested.</span>}
                             </div>
                           </div>

                           <button 
                             onClick={publishRecommendation}
                             disabled={!doctorRecommendation}
                             className="w-full py-4 bg-[#00F5FF] text-black font-bold rounded-2xl hover:scale-[1.02] transition-all uppercase tracking-widest text-xs flex items-center justify-center gap-2"
                           >
                             <Send className="w-4 h-4" /> Publish Protocol Update
                           </button>
                        </div>
                      </>
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center text-center space-y-6 bg-black/20 rounded-[40px] border border-dashed border-white/10 p-20">
                        <Users className="w-16 h-16 text-slate-700 mx-auto" />
                        <p className="text-slate-500 italic font-mono uppercase tracking-[0.2em] text-xs">Awaiting patient data synchronization</p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>
      </main>
    </div>
  );
}

function SidebarStat({ label, value, target, unit, icon, trend }: { label: string, value: number, target: number, unit: string, icon: any, trend?: string }) {
  const progress = Math.min((value / target) * 100, 100);
  return (
    <div className="bg-white/5 border border-white/10 rounded-3xl p-5 space-y-4 group hover:bg-white/[0.07] transition-all">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-white/5 flex items-center justify-center text-slate-400 group-hover:text-white transition-colors">
            {icon}
          </div>
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-slate-500 group-hover:text-slate-300 transition-colors font-bold">{label}</span>
        </div>
        <div className="w-1.5 h-1.5 rounded-full bg-orange-500" />
      </div>
      <div className="space-y-4">
        <div className="flex items-end justify-between leading-none">
          <p className="text-3xl font-bold text-white italic tracking-tighter">
            {value} <span className="text-xs font-mono text-slate-500 uppercase">{unit}</span>
          </p>
          <p className="text-[10px] font-mono text-slate-600 uppercase font-bold tracking-widest">Target: {target}</p>
        </div>
        <div className="relative">
          <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
            <motion.div 
               initial={{ width: 0 }} 
               animate={{ width: `${progress}%` }} 
               className="h-full bg-gradient-to-r from-[#00F5FF] to-[#0055FF] shadow-[0_0_10px_rgba(0,245,255,0.4)]" 
            />
          </div>
          {trend && (
             <p className="text-[9px] font-mono text-slate-500 mt-2 uppercase tracking-[0.2em] font-bold">{trend}</p>
          )}
        </div>
      </div>
    </div>
  );
}

function ModuleTab({ active, onClick, icon, label }: { active: boolean, onClick: () => void, icon: any, label: string }) {
  return (
    <button 
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-1.5 py-4 rounded-2xl transition-all ${
        active 
          ? 'bg-[#00F5FF]/10 text-[#00F5FF] shadow-inner border border-[#00F5FF]/20' 
          : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
      }`}
    >
      {icon}
      <span className="text-[9px] font-mono font-bold tracking-[0.2em] uppercase">{label}</span>
    </button>
  );
}

function DietCard({ active, label, sub, icon, onClick }: { active: boolean, label: string, sub: string, icon: any, onClick: () => void }) {
  return (
    <button 
      onClick={onClick}
      className={`relative w-full text-left p-8 rounded-[32px] border transition-all overflow-hidden group ${
        active 
          ? 'bg-[#00F5FF]/10 border-[#00F5FF]/40 shadow-inner' 
          : 'bg-white/5 border-white/10 hover:border-white/20'
      }`}
    >
      <div className="flex items-center gap-6 relative z-10">
        <div className={`w-14 h-14 rounded-2xl flex items-center justify-center border transition-all ${
           active ? 'bg-[#00F5FF] text-black border-[#00F5FF]' : 'bg-white/5 text-slate-500 border-white/10'
        }`}>
          {icon}
        </div>
        <div>
          <h4 className={`text-xl font-bold mb-1 transition-colors ${active ? 'text-white' : 'text-slate-400 group-hover:text-white'}`}>
            {label}
          </h4>
          <p className="text-xs text-slate-500 leading-relaxed italic">{sub}</p>
        </div>
      </div>
      {active && (
        <div className="absolute right-6 top-1/2 -translate-y-1/2">
           <div className="w-2 h-2 rounded-full bg-[#22C55E] shadow-[0_0_10px_#22C55E]" />
        </div>
      )}
    </button>
  );
}

function ShoppingDropdown({ item, isOpen, onToggle }: { item: string, isOpen: boolean, onToggle: () => void }) {
  const platforms = [
    { name: 'Blinkit', color: 'bg-[#FFEB3B]', text: 'text-black', url: `https://blinkit.com/s/?q=${encodeURIComponent(item)}` },
    { name: 'Instamart', color: 'bg-[#FF5200]', text: 'text-white', url: `https://www.swiggy.com/search?query=${encodeURIComponent(item)}` },
    { name: 'Amazon', color: 'bg-[#232F3E]', text: 'text-white', url: `https://www.amazon.in/s?k=${encodeURIComponent(item)}` },
    { name: 'Big Basket', color: 'bg-[#84C225]', text: 'text-white', url: `https://www.bigbasket.com/ps/?q=${encodeURIComponent(item)}` },
    { name: 'Flipkart', color: 'bg-[#2874F0]', text: 'text-white', url: `https://www.flipkart.com/search?q=${encodeURIComponent(item)}` }
  ];

  return (
    <div className="relative inline-block text-left">
      <button 
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        className={`flex items-center gap-2 px-4 py-2 rounded-xl border transition-all text-[10px] font-mono font-bold uppercase tracking-widest ${
          isOpen ? 'bg-[#00F5FF] text-black border-[#00F5FF]' : 'bg-white/5 text-slate-400 border-white/10 hover:bg-white/10'
        }`}
      >
        <ShoppingCart className="w-3 h-3" />
        {isOpen ? 'Close' : 'Add to Cart'}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
            className="absolute right-0 bottom-full mb-2 w-48 bg-[#1A1B1E] border border-white/10 rounded-xl p-2 z-50 shadow-2xl backdrop-blur-xl"
          >
            <p className="px-3 py-2 text-[8px] font-mono text-slate-500 uppercase tracking-widest border-b border-white/5 mb-2">Neural Supply Chain</p>
            <div className="space-y-1">
              {platforms.map(p => (
                <a 
                  key={p.name}
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center justify-between px-3 py-2 rounded-lg text-[10px] font-bold transition-all hover:scale-[1.02] ${p.color} ${p.text}`}
                >
                  {p.name}
                  <ExternalLink className="w-3 h-3 opacity-60" />
                </a>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function GoalControl({ label, sub, value, current, min, max, unit, onChange }: { label: string, sub: string, value: number, current: number, min: number, max: number, unit: string, onChange: (v: number) => void }) {
  const variance = current - value;
  return (
    <div className="bg-white/5 border border-white/10 rounded-[40px] p-8 space-y-8 relative overflow-hidden group hover:border-[#00F5FF]/30 transition-all">
       <div className="space-y-4">
         <div className="flex items-center justify-between">
           <div className="flex items-center gap-3">
             <div className="w-1 h-3 rounded-full bg-[#00F5FF]" />
             <h3 className="text-sm font-mono font-bold text-slate-300 tracking-[0.2em]">{label}</h3>
           </div>
           <span className="text-xs font-mono text-slate-500">{sub}</span>
         </div>
         
         <div className="flex items-end justify-between">
            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-bold text-white italic tracking-tighter">{value}</span>
              <span className="text-xs font-mono text-slate-500 uppercase">{unit}</span>
            </div>
            <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest">Adjust Target</p>
         </div>

         <input 
           type="range" 
           min={min} 
           max={max} 
           value={value} 
           onChange={(e) => onChange(parseInt(e.target.value))}
           className="w-full h-1.5 bg-black/40 rounded-full appearance-none cursor-pointer range-accent-[#00F5FF]"
         />
       </div>

       <div className="bg-black/40 border border-white/5 rounded-3xl p-6 grid grid-cols-2 gap-4">
         <div>
           <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1 italic">Current Status</p>
           <p className="text-2xl font-bold text-[#00F5FF] italic">{current}{unit}</p>
         </div>
         <div>
           <p className="text-[10px] font-mono text-slate-500 uppercase tracking-widest mb-1 italic">Variance</p>
           <p className={`text-2xl font-bold italic ${variance >= 0 ? 'text-[#22C55E]' : 'text-orange-400'}`}>
             {variance >= 0 ? '+' : ''}{variance}{unit}
           </p>
         </div>
       </div>
    </div>
  );
}
