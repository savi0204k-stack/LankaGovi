import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { isSafeImageDataUrl } from '../../utils/imageValidation';
import { compressProfilePhotoFile } from '../../utils/imageUpload';
import { useLanguage } from '../../contexts/LanguageContext';

function getInitials(name: string): string {
  const parts = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'LG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface UserAvatarProps {
  name: string;
  avatarUrl?: string;
  sizeClass?: string;
  textClass?: string;
  className?: string;
}

export function UserAvatar({
  name,
  avatarUrl,
  sizeClass = 'w-10 h-10',
  textClass = 'text-xs',
  className = '',
}: UserAvatarProps) {
  const safeSrc = isSafeImageDataUrl(avatarUrl) ? avatarUrl : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [safeSrc]);

  if (safeSrc && !imgFailed) {
    return (
      <img
        src={safeSrc}
        alt={name || 'Profile photo'}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover object-center border border-[#BFD0C3] bg-[#E1EEE5] shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name || 'User initials'}
      className={`${sizeClass} rounded-full bg-[#E1EEE5] text-[#0D4A2B] border border-[#BFD0C3] font-extrabold flex items-center justify-center shrink-0 select-none ${textClass} ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}

interface AvatarPickerProps {
  name: string;
  avatarUrl?: string;
  disabled?: boolean;
  compact?: boolean;
  onUpload: (avatarUrl: string | null) => Promise<{ ok: boolean; error?: string }>;
}

export function AvatarPicker({
  name,
  avatarUrl,
  disabled = false,
  compact = false,
  onUpload,
}: AvatarPickerProps) {
  const { tr } = useLanguage();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const compressed = await compressProfilePhotoFile(file);
      const res = await onUpload(compressed);
      if (!res.ok) {
        setError(tr(res.error || 'Could not save profile photo.'));
      }
    } catch (err) {
      setError(tr(err instanceof Error ? err.message : 'Could not process that image.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setBusy(true);
    try {
      const res = await onUpload(null);
      if (!res.ok) {
        setError(tr(res.error || 'Could not remove photo.'));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => void handleFileChange(e)}
        disabled={disabled || busy}
      />
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || busy}
          aria-label={tr(avatarUrl ? 'Change profile photo' : 'Upload profile photo')}
          className="relative group rounded-full focus-visible:outline-2 focus-visible:outline-[#0D4A2B] focus-visible:outline-offset-2 cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 shrink-0"
        >
          <UserAvatar
            name={name}
            avatarUrl={avatarUrl}
            sizeClass={compact ? 'w-12 h-12' : 'w-14 h-14'}
            textClass={compact ? 'text-sm' : 'text-base'}
          />
          <span
            className={`absolute -bottom-1 -right-1 rounded-full bg-[#0D4A2B] text-white border-2 border-white flex items-center justify-center shadow-sm transition-transform group-hover:scale-105 ${
              compact ? 'w-5 h-5' : 'w-6 h-6'
            }`}
          >
            {busy ? (
              <Loader2 className={compact ? 'w-2.5 h-2.5 animate-spin' : 'w-3 h-3 animate-spin'} aria-hidden="true" />
            ) : (
              <Camera className={compact ? 'w-2.5 h-2.5' : 'w-3 h-3'} aria-hidden="true" />
            )}
          </span>
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={disabled || busy}
              onClick={() => inputRef.current?.click()}
              className="min-h-[34px] px-3 rounded-lg bg-[#E1EEE5] hover:bg-[#CFE2D5] disabled:opacity-60 text-xs font-bold text-[#0D4A2B] cursor-pointer whitespace-nowrap"
            >
              {busy ? tr('Saving…') : avatarUrl ? tr('Change photo') : tr('Add photo')}
            </button>
            {avatarUrl && (
              <button
                type="button"
                disabled={disabled || busy}
                onClick={() => void handleRemove()}
                aria-label={tr('Remove profile photo')}
                className="min-h-[34px] px-2.5 rounded-lg border border-[#D2DFD5] bg-white hover:bg-[#FDE8E8] hover:border-[#F5C2C2] hover:text-[#A32020] disabled:opacity-60 text-xs font-semibold text-[#3F5749] inline-flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{tr('Remove')}</span>
              </button>
            )}
          </div>
          {!compact && (
            <p className="text-[11px] text-[#576D5F]">
              {tr('JPG, PNG or WebP · automatically cropped & resized')}
            </p>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-semibold text-[#A32020]">
          {error}
        </p>
      )}
    </div>
  );
}
