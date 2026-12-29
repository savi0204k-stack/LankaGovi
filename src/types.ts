export type Language = 'en' | 'si' | 'ta';

export type AppRole = 'collector' | 'trader' | 'admin';

export type CollectorTab = 'home' | 'prices' | 'farmers' | 'payments';

export type TraderTab = 'home' | 'collections' | 'sales' | 'payments' | 'notices';

export type AdminTab = 'overview' | 'users' | 'markets' | 'products' | 'announcements';

export type PaymentStatus = 'paid' | 'partial' | 'pending' | 'unpaid';

export type CollectionStatus =
  | 'draft'
  | 'queued_offline'
  | 'sent'
  | 'received'
  | 'confirmed'
  | 'discrepancy';

export type SettlementType = 'commission' | 'agreed_price' | 'negotiated';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'mobile_pay' | 'cheque';

export type ProduceCategory = 'vegetable' | 'fruit';

export interface Market {
  id: string;
  name: string;
  district: string;
  isOpen: boolean;
  operatingHours: string;
  statusNote: string;
  verifiedDate: string;
}

export interface Product {
  id: string;
  nameEn: string;
  nameSi: string;
  nameTa: string;
  category: ProduceCategory;
  unit: 'kg';
  imageUrl?: string;
  accentColor: string;
  frequentlyCollected: boolean;
}

export interface PricePoint {
  date: string;
  wholesale: number;
  retail?: number;
}

export interface MarketPriceRecord {
  id: string;
  productId: string;
  marketId: string;
  wholesalePrice: number;
  retailPrice?: number;
  previousWholesale: number;
  reportDate: string;
  dataSource: string;
  history: PricePoint[];
}

export interface Farmer {
  id: string;
  name: string;
  phone: string;
  village: string;
  notes?: string;
  createdAt: string;
}

export interface CollectionEntry {
  id: string;
  farmerId: string;
  productId: string;
  quantityKg: number;
  pricePerKg: number;
  totalAmount: number;
  collectionDate: string;
  statementId?: string;
  notes?: string;
}

export interface TraderRelationship {
  id: string;
  traderName: string;
  businessName: string;
  stallNumber: string;
  marketId: string;
  phone: string;
  settlementType: SettlementType;
  commissionPercent: number;
  agreedTransportFee: number;
  avatarUrl?: string;
}

export interface DamageReviewImage {
  id: string;
  dataUrl: string;
  name: string;
  productId?: string;
  uploadedAt: string;
}

export interface CollectionStatement {
  id: string;
  statementCode: string;
  collectorId: string;
  collectorName: string;
  collectorArea: string;
  collectorAvatarUrl?: string;
  traderId: string;
  marketId: string;
  date: string;
  status: CollectionStatus;
  items: {
    productId: string;
    sentKg: number;
    receivedKg?: number;
    damagedKg?: number;
    qualityGrade?: 'A' | 'B' | 'C';
    farmerUnitPrice: number;
    agreedBuyPrice?: number;
  }[];
  totalEstimatedValue: number;
  discrepancyNote?: string;
  damageImages?: DamageReviewImage[];
  sentAt: string;
  confirmedAt?: string;
  farmerCount?: number;
}

export interface TraderSaleRecord {
  id: string;
  statementId?: string;
  productId: string;
  date: string;
  soldKg: number;
  sellingPricePerKg: number;
  unsoldKg: number;
  damagedKg: number;
  expenses: number;
  grossSales: number;
  estimatedCost: number;
  estimatedProfit: number;
}

export interface LedgerTransaction {
  id: string;
  direction: 'trader_to_collector' | 'collector_to_farmer';
  partyId: string;
  partyName: string;
  amount: number;
  method: PaymentMethod;
  date: string;
  reference: string;
  verified: boolean;
  note?: string;
}

export interface Notice {
  id: string;
  scope: 'nationwide' | 'district' | 'market';
  marketId?: string;
  district?: string;
  title: string;
  description: string;
  effectiveDate: string;
  publishedDate: string;
  authorRole: 'trader' | 'admin';
  authorName: string;
}

export interface UserAccount {
  id: string;
  name: string;
  role: 'collector' | 'trader' | 'admin';
  email?: string;
  phone: string;
  region: string;
  marketId: string;
  status: 'approved' | 'pending' | 'suspended';
  assignedTraderId?: string;
  assignedTraderName?: string;
  joinedDate: string;
  avatarUrl?: string;
}

export interface TraderDirectoryEntry {
  traderId: string;
  traderName: string;
  businessName: string;
  stallNumber: string;
  marketId: string;
  settlementType: SettlementType;
  commissionPercent: number;
  agreedTransportFee: number;
  isActive: boolean;
  avatarUrl?: string;
}

export interface UserProfileDoc {
  uid: string;
  name: string;
  role: AppRole;
  region: string;
  marketId: string;
  status: 'approved' | 'pending' | 'suspended';
  assignedTraderId?: string;
  assignedTraderName?: string;
  joinedDate: string;
  avatarUrl?: string;
}

export interface UserPrivateDoc {
  uid: string;
  email: string;
  phone: string;
}

export interface SettlementConfig {
  statementId: string;
  type: SettlementType;
  grossSales: number;
  commissionPercent: number;
  expenses: number;
  agreedPricePerKg?: number;
  confirmedQtyKg?: number;
  negotiatedDeduction?: number;
}
