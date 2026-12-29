import {
  Activity,
  KeyRound,
  ShieldAlert,
  Smartphone,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../../context/AuthContext';
import { DEMO_ADMIN_DATA } from '../../services/offline/demoStore';
import { formatCurrency } from '../../utils/formatters';
import { Card, CardHeader, StatCard } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { EmptyState } from '../../components/common/EmptyState';

export function AdminPage() {
  const { isAdmin, isDemoMode } = useAuth();

  if (!isAdmin) {
    return (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="Admin Access Required"
          description="This view is restricted to ADMIN accounts for UI organization. Backend Spring Security authorization remains authoritative for all protected resources."
        />
      </Card>
    );
  }

  if (!isDemoMode) {
    return (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="Admin Backend Endpoints Not Yet Implemented"
          description="Spring Security reserves /api/v1/admin/** for ROLE_ADMIN, but no admin controllers exist in the current backend yet. Switch to Demonstration Mode to preview the admin layout with simulated data. Live admin data will never be mocked or expose private keys or password hashes."
        />
      </Card>
    );
  }

  const { summary, users, activitySeries } = DEMO_ADMIN_DATA;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Security Notice:</strong> Role-based UI visibility is for convenience only and is not security enforcement. All live admin endpoints require server-side Spring Security verification. Data shown below is simulated for demonstration.
        </span>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Users"
          value={summary.totalUsers}
          sublabel={`${summary.activeAccounts} active accounts`}
          icon={Users}
          accent="navy"
          badge={<DemoBadge />}
        />
        <StatCard
          label="Total Wallet Float"
          value={formatCurrency(summary.totalWalletFloat)}
          sublabel={`Reserved: ${formatCurrency(summary.totalReservedFloat)}`}
          icon={Wallet}
          accent="brand"
        />
        <StatCard
          label="Active Devices"
          value={summary.activeDevices}
          sublabel={`${summary.revokedDevices} revoked`}
          icon={Smartphone}
          accent="emerald"
        />
        <StatCard
          label="Pending Sync Txns"
          value={summary.pendingSyncPayments}
          sublabel={`${summary.settledPayments} settled · ${summary.rejectedPayments} rejected`}
          icon={Activity}
          accent="amber"
        />
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            title="Transaction Status Monitoring"
            subtitle="Daily settled, pending, and rejected offline packets (Demo)"
            action={<DemoBadge />}
          />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activitySeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 10, border: '1px solid #e2e8f0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="settled" name="Settled" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pending" name="Pending" fill="#d97706" radius={[4, 4, 0, 0]} />
                <Bar dataKey="rejected" name="Rejected" fill="#e11d48" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Authorization & Device Health"
            subtitle="System snapshot (Demo)"
          />
          <div className="space-y-3 text-xs">
            {[
              { label: 'Active Authorizations', value: summary.activeAuthorizations, icon: KeyRound, tone: 'success' },
              { label: 'Active Registered Devices', value: summary.activeDevices, icon: Smartphone, tone: 'info' },
              { label: 'Revoked Devices', value: summary.revokedDevices, icon: ShieldAlert, tone: 'danger' },
              { label: 'Settled Offline Payments', value: summary.settledPayments, icon: Activity, tone: 'success' },
              { label: 'Rejected Payments', value: summary.rejectedPayments, icon: ShieldAlert, tone: 'warning' },
            ].map((row) => {
              const Icon = row.icon;
              return (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <Icon className="h-4 w-4 text-slate-400" />
                    {row.label}
                  </span>
                  <Badge tone={row.tone}>{row.value}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Users & Accounts Overview */}
      <Card>
        <CardHeader
          title="Users & Wallet Accounts"
          subtitle="Account statuses, balances, and reserved offline allocations (Demo)"
          action={<DemoBadge />}
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                <th className="py-2.5 pr-4">User</th>
                <th className="py-2.5 pr-4">Account Number</th>
                <th className="py-2.5 pr-4">Role</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4 text-right">Wallet Balance</th>
                <th className="py-2.5 text-right">Reserved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">{u.name}</div>
                    <div className="text-[11px] text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-700">{u.accountNumber}</td>
                  <td className="py-3 pr-4">
                    <Badge tone={u.role === 'ADMIN' ? 'navy' : 'neutral'}>{u.role}</Badge>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge tone={u.status === 'ACTIVE' ? 'success' : 'danger'} dot>
                      {u.status}
                    </Badge>
                  </td>
                  <td className="tabular-nums py-3 pr-4 text-right font-semibold text-slate-900">
                    {formatCurrency(u.walletBalance)}
                  </td>
                  <td className="tabular-nums py-3 text-right text-amber-700">
                    {formatCurrency(u.reserved)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
