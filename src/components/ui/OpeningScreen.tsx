import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Store,
  Truck,
} from 'lucide-react';
import type { Language, Market, SettlementType } from '../../types';
import type { RegisterInput, SetupAdminInput } from '../../contexts/AuthContext';
import { LankaGoviMark } from './LankaGoviLogo';
import { translatePhrase } from '../../data/uiPhrases';

interface OpeningScreenProps {
  mode: 'loading' | 'signed_out' | 'suspended';
  language: Language;
  tagline: string;
  markets: Market[];
  userLabel?: string;
  needsAdminSetup?: boolean;
  authBusy?: boolean;
  authError?: string | null;
  authNotice?: string | null;
  onClearMessages?: () => void;
  onLanguageChange: (lang: Language) => void;
  onSignIn: (identifier: string, password: string) => Promise<boolean> | void;
  onRegister: (input: RegisterInput) => Promise<boolean> | void;
  onSetupAdmin?: (input: SetupAdminInput) => Promise<boolean> | void;
  onSignOut: () => void;
}

const COPY: Record<
  Language,
  {
    subtitle: string;
    tabSignIn: string;
    tabCreate: string;
    signInTitle: string;
    signInHint: string;
    createTitle: string;
    createHint: string;
    adminSetupTitle: string;
    adminSetupHint: string;
    adminSetupLink: string;
    backToSignIn: string;
    identifierLabel: string;
    identifierPlaceholder: string;
    passwordLabel: string;
    pinPasswordPlaceholder: string;
    signInBtn: string;
    signingIn: string;
    roleLabel: string;
    nameLabel: string;
    mobileLabel: string;
    mobilePlaceholder: string;
    emailLabel: string;
    pinCreateLabel: string;
    pinCreateHint: string;
    marketLabel: string;
    areaLabel: string;
    businessLabel: string;
    stallLabel: string;
    termsLabel: string;
    createBtn: string;
    creatingAccount: string;
    adminSetupBtn: string;
    settingUpAdmin: string;
    adminNote: string;
    replayHint: string;
    flowLine: string;
    roles: Record<'collector' | 'trader', { title: string; desc: string }>;
  }
