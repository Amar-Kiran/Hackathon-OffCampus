import React, { useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { useRole } from '@/context/RoleContext';
import { api, extractErrorMessage } from '@/services/api';
import { useToast } from '@/components/shared/Toast';
import { Button } from '@/components/ui/Primitives';
import { getInitials } from '@/utils/format';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BYTES = 5 * 1024 * 1024;

export function ProfilePictureUploader({
  size = 'lg',
}: {
  size?: 'md' | 'lg';
}) {
  const { persona, refreshUser } = useRole();
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      notify('Only JPEG, PNG, WebP, or GIF images are allowed.', 'error');
      return;
    }
    if (file.size > MAX_BYTES) {
      notify('Image must be 5 MB or smaller.', 'error');
      return;
    }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await api.post('/auth/profile-picture', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      notify('Profile picture updated!', 'success');
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to upload profile picture.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!confirm('Remove your profile picture?')) return;
    setBusy(true);
    try {
      await api.delete('/auth/profile-picture');
      await refreshUser();
      notify('Profile picture removed.', 'info');
    } catch (err) {
      notify(extractErrorMessage(err, 'Failed to remove profile picture.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const dim = size === 'lg' ? 'h-20 w-20 text-lg' : 'h-16 w-16 text-base';

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className={`relative flex ${dim} shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-navy-900 font-bold text-white shadow-sm`}>
        {persona?.avatarUrl ? (
          <img
            src={persona.avatarUrl}
            alt={persona.displayName}
            className="h-full w-full object-cover"
          />
        ) : (
          <span>{getInitials(persona?.displayName)}</span>
        )}
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60">
            <Loader2 className="h-5 w-5 animate-spin text-white" />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            <Camera className="h-3.5 w-3.5 text-navy-700" />
            <span>{persona?.avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              disabled={busy}
              onChange={handleFile}
            />
          </label>
          {persona?.avatarUrl && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={handleRemove}
              className="text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove
            </Button>
          )}
        </div>
        <p className="text-[11px] text-slate-400">JPEG, PNG, WebP, or GIF · Max 5 MB</p>
      </div>
    </div>
  );
}
