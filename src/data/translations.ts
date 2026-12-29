import type { Language } from '../types';

export interface Translations {
  tagline: string;
  demoNotice: string;
  roleCollector: string;
  roleTrader: string;
  roleAdmin: string;
  navHome: string;
  navPrices: string;
  navFarmers: string;
  navPayments: string;
  greetingMorning: string;
  addFarmer: string;
  newFarmer: string;
  editFarmer: string;
  recordCollection: string;
  recordPayment: string;
  sendTodayCollection: string;
  statementSent: string;
  regularTrader: string;
  todayCollected: string;
  collectionValue: string;
  farmersVisited: string;
  estimatedProfit: string;
  marketAnnouncements: string;
  searchProduce: string;
  searchFarmers: string;
  allMarkets: string;
  allProduce: string;
  vegetables: string;
  fruits: string;
  wholesalePrice: string;
  retailPrice: string;
  estimatedTomorrow: string;
  estimateLabel: string;
  noResults: string;
  totalOwed: string;
  amountPaid: string;
  amountReceived: string;
  remainingBalance: string;
  collectorToFarmers: string;
  traderToCollector: string;
  paymentHistory: string;
  save: string;
  cancel: string;
  paid: string;
  partial: string;
  pending: string;
  unpaid: string;
  draft: string;
  queued_offline: string;
  sent: string;
  received: string;
  confirmed: string;
  discrepancy: string;
}