> = {
  en: {
    subtitle:
      'Sri Lankan vegetable and fruit trading workspace — built for village collectors, wholesale traders, and markets.',
    tabSignIn: 'Sign in',
    tabCreate: 'Create account',
    signInTitle: 'Welcome back',
    signInHint: 'Sign in with your mobile number and PIN/password. No email or Google account needed.',
    createTitle: 'Create your account',
    createHint: 'Register once using your mobile number and a PIN or password.',
    adminSetupTitle: 'First-time Admin setup',
    adminSetupHint: 'Create the single administrator account for LankaGovi. This setup closes permanently once claimed.',
    adminSetupLink: 'First-time Admin setup',
    backToSignIn: 'Back to sign in',
    identifierLabel: 'Mobile number or email',
    identifierPlaceholder: '077 123 4567',
    passwordLabel: 'PIN / Password',
    pinPasswordPlaceholder: 'Enter PIN or password',
    signInBtn: 'Sign in',
    signingIn: 'Signing in…',
    roleLabel: 'Account role',
    nameLabel: 'Full name',
    mobileLabel: 'Mobile number',
    mobilePlaceholder: '077 123 4567',
    emailLabel: 'Admin email',
    pinCreateLabel: 'Create PIN / Password',
    pinCreateHint: 'At least 4 digits or characters',
    marketLabel: 'Wholesale market',
    areaLabel: 'Collection route / area',
    businessLabel: 'Business / stall name',
    stallLabel: 'Stall number',
    termsLabel: 'Default settlement terms',
    createBtn: 'Create account & enter',
    creatingAccount: 'Creating account…',
    adminSetupBtn: 'Claim admin account',
    settingUpAdmin: 'Setting up…',
    adminNote: 'Collector and Trader accounts can register here. Admin access cannot be publicly self-registered.',
    replayHint: 'Tap logo to replay animation',
    flowLine: 'Farm pickup · Wholesale prices · Fair settlements',
    roles: {
      collector: {
        title: 'Collector',
        desc: 'Pickups, offline lists & payments',
      },
      trader: {
        title: 'Trader',
        desc: 'Loads, damage photos & sales',
      },
    },
  },
  si: {
    subtitle:
      'ශ්‍රී ලංකාවේ එළවළු හා පලතුරු එකතු කරන්නන්, තොග වෙළඳුන් සහ වෙළඳපොළ කළමනාකරණය සඳහා සරල යෙදුමකි.',
    tabSignIn: 'පිවිසෙන්න',
    tabCreate: 'ගිණුමක් සාදන්න',
    signInTitle: 'නැවත සාදරයෙන් පිළිගනිමු',
    signInHint: 'ඔබගේ දුරකථන අංකය සහ PIN අංකය / මුරපදය භාවිතා කර පිවිසෙන්න. Google ගිණුමක් අවශ්‍ය නැත.',
    createTitle: 'නව ගිණුමක් සාදන්න',
    createHint: 'ඔබගේ ජංගම දුරකථන අංකය සහ PIN / මුරපදය සමඟ එක් වරක් ලියාපදිංචි වන්න.',
    adminSetupTitle: 'පළමු වර පරිපාලක සැකසුම',
    adminSetupHint: 'LankaGovi සඳහා ප්‍රධාන පරිපාලක ගිණුම සාදන්න. මෙය සෑදූ පසු ස්ථිරවම වැසේ.',
    adminSetupLink: 'පළමු වර පරිපාලක සැකසුම',
    backToSignIn: 'පිවිසුමට ආපසු යන්න',
    identifierLabel: 'දුරකථන අංකය හෝ විද්‍යුත් තැපෑල',
    identifierPlaceholder: '077 123 4567',
    passwordLabel: 'PIN / මුරපදය',
    pinPasswordPlaceholder: 'PIN හෝ මුරපදය ඇතුළත් කරන්න',
    signInBtn: 'පිවිසෙන්න',
    signingIn: 'පිවිසෙමින්…',
    roleLabel: 'ගිණුම් වර්ගය',
    nameLabel: 'සම්පූර්ණ නම',
    mobileLabel: 'ජංගම දුරකථන අංකය',
    mobilePlaceholder: '077 123 4567',
    emailLabel: 'පරිපාලක විද්‍යුත් තැපෑල',
    pinCreateLabel: 'PIN / මුරපදය සාදන්න',
    pinCreateHint: 'අවම ඉලක්කම් හෝ අක්ෂර 4ක්',
    marketLabel: 'තොග වෙළඳපොළ',
    areaLabel: 'එකතු කිරීමේ ප්‍රදේශය',
    businessLabel: 'වෙළඳසැලේ නම',
    stallLabel: 'වෙළඳසැල් අංකය',
    termsLabel: 'ගෙවීම් එකඟතා වර්ගය',
    createBtn: 'ගිණුම සාදා පිවිසෙන්න',
    creatingAccount: 'ගිණුම සාදමින්…',
    adminSetupBtn: 'පරිපාලක ගිණුම සාදන්න',
    settingUpAdmin: 'සකසමින්…',
    adminNote: 'එකතු කරන්නන් සහ වෙළඳුන් සඳහා ගිණුම් සාදා ගත හැක. පරිපාලක ප්‍රවේශය පොදුවේ ලියාපදිංචි කළ නොහැක.',
    replayHint: 'සජීවිකරණය නැවත බැලීමට ලාංඡනය ඔබන්න',
    flowLine: 'ගොවි එකතුව · තොග මිල · සාධාරණ ගෙවීම්',
    roles: {
      collector: {
        title: 'එකතු කරන්නා',
        desc: 'එකතු කිරීම්, ලැයිස්තු සහ ගෙවීම්',
      },
      trader: {
        title: 'වෙළෙන්දා',
        desc: 'තොග, හානි ඡායාරූප සහ විකුණුම්',
      },
    },
  },
  ta: {
    subtitle:
      'இலங்கை காய்கறி மற்றும் பழச் சேகரிப்பாளர்கள், மொத்த வியாபாரிகள் மற்றும் சந்தைகளுக்கான எளிய தளம்.',
    tabSignIn: 'உள்நுழைக',
    tabCreate: 'பதிவு செய்க',
    signInTitle: 'மீண்டும் வருக',
    signInHint: 'கைபேசி எண் மற்றும் PIN / கடவுச்சொல் மூலம் உள்நுழைக. Google கணக்கு தேவையில்லை.',
    createTitle: 'உங்கள் கணக்கை உருவாக்கவும்',
    createHint: 'கைபேசி எண் மற்றும் PIN / கடவுச்சொல்லுடன் ஒருமுறை பதிவு செய்யவும்.',
    adminSetupTitle: 'முதல்முறை நிர்வாகி அமைப்பு',
    adminSetupHint: 'LankaGovi-க்கு முதன்மை நிர்வாகி கணக்கை உருவாக்கவும். உருவாக்கிய பின் இது நிரந்தரமாக மூடப்படும்.',
    adminSetupLink: 'முதல்முறை நிர்வாகி அமைப்பு',
    backToSignIn: 'உள்நுழைவுக்குத் திரும்பு',
    identifierLabel: 'கைபேசி எண் அல்லது மின்னஞ்சல்',
    identifierPlaceholder: '077 123 4567',
    passwordLabel: 'PIN / கடவுச்சொல்',
    pinPasswordPlaceholder: 'PIN / கடவுச்சொல்',
    signInBtn: 'உள்நுழைக',
    signingIn: 'உள்நுழைகிறது…',
    roleLabel: 'கணக்குப் பிரிவு',
    nameLabel: 'முழுப் பெயர்',
    mobileLabel: 'கைபேசி எண்',
    mobilePlaceholder: '077 123 4567',
    emailLabel: 'நிர்வாகி மின்னஞ்சல்',
    pinCreateLabel: 'PIN / கடவுச்சொல் உருவாக்கவும்',
    pinCreateHint: 'குறைந்தது 4 இலக்கங்கள் அல்லது எழுத்துக்கள்',
    marketLabel: 'மொத்த சந்தை',
    areaLabel: 'சேகரிப்புப் பகுதி',
    businessLabel: 'கடை / வணிகப் பெயர்',
    stallLabel: 'கடை எண்',
    termsLabel: 'இயல்புநிலை கொடுப்பனவு முறை',
    createBtn: 'கணக்கை உருவாக்கி நுழையவும்',
    creatingAccount: 'கணக்கு உருவாக்கப்படுகிறது…',
    adminSetupBtn: 'நிர்வாகி கணக்கை உருவாக்கவும்',
    settingUpAdmin: 'அமைக்கிறது…',
    adminNote: 'சேகரிப்பாளர் மற்றும் வியாபாரி கணக்குகளை இங்கே பதிவு செய்யலாம். நிர்வாக அணுகலை பொதுவாக பதிவு செய்ய முடியாது.',
    replayHint: 'அசைவை மீண்டும் பார்க்க லோகோவைத் தட்டவும்',
    flowLine: 'பண்ணை சேகரிப்பு · சந்தை விலை · நியாயமான கொடுப்பனவு',
    roles: {
      collector: {
        title: 'சேகரிப்பாளர்',
        desc: 'சேகரிப்புகள், பட்டியல்கள் & கொடுப்பனவுகள்',
      },
      trader: {
        title: 'வியாபாரி',
        desc: 'சரக்கு, சேதப் படங்கள் & விற்பனை',
      },
    },
  },
};

