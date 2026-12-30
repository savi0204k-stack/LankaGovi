import { useState } from 'react';
import { Home, TrendingUp, Users, Wallet } from 'lucide-react';
import { TODAY_DATE } from '../../data/seedData';
import type { Translations } from '../../data/translations';
import type { CollectorTab, Farmer, PaymentMethod } from '../../types';
import type { CbslSyncMeta, LankaGoviState } from '../../hooks/useLankaGoviStore';
import { derivePaymentStatus } from '../../utils/calculations';
import { CollectorHome } from './CollectorHome';
import { CollectorPrices } from './CollectorPrices';
import { CollectorFarmers } from './CollectorFarmers';
import { CollectorPayments } from './CollectorPayments';
import { AddCollectionModal } from './AddCollectionModal';
import { RecordPaymentModal } from './RecordPaymentModal';
import { FinalListModal } from './FinalListModal';
import { TraderProfileModal } from '../ui/TraderProfileModal';
import { useLanguage } from '../../contexts/LanguageContext';
import type { TraderRelationship } from '../../types';

interface CollectorAppProps {
  state: LankaGoviState;
  t: Translations;
  collectorName?: string;
  collectorAvatarUrl?: string;
  onUploadAvatar?: (avatarUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
  isOffline: boolean;
  cbslSync?: CbslSyncMeta;
  onSyncCbsl?: () => void;
  onToggleOffline: (offline: boolean) => void;
  onSyncOutbox: () => number;
  onAddFarmer: (data: Omit<Farmer, 'id' | 'createdAt'>) => Farmer;
  onUpdateFarmer: (id: string, updates: Partial<Omit<Farmer, 'id' | 'createdAt'>>) => void;
  onAddCollection: (entry: {
    farmerId: string;
    productId: string;
    quantityKg: number;
    pricePerKg: number;
    collectionDate: string;
    notes?: string;
  }) => void;
  onSendTodaysCollection: (collectorName?: string) => { statementCode: string; queuedOffline: boolean } | null;
  onSetCollectorArea?: (area: string) => void;
  onUpdateTraderProfile?: (
    updates: Partial<Omit<TraderRelationship, 'id'>>,
    linkedTraderId?: string
  ) => void;
  onRecordPayment: (input: {
    direction: 'trader_to_collector' | 'collector_to_farmer';
    partyId: string;
    partyName: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    note?: string;
    verified?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  onConfirmDigitalTx: (txId: string) => Promise<{ ok: boolean; error?: string }>;
}

export function CollectorApp({
  state,
  t,
  collectorName,
  collectorAvatarUrl,
  onUploadAvatar,
  isOffline,
  cbslSync,
  onSyncCbsl,
  onToggleOffline,
  onSyncOutbox,
  onAddFarmer,
  onUpdateFarmer,
  onAddCollection,
  onSendTodaysCollection,
  onSetCollectorArea,
  onUpdateTraderProfile,
  onRecordPayment,
  onConfirmDigitalTx,
}: CollectorAppProps) {
  const { tr } = useLanguage();
  const [activeTab, setActiveTab] = useState<CollectorTab>('home');
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [finalListOpen, setFinalListOpen] = useState(false);
  const [traderSetupOpen, setTraderSetupOpen] = useState(false);
  const [autoOpenAddSignal, setAutoOpenAddSignal] = useState(0);
  const [defaultFarmerId, setDefaultFarmerId] = useState<string | undefined>(undefined);
  const [defaultProductId, setDefaultProductId] = useState<string | undefined>(undefined);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [paymentModal, setPaymentModal] = useState<{
    open: boolean;
    direction: 'trader_to_collector' | 'collector_to_farmer';
    partyId: string;
    partyName: string;
    remaining: number;
  }>({
    open: false,
    direction: 'collector_to_farmer',
    partyId: '',
    partyName: '',
    remaining: 0,
  });

  // Trader-to-Collector derived totals from collections + verified ledger receipts
  const totalTraderOwed = state.collections.reduce((sum, c) => sum + c.totalAmount, 0);
  const totalTraderReceived = state.transactions
    .filter((tx) => tx.direction === 'trader_to_collector' && tx.verified)
    .reduce((sum, tx) => sum + tx.amount, 0);
  const traderOutstanding = Math.max(0, totalTraderOwed - totalTraderReceived);
  const traderPaymentStatus = derivePaymentStatus(totalTraderOwed, totalTraderReceived);

  const openCollectionModal = (opts?: { farmerId?: string; productId?: string }) => {
    setDefaultFarmerId(opts?.farmerId);
    setDefaultProductId(opts?.productId);
    setCollectionModalOpen(true);
  };

  const todayCollections = state.collections.filter(
    (c) => c.collectionDate === TODAY_DATE
  );

  const handleConfirmSendFinalList = () => {
    const stmt = onSendTodaysCollection(collectorName);
    setFinalListOpen(false);
    if (stmt) {
      const target = state.trader.traderName || tr('your trader');
      if (stmt.queuedOffline) {
        setFeedback(
          tr(`Final list ${stmt.statementCode} saved to Offline Outbox. Tap Sync Now when internet returns.`)
        );
      } else {
        setFeedback(tr(`Final list ${stmt.statementCode} sent to ${target}.`));
      }
      setTimeout(() => setFeedback(null), 6000);
    }
  };

  const handleSyncOutbox = () => {
    const count = onSyncOutbox();
    if (count > 0) {
      setFeedback(
        tr(`${count} queued collection list${count > 1 ? 's' : ''} synced to ${state.trader.traderName}.`)
      );
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const tabs: { id: CollectorTab; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'prices', label: t.navPrices, icon: TrendingUp },
    { id: 'farmers', label: t.navFarmers, icon: Users },
    { id: 'payments', label: t.navPayments, icon: Wallet },
  ];

  return (
    <div className="pb-24 md:pb-8">
      {/* Desktop Sub-Nav Rail (clean single-line tab bar on md+) */}
      <nav
        aria-label={tr('Collector sections')}
        className="hidden md:flex items-center gap-2 mb-6 border-b border-[#D2DFD5] pb-3"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#0D4A2B] text-white'
                  : 'text-[#3F5749] hover:bg-[#E4ECE6] hover:text-[#0B1F14]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      {activeTab === 'home' && (
        <CollectorHome
          collectorName={collectorName}
          collectorAvatarUrl={collectorAvatarUrl}
          onUploadAvatar={onUploadAvatar}
          collectorArea={state.collectorArea}
          collections={state.collections}
          statements={state.statements}
          products={state.products}
          prices={state.prices}
          trader={state.trader}
          markets={state.markets}
          notices={state.notices}
          traderPaymentStatus={traderPaymentStatus}
          traderOutstanding={traderOutstanding}
          traderReceived={totalTraderReceived}
          totalTraderOwed={totalTraderOwed}
          language={state.language}
          t={t}
          isOffline={isOffline}
          onToggleOffline={onToggleOffline}
          onSyncOutbox={handleSyncOutbox}
          onAddCollection={(productId) => openCollectionModal({ productId })}
          onQuickAddFarmer={() => {
            setActiveTab('farmers');
            setAutoOpenAddSignal((n) => n + 1);
          }}
          onSendCollection={() => setFinalListOpen(true)}
          onOpenPrices={() => setActiveTab('prices')}
          onOpenPayments={() => setActiveTab('payments')}
          onOpenFarmers={() => setActiveTab('farmers')}
          onOpenTraderSetup={onUpdateTraderProfile ? () => setTraderSetupOpen(true) : undefined}
          feedbackMessage={feedback}
        />
      )}

      {activeTab === 'prices' && (
        <CollectorPrices
          products={state.products}
          prices={state.prices}
          markets={state.markets}
          language={state.language}
          t={t}
          cbslSync={cbslSync}
          isOffline={isOffline}
          onSyncCbsl={onSyncCbsl}
          onQuickRecord={(productId) => openCollectionModal({ productId })}
        />
      )}

      {activeTab === 'farmers' && (
        <CollectorFarmers
          farmers={state.farmers}
          collections={state.collections}
          transactions={state.transactions}
          products={state.products}
          collectorArea={state.collectorArea}
          language={state.language}
          t={t}
          feedbackMessage={feedback}
          autoOpenAddSignal={autoOpenAddSignal}
          onConsumeAutoOpenAdd={() => setAutoOpenAddSignal(0)}
          onAddFarmer={(data) => {
            const created = onAddFarmer(data);
            setFeedback(tr(`Added farmer ${created.name}.`));
            setTimeout(() => setFeedback(null), 4000);
            return created;
          }}
          onUpdateFarmer={(id, updates) => {
            onUpdateFarmer(id, updates);
            setFeedback(tr('Farmer details updated.'));
            setTimeout(() => setFeedback(null), 4000);
          }}
          onRecordCollectionForFarmer={(farmerId) => openCollectionModal({ farmerId })}
          onPayFarmer={(farmer, remaining) =>
            setPaymentModal({
              open: true,
              direction: 'collector_to_farmer',
              partyId: farmer.id,
              partyName: farmer.name,
              remaining,
            })
          }
        />
      )}

      {activeTab === 'payments' && (
        <CollectorPayments
          trader={state.trader}
          farmers={state.farmers}
          collections={state.collections}
          transactions={state.transactions}
          totalTraderOwed={totalTraderOwed}
          totalTraderReceived={totalTraderReceived}
          isOffline={isOffline}
          t={t}
          onRecordFarmerPayment={(farmer, remaining) =>
            setPaymentModal({
              open: true,
              direction: 'collector_to_farmer',
              partyId: farmer.id,
              partyName: farmer.name,
              remaining,
            })
          }
          onRecordTraderReceipt={(remaining) =>
            setPaymentModal({
              open: true,
              direction: 'trader_to_collector',
              partyId: state.trader.id,
              partyName: state.trader.traderName || tr('Regular Trader'),
              remaining,
            })
          }
          onConfirmDigitalTx={(txId) => {
            void onConfirmDigitalTx(txId).then((res) => {
              if (res.ok) {
                setFeedback(tr('Digital transfer verified in ledger.'));
                setTimeout(() => setFeedback(null), 4500);
              }
            });
          }}
        />
      )}

      {/* Fixed Mobile Bottom Navigation — EXACTLY 4 main sections */}
      <nav
        aria-label={tr('Collector bottom navigation')}
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#D2DFD5] pb-safe"
      >
        <div className="grid grid-cols-4 h-16">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors cursor-pointer ${
                  active ? 'text-[#0D4A2B]' : 'text-[#4C6355]'
                }`}
              >
                <Icon
                  className="w-5 h-5"
                  strokeWidth={active ? 2.5 : 1.9}
                  aria-hidden="true"
                />
                <span className={`text-[11px] leading-none ${active ? 'font-bold' : 'font-medium'}`}>
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AddCollectionModal
        open={collectionModalOpen}
        onClose={() => setCollectionModalOpen(false)}
        farmers={state.farmers}
        products={state.products}
        collectorArea={state.collectorArea}
        defaultFarmerId={defaultFarmerId}
        defaultProductId={defaultProductId}
        language={state.language}
        t={t}
        onAddFarmer={(data) => {
          const created = onAddFarmer(data);
          return created;
        }}
        onSave={(entry) => {
          onAddCollection(entry);
          setFeedback(tr('Collection saved and today totals updated.'));
          setTimeout(() => setFeedback(null), 4000);
        }}
      />

      <RecordPaymentModal
        open={paymentModal.open}
        onClose={() => setPaymentModal((prev) => ({ ...prev, open: false }))}
        title={
          paymentModal.direction === 'collector_to_farmer'
            ? t.recordPayment
            : tr('Record Trader Payment')
        }
        partyName={paymentModal.partyName}
        maxSuggested={paymentModal.remaining}
        direction={paymentModal.direction}
        isOffline={isOffline}
        t={t}
        onConfirm={async (data) => {
          const res = await onRecordPayment({
            direction: paymentModal.direction,
            partyId: paymentModal.partyId,
            partyName: paymentModal.partyName,
            ...data,
          });
          if (res.ok) {
            setFeedback(
              data.verified
                ? tr('Payment recorded in ledger.')
                : tr('Digital transfer saved as Pending verification.')
            );
            setTimeout(() => setFeedback(null), 4500);
          }
          return res;
        }}
      />
      <FinalListModal
        open={finalListOpen}
        onClose={() => setFinalListOpen(false)}
        allTodayEntries={todayCollections}
        statements={state.statements}
        farmers={state.farmers}
        products={state.products}
        trader={state.trader}
        collectorArea={state.collectorArea}
        date={TODAY_DATE}
        isOffline={isOffline}
        language={state.language}
        onConfirmSend={handleConfirmSendFinalList}
      />
      <TraderProfileModal
        open={traderSetupOpen}
        onClose={() => setTraderSetupOpen(false)}
        trader={state.trader}
        markets={state.markets}
        registeredTraders={state.registeredTraders}
        collectorArea={state.collectorArea}
        showCollectorArea
        onSave={(updates, nextArea, linkedTraderId) => {
          onUpdateTraderProfile?.(updates, linkedTraderId);
          if (typeof nextArea === 'string') {
            onSetCollectorArea?.(nextArea);
          }
          setFeedback(tr('Saved trader and route details.'));
          setTimeout(() => setFeedback(null), 4000);
        }}
      />
    </div>
  );
}
