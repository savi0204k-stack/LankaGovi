import { useEffect, useState } from 'react';
import { AlertCircle, Globe, LogOut, X } from 'lucide-react';
import { INITIAL_MARKETS } from './data/seedData';
import { TRANSLATIONS } from './data/translations';
import { translatePhrase } from './data/uiPhrases';
import { useAuth } from './contexts/AuthContext';
import { LanguageProvider } from './contexts/LanguageContext';
import { useLankaGoviStore } from './hooks/useLankaGoviStore';
import type { AppRole, Language } from './types';
import { CollectorApp } from './components/collector/CollectorApp';
import { TraderApp } from './components/trader/TraderApp';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { LankaGoviMark } from './components/ui/LankaGoviLogo';
import { OpeningScreen } from './components/ui/OpeningScreen';
import { AvatarPicker, UserAvatar } from './components/ui/UserAvatar';

export default function App() {
  const auth = useAuth();
  const [adminPreviewRole, setAdminPreviewRole] = useState<AppRole>('admin');
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Only verified Admin users can switch workspace views;
  // Collectors and Traders are strictly locked to their real authenticated role.
  const activeRole: AppRole = auth.isAdmin
    ? adminPreviewRole
    : auth.profile?.role === 'trader'
    ? 'trader'
    : 'collector';

  useEffect(() => {
    if (auth.isAdmin) {
      setAdminPreviewRole('admin');
    }
  }, [auth.isAdmin]);

  const store = useLankaGoviStore({
    authReady: auth.authReady,
    uid: auth.user?.uid ?? null,
    profile: auth.profile,
    activeRole,
    isAdmin: auth.isAdmin,
    isSuspended: auth.isSuspended,
  });

  const language = store.state.language;
  const t = TRANSLATIONS[language];
  const tr = (text: string) => translatePhrase(language, text);

  const availableMarkets =
    store.state.markets.length > 0
      ? store.state.markets
      : auth.bootstrapMarkets.length > 0
      ? auth.bootstrapMarkets
      : INITIAL_MARKETS;

  if (!auth.authReady) {
    return (
      <LanguageProvider language={language} setLanguage={store.setLanguage}>
        <OpeningScreen
          mode="loading"
          language={language}
          tagline={t.tagline}
          markets={availableMarkets}
          onLanguageChange={store.setLanguage}
          onSignIn={(id, pw) => auth.signIn(id, pw)}
          onRegister={(input) => auth.register(input)}
          onSignOut={() => void auth.signOutUser()}
        />
      </LanguageProvider>
    );
  }

  if (!auth.user) {
    return (
      <LanguageProvider language={language} setLanguage={store.setLanguage}>
        <OpeningScreen
          mode="signed_out"
          language={language}
          tagline={t.tagline}
          markets={availableMarkets}
          needsAdminSetup={auth.needsAdminSetup}
          authBusy={auth.authBusy}
          authError={auth.authError}
          authNotice={auth.authNotice}
          onClearMessages={() => {
            auth.clearAuthError();
            auth.clearAuthNotice();
          }}
          onLanguageChange={store.setLanguage}
          onSignIn={(id, pw) => auth.signIn(id, pw)}
          onRegister={(input) => auth.register(input)}
          onSetupAdmin={(input) => auth.setupAdmin(input)}
          onSignOut={() => void auth.signOutUser()}
        />
      </LanguageProvider>
    );
  }

  if (auth.isSuspended) {
    return (
      <LanguageProvider language={language} setLanguage={store.setLanguage}>
        <OpeningScreen
          mode="suspended"
          language={language}
          tagline={t.tagline}
          markets={availableMarkets}
          userLabel={auth.user.phoneNumber || auth.user.email || auth.user.displayName}
          onLanguageChange={store.setLanguage}
          onSignIn={(id, pw) => auth.signIn(id, pw)}
          onRegister={(input) => auth.register(input)}
          onSignOut={() => void auth.signOutUser()}
        />
      </LanguageProvider>
    );
  }

  const displayName = auth.profile?.name || auth.user.displayName || '';
  const roleLabel =
    activeRole === 'admin'
      ? t.roleAdmin
      : activeRole === 'trader'
      ? t.roleTrader
      : t.roleCollector;

  const roles: { id: AppRole; label: string }[] = [
    { id: 'collector', label: t.roleCollector },
    { id: 'trader', label: t.roleTrader },
    { id: 'admin', label: t.roleAdmin },
  ];

  const languages: { code: Language; label: string }[] = [
    { code: 'en', label: 'EN' },
    { code: 'si', label: 'සිං' },
    { code: 'ta', label: 'தமி' },
  ];

  return (
    <LanguageProvider language={language} setLanguage={store.setLanguage}>
    <div className="min-h-screen bg-[#F4F7F4] text-[#0B1F14] flex flex-col">
      {/* Compact Sticky Top Bar (<= 56px on mobile) */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-[#D2DFD5]">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-1.5 text-base sm:text-lg font-extrabold tracking-tight text-[#0D4A2B] whitespace-nowrap shrink-0"
          >
            <LankaGoviMark className="w-6 h-6" />
            <span>LankaGovi</span>
          </a>

          {/* Verified Admins can inspect all workspaces; Collectors & Traders see only their locked role */}
          {auth.isAdmin ? (
            <div
              role="tablist"
              aria-label={tr('Workspace role')}
              className="flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 bg-[#EAF1EC] rounded-xl shrink-0"
            >
              {roles.map((item) => {
                const active = activeRole === item.id;
                return (
                  <button
                    key={item.id}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setAdminPreviewRole(item.id)}
                    className={`min-h-[34px] px-2 sm:px-3.5 rounded-lg text-[11px] sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-[#0D4A2B] shadow-sm'
                        : 'text-[#3F5749] hover:text-[#0B1F14]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <span className="px-3 py-1 rounded-xl bg-[#E1EEE5] text-[#0D4A2B] text-xs font-bold whitespace-nowrap">
              {roleLabel}
            </span>
          )}

          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-expanded={settingsOpen}
            aria-label={tr('Account, profile photo, language and settings')}
            className="min-h-[38px] min-w-[38px] pl-1 pr-2 sm:pr-2.5 rounded-xl border border-[#D2DFD5] bg-white hover:bg-[#F4F7F4] text-xs font-bold text-[#0B1F14] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserAvatar
              name={displayName || 'LankaGovi User'}
              avatarUrl={auth.profile?.avatarUrl}
              sizeClass="w-7 h-7"
              textClass="text-[10px]"
            />
            <Globe className="w-3.5 h-3.5 text-[#0D4A2B] shrink-0 hidden sm:block" aria-hidden="true" />
            <span className="hidden sm:inline">
              {languages.find((l) => l.code === store.state.language)?.label}
            </span>
          </button>
        </div>

        {/* Account & Language Dropdown */}
        {settingsOpen && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex justify-end">
            <div className="mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-2xl border border-[#D2DFD5] shadow-lg p-3.5 space-y-3">
              <div className="pb-2.5 border-b border-[#E3ECE5] space-y-2.5">
                <div>
                  <p className="text-sm font-bold text-[#0B1F14] truncate">{displayName || 'LankaGovi User'}</p>
                  <p className="text-xs text-[#3F5749] truncate">
                    {auth.user.phoneNumber || auth.user.email}
                  </p>
                  <p className="text-[11px] font-semibold text-[#0D4A2B] mt-0.5 capitalize">
                    {tr(auth.isAdmin ? 'Admin' : activeRole)} · {tr(auth.profile?.status || 'approved')}
                  </p>
                </div>
                <AvatarPicker
                  name={displayName || 'LankaGovi User'}
                  avatarUrl={auth.profile?.avatarUrl}
                  compact
                  disabled={store.isOffline}
                  onUpload={auth.updateAvatar}
                />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#3F5749] mb-1.5">{tr('Language')}</p>
                <div className="grid grid-cols-3 gap-1.5">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => {
                        store.setLanguage(lang.code);
                        setSettingsOpen(false);
                      }}
                      className={`min-h-[38px] rounded-lg text-xs font-bold border cursor-pointer ${
                        store.state.language === lang.code
                          ? 'bg-[#E1EEE5] border-[#0D4A2B] text-[#0D4A2B]'
                          : 'bg-white border-[#D2DFD5] text-[#0B1F14]'
                      }`}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="pt-2 border-t border-[#E3ECE5] space-y-2">
                <p className="text-[11px] text-[#3F5749]">{t.demoNotice}</p>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsOpen(false);
                    void auth.signOutUser();
                  }}
                  className="w-full min-h-[40px] px-3 rounded-lg bg-[#FDE8E8]/70 hover:bg-[#FDE8E8] text-xs font-semibold text-[#A32020] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  {tr('Sign out')}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-6">
        {store.storeError && (
          <div
            role="alert"
            className="mb-4 px-4 py-3 rounded-xl bg-[#FDE8E8] border border-[#F5C2C2] text-[#A32020] text-sm font-medium flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{store.storeError}</span>
            </div>
            <button
              type="button"
              onClick={store.clearStoreError}
              aria-label={tr('Dismiss error message')}
              className="p-1 rounded-lg hover:bg-[#F5C2C2]/50 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {activeRole === 'collector' && (
          <CollectorApp
            state={store.state}
            t={t}
            collectorName={displayName || undefined}
            collectorAvatarUrl={auth.profile?.avatarUrl}
            onUploadAvatar={auth.updateAvatar}
            isOffline={store.isOffline}
            cbslSync={store.cbslSync}
            onSyncCbsl={() => store.syncCbslPrices(true)}
            onToggleOffline={store.setSimulateOffline}
            onSyncOutbox={store.syncOfflineOutbox}
            onAddFarmer={store.addFarmer}
            onUpdateFarmer={store.updateFarmer}
            onAddCollection={store.addCollection}
            onSendTodaysCollection={store.sendTodaysCollection}
            onSetCollectorArea={store.setCollectorArea}
            onUpdateTraderProfile={store.updateTraderProfile}
            onRecordPayment={store.recordPayment}
            onConfirmDigitalTx={store.confirmDigitalTransaction}
          />
        )}

        {activeRole === 'trader' && (
          <TraderApp
            state={store.state}
            traderAvatarUrl={auth.profile?.avatarUrl}
            onUploadAvatar={auth.updateAvatar}
            isOffline={store.isOffline}
            t={t}
            onUpdateStatementStatus={store.updateStatementStatus}
            onAddSale={store.addSale}
            onUpdateAgreement={store.updateTraderAgreement}
            onUpdateTraderProfile={store.updateTraderProfile}
            onRecordPayment={store.recordPayment}
            onConfirmDigitalTx={store.confirmDigitalTransaction}
            onAddNotice={store.addNotice}
          />
        )}

        {activeRole === 'admin' && auth.isAdmin && (
          <AdminDashboard
            state={store.state}
            currentUid={auth.user?.uid}
            onUpdateAccountStatus={store.updateAccountStatus}
            onToggleMarketOpen={store.toggleMarketOpen}
            onAddMarket={store.addMarket}
            onUpdatePrice={store.updateMarketPrice}
            onUpsertPrice={store.upsertMarketPrice}
            onAddNotice={store.addNotice}
          />
        )}
      </main>

      <footer className="hidden md:block border-t border-[#D2DFD5] bg-white/70 mt-10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-[#3F5749]">
          <span>LankaGovi · {t.tagline}</span>
          <span>{t.demoNotice}</span>
        </div>
      </footer>
    </div>
    </LanguageProvider>
  );
}