const LANGUAGES: { code: Language; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'si', label: 'සිං' },
  { code: 'ta', label: 'தமி' },
];

export function OpeningScreen({
  mode,
  language,
  tagline,
  markets,
  userLabel = '',
  needsAdminSetup = false,
  authBusy = false,
  authError = null,
  authNotice = null,
  onClearMessages,
  onLanguageChange,
  onSignIn,
  onRegister,
  onSetupAdmin,
  onSignOut,
}: OpeningScreenProps) {
  const [animKey, setAnimKey] = useState(0);
  const [tab, setTab] = useState<'signin' | 'register' | 'admin_setup'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Sign-in state
  const [identifier, setIdentifier] = useState('');
  const [signInPassword, setSignInPassword] = useState('');

  // Registration state (Collector or Trader ONLY)
  const [role, setRole] = useState<'collector' | 'trader'>('collector');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [marketId, setMarketId] = useState(markets[0]?.id || 'mkt-dambulla');
  const [region, setRegion] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [stallNumber, setStallNumber] = useState('');
  const [settlementType, setSettlementType] = useState<SettlementType>('commission');

  // First-run Admin setup state
  const [adminName, setAdminName] = useState('LankaGovi Admin');
  const [adminEmail, setAdminEmail] = useState('savi0204k@gmail.com');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const c = COPY[language];
  const tr = (text: string) => translatePhrase(language, text);
  const visibleError = localError || authError;

  const switchTab = (next: 'signin' | 'register' | 'admin_setup') => {
    setTab(next);
    setLocalError(null);
    onClearMessages?.();
  };

  const handleSignInSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (authBusy) return;
    void onSignIn(identifier, signInPassword);
  };

  const handleRegisterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (authBusy) return;
    if (regPassword.length < 4) {
      setLocalError(c.pinCreateHint);
      return;
    }
    void onRegister({
      name: name.trim(),
      role,
      phone: phone.trim(),
      password: regPassword,
      marketId: marketId || markets[0]?.id || 'mkt-dambulla',
      region: role === 'collector' ? region.trim() : undefined,
      businessName: role === 'trader' ? businessName.trim() : undefined,
      stallNumber: role === 'trader' ? stallNumber.trim() : undefined,
      settlementType: role === 'trader' ? settlementType : undefined,
    });
  };

  const handleAdminSetupSubmit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (authBusy) return;
    if (adminPassword.length < 6) {
      setLocalError(tr('Admin password must be at least 6 characters.'));
      return;
    }
    void onSetupAdmin?.({
      name: adminName.trim() || 'LankaGovi Admin',
      email: adminEmail.trim(),
      phone: adminPhone.trim() || undefined,
      password: adminPassword,
    });
  };

  return (
    <div className="min-h-screen relative overflow-x-clip bg-[#F4F7F4] text-[#0B1F14] flex flex-col">
      {/* Subtle botanical background arcs */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none fixed inset-0 w-full h-full opacity-[0.38]"
      >
        <defs>
          <radialGradient id="lg-morning-glow" cx="22%" cy="18%" r="58%">
            <stop offset="0%" stopColor="#E1EEE5" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#F4F7F4" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="1440" height="900" fill="url(#lg-morning-glow)" />
        <path
          d="M-80 760C240 620 560 720 920 580C1160 486 1340 420 1520 340"
          stroke="#0D4A2B"
          strokeOpacity="0.09"
          strokeWidth="1.5"
          fill="none"
        />
        <path
          d="M-80 820C280 680 610 780 980 650C1210 570 1370 500 1540 420"
          stroke="#0D4A2B"
          strokeOpacity="0.06"
          strokeWidth="1.5"
          fill="none"
        />
        <path
          d="M1100 -40C1040 160 1160 290 1480 260"
          stroke="#0D4A2B"
          strokeOpacity="0.07"
          strokeWidth="1.5"
          fill="none"
        />
      </svg>

      {/* Top Bar: Language Toggle */}
      <header className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-8 pt-4 sm:pt-6 flex items-center justify-end">
        <div
          role="group"
          aria-label={tr('Language')}
          className="inline-flex items-center gap-0.5 p-1 bg-white/85 backdrop-blur-sm border border-[#D2DFD5] rounded-xl"
        >
          {LANGUAGES.map((lang) => {
            const active = language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => onLanguageChange(lang.code)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#0D4A2B] text-white'
                    : 'text-[#3F5749] hover:text-[#0B1F14]'
                }`}
              >
                {lang.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-7 lg:gap-14 items-center">
          {/* Animated Logo Brand Column */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left">
            <button
              type="button"
              onClick={() => setAnimKey((k) => k + 1)}
              title={c.replayHint}
              aria-label="Replay LankaGovi logo animation"
              className="group flex flex-col sm:flex-row items-center gap-4 sm:gap-5 cursor-pointer rounded-3xl focus-visible:outline-2 focus-visible:outline-[#0D4A2B] focus-visible:outline-offset-4"
            >
              <LankaGoviMark
                animated
                animationKey={animKey}
                className="w-16 h-16 sm:w-20 sm:h-20 transition-transform duration-200 group-hover:scale-[1.03] group-active:scale-[0.97]"
              />
              <div className="flex flex-col items-center sm:items-start">
                <h1 className="lg-word-rise text-4xl sm:text-5xl font-extrabold tracking-tight text-[#0D4A2B] leading-none">
                  LankaGovi
                </h1>
                <p className="lg-tagline-rise text-sm sm:text-base font-semibold text-[#3F5749] mt-1.5">
                  {tagline}
                </p>
              </div>
            </button>

            <p className="lg-tagline-rise hidden sm:block max-w-md text-[15px] leading-relaxed text-[#3F5749] mt-6 text-balance">
              {c.subtitle}
            </p>

            <div className="lg-tagline-rise hidden lg:block mt-7 pt-5 border-t border-[#D2DFD5] w-full max-w-md">
              <p className="text-xs font-semibold text-[#3F5749] tracking-normal">
                {c.flowLine}
              </p>
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg-panel-in w-full max-w-md mx-auto lg:max-w-none bg-white rounded-3xl border border-[#D2DFD5] shadow-[0_12px_36px_-18px_rgba(11,31,20,0.18)] p-5 sm:p-7 space-y-5">
            {mode === 'loading' && (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#0D4A2B]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#3F5749]">{tr('Connecting to LankaGovi…')}</p>
              </div>
            )}

            {mode === 'signed_out' && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#0B1F14] tracking-tight">
                    {tab === 'signin'
                      ? c.signInTitle
                      : tab === 'register'
                      ? c.createTitle
                      : c.adminSetupTitle}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#3F5749] mt-1 leading-relaxed">
                    {tab === 'signin'
                      ? c.signInHint
                      : tab === 'register'
                      ? c.createHint
                      : c.adminSetupHint}
                  </p>
                </div>

                {tab !== 'admin_setup' && (
                  <div
                    role="tablist"
                    aria-label="Account access"
                    className="grid grid-cols-2 gap-1 p-1 bg-[#EAF1EC] rounded-xl"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === 'signin'}
                      onClick={() => switchTab('signin')}
                      className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        tab === 'signin'
                          ? 'bg-white text-[#0D4A2B] shadow-sm'
                          : 'text-[#3F5749] hover:text-[#0B1F14]'
                      }`}
                    >
                      {c.tabSignIn}
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === 'register'}
                      onClick={() => switchTab('register')}
                      className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        tab === 'register'
                          ? 'bg-white text-[#0D4A2B] shadow-sm'
                          : 'text-[#3F5749] hover:text-[#0B1F14]'
                      }`}
                    >
                      {c.tabCreate}
                    </button>
                  </div>
                )}

                {visibleError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-[#FDE8E8] border border-[#F5C2C2] text-xs font-semibold text-[#A32020] flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{visibleError}</span>
                  </div>
                )}

                {authNotice && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-[#E1EEE5] border border-[#BFD0C3] text-xs font-semibold text-[#0D4A2B] flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{authNotice}</span>
                  </div>
                )}

                {tab === 'signin' && (
                  <form onSubmit={handleSignInSubmit} className="space-y-3.5">
                    <div>
                      <label htmlFor="lg-signin-id" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.identifierLabel}
                      </label>
                      <input
                        id="lg-signin-id"
                        type="text"
                        required
                        autoComplete="username"
                        maxLength={160}
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={c.identifierPlaceholder}
                        className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-base font-medium tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="lg-signin-pw" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.passwordLabel}
                      </label>
                      <div className="relative">
                        <input
                          id="lg-signin-pw"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={signInPassword}
                          onChange={(e) => setSignInPassword(e.target.value)}
                          placeholder={c.pinPasswordPlaceholder}
                          className="w-full min-h-[48px] pl-3.5 pr-11 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-base"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#3F5749] hover:text-[#0B1F14] cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full min-h-[50px] px-5 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {authBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>{c.signingIn}</span>
                        </>
                      ) : (
                        <>
                          <span>{c.signInBtn}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                {tab === 'register' && (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3">
                    {/* Role choice: Collector or Trader ONLY */}
                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-[#0B1F14]">{c.roleLabel}</p>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={c.roleLabel}>
                        {(['collector', 'trader'] as const).map((r) => {
                          const active = role === r;
                          const Icon = r === 'collector' ? Truck : Store;
                          return (
                            <button
                              key={r}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setRole(r)}
                              className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#E1EEE5]/75 border-[#0D4A2B]'
                                  : 'bg-white border-[#D2DFD5] hover:bg-[#F5F8F5]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <Icon
                                  className={`w-4 h-4 ${active ? 'text-[#0D4A2B]' : 'text-[#3F5749]'}`}
                                  aria-hidden="true"
                                />
                                {active && (
                                  <span className="w-4 h-4 rounded-full bg-[#0D4A2B] text-white flex items-center justify-center">
                                    <Check className="w-2.5 h-2.5" aria-hidden="true" />
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-bold text-[#0B1F14] mt-1">
                                {c.roles[r].title}
                              </p>
                              <p className="text-[11px] text-[#3F5749] leading-snug mt-0.5">
                                {c.roles[r].desc}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="reg-name" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                          {c.nameLabel} *
                        </label>
                        <input
                          id="reg-name"
                          type="text"
                          required
                          maxLength={80}
                          autoComplete="name"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder={c.nameLabel}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                        />
                      </div>
                      <div>
                        <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                          {c.mobileLabel} *
                        </label>
                        <input
                          id="reg-phone"
                          type="tel"
                          inputMode="tel"
                          required
                          maxLength={20}
                          autoComplete="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={c.mobilePlaceholder}
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-pin" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.pinCreateLabel} *
                      </label>
                      <div className="relative">
                        <input
                          id="reg-pin"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={4}
                          maxLength={128}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder={c.pinCreateHint}
                          className="w-full min-h-[42px] pl-3 pr-10 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#3F5749] hover:text-[#0B1F14] cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="reg-market" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.marketLabel}
                      </label>
                      <select
                        id="reg-market"
                        value={marketId}
                        onChange={(e) => setMarketId(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-white text-sm"
                      >
                        {markets.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.district})
                          </option>
                        ))}
                      </select>
                    </div>

                    {role === 'collector' ? (
                      <div>
                        <label htmlFor="reg-area" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                          {c.areaLabel}
                        </label>
                        <input
                          id="reg-area"
                          type="text"
                          maxLength={100}
                          value={region}
                          onChange={(e) => setRegion(e.target.value)}
                          placeholder="e.g. Matale / Dambulla"
                          className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                        />
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="reg-biz" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                            {c.businessLabel}
                          </label>
                          <input
                            id="reg-biz"
                            type="text"
                            maxLength={100}
                            value={businessName}
                            onChange={(e) => setBusinessName(e.target.value)}
                            placeholder="Stall / shop name"
                            className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                          />
                        </div>
                        <div>
                          <label htmlFor="reg-stall" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                            {c.stallLabel}
                          </label>
                          <input
                            id="reg-stall"
                            type="text"
                            maxLength={32}
                            value={stallNumber}
                            onChange={(e) => setStallNumber(e.target.value)}
                            placeholder="e.g. B-14"
                            className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label htmlFor="reg-terms" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                            {c.termsLabel}
                          </label>
                          <select
                            id="reg-terms"
                            value={settlementType}
                            onChange={(e) => setSettlementType(e.target.value as SettlementType)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-white text-sm"
                          >
                            <option value="commission">{tr('Commission-based')}</option>
                            <option value="agreed_price">{tr('Agreed price')}</option>
                            <option value="negotiated">{tr('Negotiated')}</option>
                          </select>
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full min-h-[48px] px-5 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {authBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>{c.creatingAccount}</span>
                        </>
                      ) : (
                        <>
                          <span>{c.createBtn}</span>
                          <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </form>
                )}

                {tab === 'admin_setup' && needsAdminSetup && (
                  <form onSubmit={handleAdminSetupSubmit} className="space-y-3">
                    <div>
                      <label htmlFor="adm-name" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.nameLabel}
                      </label>
                      <input
                        id="adm-name"
                        type="text"
                        required
                        maxLength={80}
                        value={adminName}
                        onChange={(e) => setAdminName(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-email" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.emailLabel}
                      </label>
                      <input
                        id="adm-email"
                        type="email"
                        required
                        maxLength={160}
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-phone" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {c.mobileLabel} (optional)
                      </label>
                      <input
                        id="adm-phone"
                        type="tel"
                        maxLength={20}
                        value={adminPhone}
                        onChange={(e) => setAdminPhone(e.target.value)}
                        placeholder={c.mobilePlaceholder}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-pw" className="block text-xs font-semibold text-[#0B1F14] mb-1">
                        {tr('Admin password (min 6 chars)')}
                      </label>
                      <input
                        id="adm-pw"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        maxLength={128}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder={tr('Choose a strong admin password')}
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#BFD0C3] bg-[#FAFBF9] focus:bg-white focus:border-[#0D4A2B] text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full min-h-[48px] px-5 rounded-xl bg-[#0D4A2B] hover:bg-[#09361F] disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {authBusy ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          <span>{c.settingUpAdmin}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{c.adminSetupBtn}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => switchTab('signin')}
                      className="w-full text-center text-xs font-semibold text-[#0D4A2B] hover:underline cursor-pointer"
                    >
                      {c.backToSignIn}
                    </button>
                  </form>
                )}

                <div className="pt-3 border-t border-[#E3ECE5] space-y-2">
                  <p className="text-xs text-[#3F5749] leading-relaxed">
                    {c.adminNote}
                  </p>
                  {needsAdminSetup && tab !== 'admin_setup' && (
                    <button
                      type="button"
                      onClick={() => switchTab('admin_setup')}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D4A2B] hover:underline cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{c.adminSetupLink}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {mode === 'suspended' && (
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#FDE8E8] text-[#A32020] flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-[#0B1F14]">{tr('Account suspended')}</h2>
                  <p className="text-sm text-[#3F5749] mt-1.5 leading-relaxed">
                    Access for <span className="font-semibold">{userLabel}</span> has been temporarily suspended by a LankaGovi administrator. Contact your market admin to restore access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full min-h-[46px] px-4 rounded-xl bg-[#E9F0EB] hover:bg-[#D5E1D8] text-sm font-semibold text-[#0B1F14] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  {tr('Sign out')}
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-10 w-full max-w-5xl mx-auto px-4 sm:px-8 pb-5 text-center sm:text-left">
        <p className="text-[11px] font-medium text-[#576D5F] sm:hidden">
          {c.flowLine}
        </p>
      </footer>
    </div>
  );
}
