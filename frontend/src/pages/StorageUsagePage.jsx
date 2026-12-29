import { useCallback, useEffect, useState } from 'react';
import { HardDrive, Sparkles, Database, Layers } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import DashboardLayout from '../components/layout/DashboardLayout';
import { CardSkeleton } from '../components/common/Skeleton';
import api, { formatBytes } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const COLORS = ['#2563eb', '#4f46e5', '#f59e0b', '#e11d48'];

export default function StorageUsagePage() {
  const { activeTenant } = useAuth();
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const loadUsage = useCallback(async () => {
    if (!activeTenant?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await api.get(`/api/tenants/${activeTenant.id}/usage`);
      setUsage(res.data.data);
    } catch (err) {
      toast.error(err.userMessage);
    } finally {
      setLoading(false);
    }
  }, [activeTenant?.id, toast]);

  useEffect(() => {
    loadUsage();
  }, [loadUsage]);

  const barData = (usage?.breakdownByType || []).map((b) => ({
    format: b.fileType,
    kb: Number((b.bytes / 1024).toFixed(2)),
    files: b.fileCount,
    versions: b.versionCount,
  }));

  const quotaPieData = usage
    ? [
        { name: 'Used', value: usage.usedBytes },
        { name: 'Remaining', value: usage.remainingBytes },
      ]
    : [];

  return (
    <DashboardLayout
      title="Storage Usage & Quota"
      subtitle={`Real-time 15 MB quota accounting for ${activeTenant?.name || 'workspace'}`}
    >
      {loading ? (
        <div className="grid sm:grid-cols-3 gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        usage && (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                  <span>Used Storage</span>
                  <HardDrive className="w-4 h-4 text-blue-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">{usage.usedFormatted}</p>
                <p className="text-xs text-slate-500 mt-1">
                  {usage.usedBytes.toLocaleString()} bytes
                </p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                  <span>Remaining Quota</span>
                  <Database className="w-4 h-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">{usage.remainingFormatted}</p>
                <p className="text-xs text-slate-500 mt-1">Limit: {usage.quotaFormatted}</p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                  <span>Retained Versions</span>
                  <Layers className="w-4 h-4 text-indigo-600" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">{usage.totalVersions}</p>
                <p className="text-xs text-slate-500 mt-1">Across {usage.totalFiles} files</p>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
                  <span>SHA-256 Savings</span>
                  <Sparkles className="w-4 h-4 text-amber-500" />
                </div>
                <p className="text-2xl font-bold text-slate-900 mt-2">
                  {formatBytes(usage.savedByDeduplicationBytes)}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Deduplication: {usage.deduplicationEnabled ? 'Enabled' : 'Disabled'}
                </p>
              </div>
            </div>

            {/* Quota Progress Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-sm font-bold text-slate-900">15 MB Tenant Quota Consumption</h2>
                <span className="text-sm font-bold text-blue-600">{usage.usagePercentage}%</span>
              </div>
              <div className="w-full h-3.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    usage.usagePercentage > 85 ? 'bg-rose-600' : 'bg-blue-600'
                  }`}
                  style={{ width: `${Math.min(100, usage.usagePercentage)}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 mt-2">
                Logical version total: {formatBytes(usage.logicalBytes)} • Unique content
                footprint: {formatBytes(usage.deduplicatedBytes)}
              </p>
            </div>

            {/* Charts */}
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h2 className="text-base font-bold text-slate-900 mb-1">
                  Storage by File Format (KB)
                </h2>
                <p className="text-xs text-slate-500 mb-4">
                  Includes all retained file versions per format
                </p>
                {barData.length === 0 ? (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-500">
                    No files uploaded yet.
                  </div>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={barData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="format" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip formatter={(val) => [`${val} KB`, 'Size']} />
                        <Bar dataKey="kb" fill="#2563eb" radius={[8, 8, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h2 className="text-base font-bold text-slate-900 mb-1">Quota Utilization Split</h2>
                <p className="text-xs text-slate-500 mb-4">Used vs Remaining tenant allowance</p>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={quotaPieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={3}
                      >
                        <Cell fill={COLORS[0]} />
                        <Cell fill="#e2e8f0" />
                      </Pie>
                      <Tooltip formatter={(val) => formatBytes(val)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )
      )}
    </DashboardLayout>
  );
}
