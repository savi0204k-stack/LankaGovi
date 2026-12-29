import { AlertCircle, CheckCircle2, Clock, Send, AlertTriangle, CloudOff } from 'lucide-react';
import type { CollectionStatus, PaymentStatus } from '../../types';
import type { Translations } from '../../data/translations';

export function PaymentStatusBadge({
  status,
  t,
}: {
  status: PaymentStatus;
  t: Translations;
}) {
  const config = {
    paid: {
      icon: CheckCircle2,
      label: t.paid,
      cls: 'text-[#0D4A2B] bg-[#E1EEE5]',
    },
    partial: {
      icon: Clock,
      label: t.partial,
      cls: 'text-[#8C5200] bg-[#FDF1D6]',
    },
    pending: {
      icon: Clock,
      label: t.pending,
      cls: 'text-[#8C5200] bg-[#FDF1D6]',
    },
    unpaid: {
      icon: AlertCircle,
      label: t.unpaid,
      cls: 'text-[#A32020] bg-[#FDE8E8]',
    },
  }[status];

  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${config.cls}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {config.label}
    </span>
  );
}

export function CollectionStatusLabel({
  status,
  t,
}: {
  status: CollectionStatus;
  t: Translations;
}) {
  const config = {
    draft: {
      icon: Clock,
      label: t.draft,
      cls: 'text-[#3F5749] bg-[#E9F0EB]',
    },
    queued_offline: {
      icon: CloudOff,
      label: t.queued_offline,
      cls: 'text-[#8C5200] bg-[#FDF1D6]',
    },
    sent: {
      icon: Send,
      label: t.sent,
      cls: 'text-[#0D4A2B] bg-[#E1EEE5]',
    },
    received: {
      icon: Clock,
      label: t.received,
      cls: 'text-[#8C5200] bg-[#FDF1D6]',
    },
    confirmed: {
      icon: CheckCircle2,
      label: t.confirmed,
      cls: 'text-[#0D4A2B] bg-[#E1EEE5]',
    },
    discrepancy: {
      icon: AlertTriangle,
      label: t.discrepancy,
      cls: 'text-[#A32020] bg-[#FDE8E8]',
    },
  }[status];

  const Icon = config.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 ${config.cls}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {config.label}
    </span>
  );
}
