import React, { useState, useEffect, useCallback } from 'react';
import {
  QrCode,
  Link2,
  Unlink,
  RefreshCw,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Smartphone,
  Lock
} from 'lucide-react';
import api from '../../utils/api';

const WhatsAppGateway = () => {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const fetchStatus = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const res = await api.get('/admin/whatsapp/status');
      setStatusData(res.data || null);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to fetch WhatsApp gateway status.'
      });
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const baileys = statusData?.baileys || null;
  const isBaileys = statusData?.provider === 'baileys';
  const bStatus = baileys?.status;

  // Poll automatically while QR scan or reconnection is in progress
  useEffect(() => {
    if (!isBaileys) return;
    if (bStatus !== 'qr_ready' && bStatus !== 'connecting') return;

    const timer = setInterval(() => {
      fetchStatus({ silent: true });
    }, 2500);

    return () => clearInterval(timer);
  }, [isBaileys, bStatus, fetchStatus]);

  const handleConnect = async () => {
    setConnecting(true);
    setFeedback(null);
    try {
      const res = await api.post('/admin/whatsapp/connect');
      setStatusData((prev) => ({
        ...(prev || {}),
        provider: 'baileys',
        configured: true,
        baileys: res.data?.baileys || prev?.baileys
      }));
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to generate WhatsApp QR code.'
      });
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!window.confirm('Are you sure you want to unlink the connected WhatsApp device? Users will not be able to dispatch WhatsApp reports until an Admin links a device again.')) {
      return;
    }
    setDisconnecting(true);
    setFeedback(null);
    try {
      const res = await api.post('/admin/whatsapp/disconnect');
      setStatusData((prev) => ({
        ...(prev || {}),
        baileys: res.data?.baileys || { status: 'disconnected', connected: false }
      }));
      setFeedback({
        type: 'success',
        text: 'WhatsApp device unlinked successfully.'
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || 'Failed to unlink WhatsApp device.'
      });
    } finally {
      setDisconnecting(false);
    }
  };

  if (loading && !statusData) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-3">
        <Loader2 className="animate-spin text-emerald-600" size={36} />
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
          Loading WhatsApp Gateway...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800/80 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20">
            <Smartphone size={24} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-slate-900 dark:text-white">
                WhatsApp Gateway Control
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                <Lock size={10} /> Admin Only
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Manage the centralized SmartSplit WhatsApp dispatch session. Group members cannot link or unlink devices.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchStatus()}
          className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw size={14} />
          <span>Refresh Status</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center gap-3 text-xs font-semibold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle size={18} className="text-rose-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Active Provider Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Provider</p>
          <p className="text-base font-black text-slate-900 dark:text-white mt-1 capitalize">
            {statusData?.provider || 'Not Configured'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Dispatch Mode</p>
          <p className="text-base font-black text-slate-900 dark:text-white mt-1">
            {statusData?.mode === 'linked_device_qr'
              ? 'Linked Device (QR)'
              : statusData?.mode || 'N/A'}
          </p>
        </div>
        <div className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800/80 rounded-2xl p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Connection State</p>
          <p
            className={`text-base font-black mt-1 ${
              baileys?.connected || (statusData?.configured && !isBaileys)
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {isBaileys
              ? baileys?.connected
                ? 'Connected & Live'
                : baileys?.status === 'qr_ready'
                ? 'Awaiting QR Scan'
                : baileys?.status === 'connecting'
                ? 'Connecting...'
                : 'Disconnected'
              : statusData?.configured
              ? 'API Configured'
              : 'Offline'}
          </p>
        </div>
      </div>

      {/* Baileys Linked-Device Card */}
      {isBaileys && baileys && (
        <div className="bg-white dark:bg-[#16181d] border border-slate-200 dark:border-slate-800/80 rounded-3xl p-6 shadow-xs space-y-5">
          {baileys.isServerless ? (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              Linked-Device QR (Baileys) requires a persistent Node.js server and cannot run inside serverless environments.
            </div>
          ) : baileys.connected ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Link2 size={22} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                      {baileys.connectedUser?.name || 'SmartSplit Linked WhatsApp'}
                    </span>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                      Active
                    </span>
                  </div>
                  <p className="text-xs font-mono font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                    {baileys.connectedUser?.phone || baileys.connectedUser?.id}
                  </p>
                  <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400 mt-1">
                    All verified group members can now dispatch HD financial reports directly via this gateway.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDisconnect}
                disabled={disconnecting}
                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-sm shrink-0"
              >
                {disconnecting ? <Loader2 size={15} className="animate-spin" /> : <Unlink size={15} />}
                <span>Unlink Device</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col md:flex-row items-center gap-6">
              <div className="w-56 h-56 rounded-3xl bg-white border-2 border-slate-200 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
                {baileys.qrDataUrl ? (
                  <img
                    src={baileys.qrDataUrl}
                    alt="Admin WhatsApp Link QR"
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-slate-400 p-4 text-center">
                    {connecting || baileys.status === 'connecting' ? (
                      <>
                        <Loader2 size={32} className="animate-spin text-emerald-600" />
                        <span className="text-xs font-bold">Generating QR Code...</span>
                      </>
                    ) : (
                      <>
                        <QrCode size={40} />
                        <span className="text-xs font-bold">Click Generate QR to Link</span>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-3">
                <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <QrCode size={18} className="text-emerald-600" />
                  Link Organization WhatsApp Device
                </h2>
                <ol className="text-xs space-y-2 list-decimal list-inside text-slate-600 dark:text-slate-300">
                  <li>Open <strong>WhatsApp</strong> on your Admin mobile device</li>
                  <li>Go to <strong>Menu (⋮) / Settings → Linked Devices</strong></li>
                  <li>Tap <strong>Link a Device</strong> and scan the QR code on the left</li>
                </ol>
                {baileys.lastError && (
                  <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    {baileys.lastError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={connecting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-2 cursor-pointer shadow-md shadow-emerald-600/20"
                >
                  {connecting ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                  <span>{baileys.qrDataUrl ? 'Refresh QR Code' : 'Generate QR Code'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Enterprise Security Notice */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
            <ShieldCheck size={18} className="text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-slate-800 dark:text-slate-200">
                Enterprise Access Governance Active
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Device linking/unlinking is restricted to Admin accounts and logged in System Activity Logs. Every outgoing WhatsApp report automatically stamps the authenticated sender&apos;s verified name and server-computed member net balances.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WhatsAppGateway;
