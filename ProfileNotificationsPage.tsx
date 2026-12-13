import { Bell, CheckCheck, Save, Upload } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { apiRequest } from '../api/client.ts';
import type { NotificationItem, User } from '../types.ts';

interface ProfileNotificationsPageProps {
  currentUser: User;
  onUserUpdated: (user: User) => void;
  onNotificationsChanged: () => void;
}

export const ProfileNotificationsPage: React.FC<ProfileNotificationsPageProps> = ({
  currentUser,
  onUserUpdated,
  onNotificationsChanged,
}) => {
  const [name, setName] = useState(currentUser.name);
  const [neighborhood, setNeighborhood] = useState(currentUser.neighborhood);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const loadNotifications = () => {
    apiRequest<{ notifications: NotificationItem[] }>('/api/notifications').then((res) => {
      setNotifications(res.notifications);
    });
  };

  useEffect(() => {
    loadNotifications();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    try {
      const formData = new FormData();
      formData.append('name', name);
      formData.append('neighborhood', neighborhood);
      if (avatarFile) {
        formData.append('avatar', avatarFile);
      }
      const res = await apiRequest<{ user: User }>('/api/auth/profile', {
        method: 'PATCH',
        body: formData,
        isFormData: true,
      });
      onUserUpdated(res.user);
      setMsg('Profile updated successfully.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkAllRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    loadNotifications();
    onNotificationsChanged();
  };

  const handleMarkOneRead = async (id: number) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    loadNotifications();
    onNotificationsChanged();
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 self-start">
        <h1 className="text-xl font-bold text-slate-900">User Profile &amp; Photo</h1>

        <div className="flex items-center gap-4">
          {currentUser.avatar_url ? (
            <img
              src={currentUser.avatar_url}
              alt={currentUser.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-cover border border-slate-200"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-[#14532D] flex items-center justify-center font-bold text-lg">
              {currentUser.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <div className="font-bold text-slate-900">{currentUser.name}</div>
            <div className="text-xs text-slate-500 capitalize">
              {currentUser.role} · {currentUser.email}
            </div>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Neighborhood / District</label>
            <input
              type="text"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Profile Photo (JPG/PNG/WebP)</label>
            <label className="flex items-center gap-2 px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-600 cursor-pointer hover:bg-slate-50">
              <Upload className="w-4 h-4 text-slate-500" />
              <span>{avatarFile ? avatarFile.name : 'Choose new profile photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>
          {msg && <div className="text-xs font-medium text-emerald-700">{msg}</div>}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 px-4 bg-[#14532D] hover:bg-[#166534] text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#14532D]" />
            <h2 className="text-base font-semibold text-slate-900">Notifications Feed</h2>
          </div>
          <button
            type="button"
            onClick={handleMarkAllRead}
            className="text-xs font-semibold text-[#14532D] hover:underline flex items-center gap-1"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>Mark All Read</span>
          </button>
        </div>
        <div className="divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No notifications yet.</div>
          ) : (
            notifications.map((n) => (
              <div
                key={n.id}
                className={`p-4 flex items-start justify-between gap-4 ${n.is_read ? 'bg-white' : 'bg-emerald-50/40'}`}
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">{n.title}</div>
                  <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                  <div className="text-[11px] text-slate-400 font-mono mt-1">
                    {new Date(n.created_at + 'Z').toLocaleString()}
                  </div>
                </div>
                {!n.is_read && (
                  <button
                    type="button"
                    onClick={() => handleMarkOneRead(n.id)}
                    className="text-[11px] font-semibold text-[#14532D] hover:underline shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
