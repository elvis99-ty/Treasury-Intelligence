import React, { useState } from 'react';
import API from '../api/axios';
import { Megaphone, Plus, Trash2, Power, Clock } from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';

const AdminAnnouncementsPanel = ({
  isDarkMode = false,
  announcements = [],
  onRefresh,
  onNotify,
  setActionLoading,
  setActionMessage,
}) => {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState('feature');
  const [expiresAt, setExpiresAt] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(null);

  const cardBg = isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs';
  const subText = isDarkMode ? 'text-slate-400' : 'text-slate-500';
  const titleText = isDarkMode ? 'text-white' : 'text-slate-900';
  const inputCls = isDarkMode
    ? 'bg-slate-950 border-slate-800 text-white focus:border-blue-500'
    : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-blue-600 focus:bg-white';

  const runAction = async (label, fn) => {
    setActionMessage(label);
    setActionLoading(true);
    try {
      const res = await fn();
      onNotify('success', res?.data?.message || 'Announcement updated.');
      await onRefresh();
    } catch (err) {
      onNotify('error', err.response?.data?.message || 'Announcement action failed.');
    } finally {
      setActionLoading(false);
      setActionMessage('');
    }
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    await runAction('Publishing announcement...', () =>
      API.post('/admin/announcements', {
        title,
        message,
        type,
        expiresAt: expiresAt || null,
      })
    );
    setTitle('');
    setMessage('');
    setExpiresAt('');
  };

  return (
    <div className="space-y-5">
      {/* Publish New Announcement Form */}
      <form onSubmit={handlePublish} className={`p-5 rounded-2xl border space-y-4 ${cardBg}`}>
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-xl border flex items-center justify-center ${
              isDarkMode ? 'bg-slate-950 border-slate-800 text-blue-500' : 'bg-slate-50 border-slate-200 text-blue-600'
            }`}
          >
            <Megaphone size={17} />
          </div>
          <div>
            <h3 className={`text-sm font-bold ${titleText}`}>Broadcast Platform Announcement</h3>
            <p className={`text-xs ${subText}`}>
              Appears as a clean dismissible banner at the top of every logged-in user&apos;s workspace.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Headline *
            </label>
            <input
              type="text"
              required
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. V2 Pro Monthly Budgets Now Live"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
          </div>

          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Tone
            </label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
            >
              <option value="feature">Feature Update</option>
              <option value="info">General Info</option>
              <option value="warning">Important Notice</option>
            </select>
          </div>

          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Auto-Expire (Optional)
            </label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
            Announcement Message *
          </label>
          <textarea
            rows={2}
            required
            maxLength={800}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write a concise update for all Treasury Intelligence users..."
            className={`w-full px-3 py-2 rounded-xl border text-xs outline-none resize-none ${inputCls}`}
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Plus size={14} /> Publish Announcement
          </button>
        </div>
      </form>

      {/* Existing Announcements List */}
      <div className={`rounded-2xl border overflow-hidden ${cardBg}`}>
        <div className={`px-5 py-3.5 border-b ${isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-slate-50'}`}>
          <h4 className={`text-xs font-bold uppercase tracking-wider ${titleText}`}>
            Published Broadcasts ({announcements.length})
          </h4>
        </div>

        {announcements.length === 0 ? (
          <div className={`p-10 text-center text-xs ${subText}`}>
            No announcements published yet.
          </div>
        ) : (
          <div className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
            {announcements.map((ann) => {
              const expired = ann.expiresAt && new Date(ann.expiresAt) < new Date();
              return (
                <div key={ann._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase ${
                          ann.isActive && !expired
                            ? isDarkMode
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : isDarkMode
                            ? 'bg-slate-800 text-slate-400 border-slate-700'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {expired ? 'Expired' : ann.isActive ? 'Live' : 'Paused'}
                      </span>
                      <span className="text-[10px] font-semibold uppercase text-slate-500">{ann.type}</span>
                      <span className={`text-[10px] flex items-center gap-1 ${subText}`}>
                        <Clock size={10} />
                        {new Date(ann.createdAt).toLocaleDateString('en-NG', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                        {ann.expiresAt &&
                          ` · Expires ${new Date(ann.expiresAt).toLocaleDateString('en-NG', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}`}
                      </span>
                    </div>
                    <p className={`text-xs font-bold ${titleText}`}>{ann.title}</p>
                    <p className={`text-xs ${subText}`}>{ann.message}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        runAction(ann.isActive ? 'Pausing announcement...' : 'Activating announcement...', () =>
                          API.put(`/admin/announcements/${ann._id}`, { isActive: !ann.isActive })
                        )
                      }
                      className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 ${
                        isDarkMode
                          ? 'border-slate-700 bg-slate-950 text-slate-200 hover:bg-slate-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Power size={12} />
                      {ann.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(ann)}
                      className={`p-1.5 rounded-xl border ${
                        isDarkMode
                          ? 'border-slate-800 text-slate-400 hover:text-rose-400'
                          : 'border-slate-200 text-slate-500 hover:text-rose-600'
                      }`}
                      title="Delete announcement"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Announcement?"
        message={`Permanently delete "${confirmDelete?.title || ''}"?`}
        confirmText="Delete"
        variant="danger"
        isDarkMode={isDarkMode}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          const target = confirmDelete;
          setConfirmDelete(null);
          runAction('Deleting announcement...', () => API.delete(`/admin/announcements/${target._id}`));
        }}
      />
    </div>
  );
};

export default AdminAnnouncementsPanel;