export const TRANSLATIONS: Record<Language, Translations> = {
  en: {
    tagline: 'Simple first, smart inside.',
    demoNotice: 'Synced with LankaGovi Server · Offline ready',
    roleCollector: 'Collector',
    roleTrader: 'Trader',
    roleAdmin: 'Admin',
    navHome: 'Home',
    navPrices: 'Prices',
    navFarmers: 'Farmers',
    navPayments: 'Payments',
    greetingMorning: 'Good morning',
    addFarmer: 'Add farmer',
    newFarmer: 'New farmer',
    editFarmer: 'Edit farmer',
    recordCollection: 'Record collection',
    recordPayment: 'Record payment',
    sendTodayCollection: "Send today's list",
    statementSent: 'List up to date',
    regularTrader: 'Regular Trader',
    todayCollected: 'Collected today',
    collectionValue: 'Collection value',
    farmersVisited: 'Farmers visited',
    estimatedProfit: 'Est. profit',
    marketAnnouncements: 'Market notices',
    searchProduce: 'Search vegetables or fruits...',
    searchFarmers: 'Search farmers by name or village...',
    allMarkets: 'All markets',
    allProduce: 'All',
    vegetables: 'Vegetables',
    fruits: 'Fruits',
    wholesalePrice: 'Wholesale',
    retailPrice: 'Retail',
    estimatedTomorrow: 'Est. tomorrow',
    estimateLabel: 'Trend estimate',
    noResults: 'No matching items found.',
    totalOwed: 'Total owed',
    amountPaid: 'Amount paid',
    amountReceived: 'Amount received',
    remainingBalance: 'Remaining balance',
    collectorToFarmers: 'Farmer Payouts',
    traderToCollector: 'Trader Settlements',
    paymentHistory: 'Payment history',
    save: 'Save',
    cancel: 'Cancel',
    paid: 'Paid',
    partial: 'Partial',
    pending: 'Pending',
    unpaid: 'Unpaid',
    draft: 'Draft',
    queued_offline: 'Queued offline',
    sent: 'Sent',
    received: 'Received',
    confirmed: 'Confirmed',
    discrepancy: 'Discrepancy',
  },
  si: {
    tagline: 'සරලයි, බුද්ධිමත්.',
    demoNotice: 'LankaGovi සේවාදායකය සමඟ සමමුහුර්තයි · අන්තර්ජාලය නැතිවත් ක්‍රියා කරයි',
    roleCollector: 'එකතු කරන්නා',
    roleTrader: 'වෙළෙන්දා',
    roleAdmin: 'පරිපාලක',
    navHome: 'මුල් පිටුව',
    navPrices: 'මිල ගණන්',
    navFarmers: 'ගොවීන්',
    navPayments: 'ගෙවීම්',
    greetingMorning: 'සුභ උදෑසනක්',
    addFarmer: 'ගොවියා එක් කරන්න',
    newFarmer: 'නව ගොවියෙක්',
    editFarmer: 'ගොවි විස්තර සංස්කරණය',
    recordCollection: 'එකතු කිරීම සටහන් කරන්න',
    recordPayment: 'ගෙවීම සටහන් කරන්න',
    sendTodayCollection: 'අද ලැයිස්තුව යවන්න',
    statementSent: 'ලැයිස්තුව යාවත්කාලීනයි',
    regularTrader: 'නිත්‍ය වෙළෙන්දා',
    todayCollected: 'අද එකතු කළ ප්‍රමාණය',
    collectionValue: 'එකතු කිරීමේ වටිනාකම',
    farmersVisited: 'හමු වූ ගොවීන්',
    estimatedProfit: 'ඇස්තමේන්තුගත ලාභය',
    marketAnnouncements: 'වෙළඳපොළ නිවේදන',
    searchProduce: 'එළවළු හෝ පලතුරු සොයන්න...',
    searchFarmers: 'නමින් හෝ ගමින් ගොවීන් සොයන්න...',
    allMarkets: 'සියලු වෙළඳපොළවල්',
    allProduce: 'සියල්ල',
    vegetables: 'එළවළු',
    fruits: 'පලතුරු',
    wholesalePrice: 'තොග මිල',
    retailPrice: 'සිල්ලර මිල',
    estimatedTomorrow: 'හෙට ඇස්තමේන්තුව',
    estimateLabel: 'ප්‍රවණතා ඇස්තමේන්තුව',
    noResults: 'ගැලපෙන දත්ත හමු නොවීය.',
    totalOwed: 'ගෙවීමට ඇති මුළු මුදල',
    amountPaid: 'ගෙවූ මුදල',
    amountReceived: 'ලැබුණු මුදල',
    remainingBalance: 'ඉතිරි මුදල',
    collectorToFarmers: 'ගොවි ගෙවීම්',
    traderToCollector: 'වෙළඳ ගෙවීම්',
    paymentHistory: 'ගෙවීම් ඉතිහාසය',
    save: 'සුරකින්න',
    cancel: 'අවලංගු කරන්න',
    paid: 'ගෙවා ඇත',
    partial: 'කොටසක් ගෙවා ඇත',
    pending: 'තහවුරු වෙමින්',
    unpaid: 'නොගෙවූ',
    draft: 'කෙටුම්පත',
    queued_offline: 'නොබැඳි පෝලිමේ',
    sent: 'යවන ලදී',
    received: 'ලැබුණි',
    confirmed: 'තහවුරුයි',
    discrepancy: 'වෙනසක් ඇත',
  },
  ta: {
    tagline: 'எளிமையானது, புத்திசாலி.',
    demoNotice: 'LankaGovi சேவையகத்துடன் ஒத்திசைக்கப்பட்டது · ஆஃப்லைன் ஆதரவு',
    roleCollector: 'சேகரிப்பாளர்',
    roleTrader: 'வியாபாரி',
    roleAdmin: 'நிர்வாகி',
    navHome: 'முகப்பு',
    navPrices: 'விலைகள்',
    navFarmers: 'விவசாயிகள்',
    navPayments: 'கொடுப்பனவுகள்',
    greetingMorning: 'காலை வணக்கம்',
    addFarmer: 'விவசாயி சேர்க்க',
    newFarmer: 'புதிய விவசாயி',
    editFarmer: 'விவசாயி விவரங்களைத் திருத்து',
    recordCollection: 'சேகரிப்பைப் பதிவு செய்க',
    recordPayment: 'கொடுப்பனவைப் பதிவு செய்க',
    sendTodayCollection: 'இன்றைய பட்டியல் அனுப்பு',
    statementSent: 'பட்டியல் புதுப்பிப்பில் உள்ளது',
    regularTrader: 'வழக்கமான வியாபாரி',
    todayCollected: 'இன்று சேகரித்தது',
    collectionValue: 'சேகரிப்பு மதிப்பு',
    farmersVisited: 'சந்தித்த விவசாயிகள்',
    estimatedProfit: 'மதிப்பிடப்பட்ட இலாபம்',
    marketAnnouncements: 'சந்தை அறிவிப்புகள்',
    searchProduce: 'காய்கறிகள் அல்லது பழங்களைத் தேடு...',
    searchFarmers: 'பெயர் அல்லது கிராமம் மூலம் தேடு...',
    allMarkets: 'அனைத்து சந்தைகள்',
    allProduce: 'அனைத்தும்',
    vegetables: 'காய்கறிகள்',
    fruits: 'பழங்கள்',
    wholesalePrice: 'மொத்த விலை',
    retailPrice: 'சில்லறை விலை',
    estimatedTomorrow: 'நாளை மதிப்பீடு',
    estimateLabel: 'போக்கு மதிப்பீடு',
    noResults: 'பொருத்தமானவை ஏதுமில்லை.',
    totalOwed: 'மொத்த பாக்கி',
    amountPaid: 'செலுத்திய தொகை',
    amountReceived: 'பெற்ற தொகை',
    remainingBalance: 'மீதித் தொகை',
    collectorToFarmers: 'விவசாயி கொடுப்பனவுகள்',
    traderToCollector: 'வியாபாரி தீர்வுகள்',
    paymentHistory: 'கொடுப்பனவு வரலாறு',
    save: 'சேமி',
    cancel: 'ரத்து செய்க',
    paid: 'செலுத்தப்பட்டது',
    partial: 'பகுதி செலுத்தப்பட்டது',
    pending: 'நிலுவையில்',
    unpaid: 'செலுத்தப்படவில்லை',
    draft: 'வரைவு',
    queued_offline: 'ஆஃப்லைனில் உள்ளது',
    sent: 'அனுப்பப்பட்டது',
    received: 'பெறப்பட்டது',
    confirmed: 'உறுதிப்படுத்தப்பட்டது',
    discrepancy: 'வேறுபாடு உள்ளது',
  },
};
