import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowLeftRight,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  XCircle,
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
import { useNetwork } from '../../context/NetworkContext';
import { useNotification } from '../../context/NotificationContext';
import { adminApi } from '../../api/adminApi';
import { DEMO_ADMIN_DATA } from '../../services/offline/demoStore';
import {
  formatCurrency,
  formatDateTime,
  formatRelativeExpiry,
  truncateId,
} from '../../utils/formatters';
import { EMAIL_REGEX, PHONE_REGEX, validateAmount } from '../../utils/validators';
import { Card, CardHeader, StatCard } from '../../components/common/Card';
import { Badge, DemoBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';

const PAGE_SIZE = 20;

const EMPTY_PAGE = {
  content: [],
  totalElements: 0,
  totalPages: 0,
  number: 0,
  size: PAGE_SIZE,
  first: true,
  last: true,
};

function userStatusTone(status) {
  if (status === 'ACTIVE') return 'success';
  if (status === 'PENDING') return 'warning';
  return 'danger';
}

function accountStatusTone(status) {
  if (status === 'ACTIVE') return 'success';
  if (status === 'BLOCKED') return 'warning';
  return 'danger';
}

function txStatusTone(status) {
  if (status === 'SUCCESS') return 'success';
  if (status === 'PENDING') return 'warning';
  return 'danger';
}

function deviceStatusTone(status) {
  if (status === 'ACTIVE') return 'success';
  if (status === 'REVOKED') return 'danger';
  return 'warning';
}

function authStatusTone(status) {
  if (status === 'ACTIVE') return 'success';
  if (status === 'EXHAUSTED') return 'warning';
  if (status === 'REVOKED') return 'danger';
  return 'neutral';
}

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'users', label: 'Users & Accounts', icon: Users },
  { id: 'transactions', label: 'Transactions', icon: ArrowLeftRight },
  { id: 'devices', label: 'Devices', icon: Smartphone },
  { id: 'authorizations', label: 'Authorizations', icon: KeyRound },
];

function PaginationControls({ pageData, loading, onPageChange }) {
  const totalElements = pageData?.totalElements ?? 0;
  const totalPages = pageData?.totalPages ?? 0;
  const current = pageData?.number ?? 0;

  if (totalElements === 0 && totalPages === 0) return null;

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
      <span>
        Page <strong>{current + 1}</strong> of <strong>{Math.max(1, totalPages)}</strong> ·{' '}
        {totalElements} total record{totalElements === 1 ? '' : 's'}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={ChevronLeft}
          disabled={loading || pageData?.first || current <= 0}
          onClick={() => onPageChange(current - 1)}
        >
          Previous
        </Button>
        <Button
          variant="secondary"
          size="sm"
          disabled={loading || pageData?.last || current + 1 >= totalPages}
          onClick={() => onPageChange(current + 1)}
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function SectionState({ loading, error, isEmpty, emptyIcon, emptyTitle, emptyDescription, onRetry, children }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
        Loading live data…
      </div>
    );
  }
  if (error) {
    return (
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800"
        role="alert"
      >
        <span>{error}</span>
        {onRetry && (
          <Button variant="secondary" size="sm" icon={RefreshCw} onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    );
  }
  if (isEmpty) {
    return <EmptyState icon={emptyIcon} title={emptyTitle} description={emptyDescription} />;
  }
  return children;
}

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

  if (isDemoMode) {
    return <DemoAdminDashboard />;
  }

  return <LiveAdminDashboard />;
}

function LiveAdminDashboard() {
  const { user: currentUser } = useAuth();
  const { isOnline } = useNetwork();
  const { notify } = useNotification();

  const [activeTab, setActiveTab] = useState('overview');

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');

  const [usersPage, setUsersPage] = useState(EMPTY_PAGE);
  const [usersPageIndex, setUsersPageIndex] = useState(0);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');

  const [txPage, setTxPage] = useState(EMPTY_PAGE);
  const [txPageIndex, setTxPageIndex] = useState(0);
  const [txLoading, setTxLoading] = useState(true);
  const [txError, setTxError] = useState('');

  const [devicesPage, setDevicesPage] = useState(EMPTY_PAGE);
  const [devicesPageIndex, setDevicesPageIndex] = useState(0);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState('');

  const [authsPage, setAuthsPage] = useState(EMPTY_PAGE);
  const [authsPageIndex, setAuthsPageIndex] = useState(0);
  const [authsLoading, setAuthsLoading] = useState(true);
  const [authsError, setAuthsError] = useState('');

  // Manage User & Account modal state
  const [selectedUserRow, setSelectedUserRow] = useState(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [detailUser, setDetailUser] = useState(null);
  const [detailAccount, setDetailAccount] = useState(null);
  const [editForm, setEditForm] = useState({ fullName: '', email: '', phoneNumber: '' });
  const [editErrors, setEditErrors] = useState({});
  const [editSaving, setEditSaving] = useState(false);
  const [fundAmount, setFundAmount] = useState('');
  const [fundError, setFundError] = useState('');

  // Shared confirmation dialog for all destructive / financial admin actions
  const [confirmState, setConfirmState] = useState(null);
  const [actionBusy, setActionBusy] = useState(false);

  const isCurrentAdminRow = (row) => {
    if (!row || !currentUser) return false;
    if (currentUser.email && row.email) {
      return currentUser.email.toLowerCase() === String(row.email).toLowerCase();
    }
    return currentUser.id !== undefined && String(currentUser.id) === String(row.id);
  };

  const fetchOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError('');
    try {
      const data = await adminApi.getOverview();
      setOverview(data);
    } catch (err) {
      setOverview(null);
      setOverviewError(err?.message || 'Unable to load admin overview statistics.');
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const fetchUsers = useCallback(async (page = 0) => {
    setUsersLoading(true);
    setUsersError('');
    try {
      const data = await adminApi.getUsers({ page, size: PAGE_SIZE });
      setUsersPage(data);
      setUsersPageIndex(data.number);
    } catch (err) {
      setUsersPage(EMPTY_PAGE);
      setUsersError(err?.message || 'Unable to load users list.');
    } finally {
      setUsersLoading(false);
    }
  }, []);

  const fetchTransactions = useCallback(async (page = 0) => {
    setTxLoading(true);
    setTxError('');
    try {
      const data = await adminApi.getTransactions({ page, size: PAGE_SIZE });
      setTxPage(data);
      setTxPageIndex(data.number);
    } catch (err) {
      setTxPage(EMPTY_PAGE);
      setTxError(err?.message || 'Unable to load transactions list.');
    } finally {
      setTxLoading(false);
    }
  }, []);

  const fetchDevices = useCallback(async (page = 0) => {
    setDevicesLoading(true);
    setDevicesError('');
    try {
      const data = await adminApi.getDevices({ page, size: PAGE_SIZE });
      setDevicesPage(data);
      setDevicesPageIndex(data.number);
    } catch (err) {
      setDevicesPage(EMPTY_PAGE);
      setDevicesError(err?.message || 'Unable to load devices list.');
    } finally {
      setDevicesLoading(false);
    }
  }, []);

  const fetchAuthorizations = useCallback(async (page = 0) => {
    setAuthsLoading(true);
    setAuthsError('');
    try {
      const data = await adminApi.getAuthorizations({ page, size: PAGE_SIZE });
      setAuthsPage(data);
      setAuthsPageIndex(data.number);
    } catch (err) {
      setAuthsPage(EMPTY_PAGE);
      setAuthsError(err?.message || 'Unable to load authorizations list.');
    } finally {
      setAuthsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    fetchUsers(0);
    fetchTransactions(0);
    fetchDevices(0);
    fetchAuthorizations(0);
  }, [fetchOverview, fetchUsers, fetchTransactions, fetchDevices, fetchAuthorizations]);

  const handleRefreshAll = () => {
    fetchOverview();
    fetchUsers(usersPageIndex);
    fetchTransactions(txPageIndex);
    fetchDevices(devicesPageIndex);
    fetchAuthorizations(authsPageIndex);
  };

  const openManageModal = async (row) => {
    setSelectedUserRow(row);
    setDetailUser(null);
    setDetailAccount(null);
    setModalError('');
    setEditErrors({});
    setFundAmount('');
    setFundError('');
    setModalLoading(true);
    try {
      const [userRes, accRes] = await Promise.all([
        adminApi.getUserById(row.id),
        row.accountId ? adminApi.getAccountById(row.accountId) : Promise.resolve(null),
      ]);
      setDetailUser(userRes);
      setDetailAccount(accRes);
      setEditForm({
        fullName: userRes?.fullName || '',
        email: userRes?.email || '',
        phoneNumber: userRes?.phoneNumber || '',
      });
    } catch (err) {
      setModalError(err?.message || 'Unable to load user and account details.');
    } finally {
      setModalLoading(false);
    }
  };

  const closeManageModal = () => {
    if (actionBusy || editSaving) return;
    setSelectedUserRow(null);
    setDetailUser(null);
    setDetailAccount(null);
    setModalError('');
    setEditErrors({});
    setFundAmount('');
    setFundError('');
  };

  const refreshModalAndLists = async (userRow) => {
    const tasks = [fetchOverview(), fetchUsers(usersPageIndex)];
    if (userRow?.id) {
      tasks.push(
        adminApi.getUserById(userRow.id).then((u) => {
          setDetailUser(u);
          setEditForm({
            fullName: u?.fullName || '',
            email: u?.email || '',
            phoneNumber: u?.phoneNumber || '',
          });
        }).catch(() => {})
      );
    }
    if (userRow?.accountId) {
      tasks.push(
        adminApi.getAccountById(userRow.accountId).then((a) => setDetailAccount(a)).catch(() => {})
      );
    }
    await Promise.all(tasks);
  };

  const handleSaveUser = async (e) => {
    e.preventDefault();
    if (!detailUser || editSaving || actionBusy) return;

    const fullName = editForm.fullName.trim();
    const email = editForm.email.trim();
    const phoneNumber = editForm.phoneNumber.trim();
    const isSelf = isCurrentAdminRow(detailUser);

    const errors = {};
    if (!fullName && !email && !phoneNumber) {
      errors.form = 'Provide at least one field to update.';
    }
    if (fullName && fullName.length > 100) {
      errors.fullName = 'Full name cannot exceed 100 characters.';
    }
    if (email && (email.length > 100 || !EMAIL_REGEX.test(email))) {
      errors.email = 'Enter a valid email address (max 100 characters).';
    }
    if (phoneNumber && !PHONE_REGEX.test(phoneNumber)) {
      errors.phoneNumber = 'Enter a valid 10-digit Indian mobile number starting with 6–9.';
    }

    const payload = {};
    if (fullName && fullName !== detailUser.fullName) payload.fullName = fullName;
    if (!isSelf && email && email !== detailUser.email) payload.email = email;
    if (phoneNumber && phoneNumber !== detailUser.phoneNumber) payload.phoneNumber = phoneNumber;

    if (Object.keys(errors).length === 0 && Object.keys(payload).length === 0) {
      errors.form = 'No changes detected.';
    }

    setEditErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setEditSaving(true);
    try {
      const updated = await adminApi.updateUser(detailUser.id, payload);
      setDetailUser(updated);
      notify({
        title: 'User updated',
        message: `${updated.fullName || updated.email} profile saved.`,
        tone: 'success',
      });
      await Promise.all([fetchUsers(usersPageIndex), fetchOverview()]);
    } catch (err) {
      if (err?.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
        setEditErrors(err.fieldErrors);
      } else {
        setEditErrors({ form: err?.message || 'Failed to update user.' });
      }
      notify({
        title: 'Update failed',
        message: err?.message || 'Unable to save user changes.',
        tone: 'danger',
      });
    } finally {
      setEditSaving(false);
    }
  };

  const handleRequestFund = (e) => {
    e.preventDefault();
    setFundError('');
    if (!detailAccount) return;

    const err = validateAmount(fundAmount, { min: 0.01, label: 'Funding amount' });
    if (err) {
      setFundError(err);
      return;
    }

    const amountNum = Number(Number(fundAmount).toFixed(2));
    const currentBal = Number(detailAccount.balance ?? 0);
    setConfirmState({
      type: 'FUND_ACCOUNT',
      title: 'Confirm Account Funding',
      message: 'This credits funds directly into the user main account. Confirm before proceeding.',
      confirmLabel: 'Confirm Funding',
      variant: 'primary',
      details: [
        { label: 'Account Number', value: detailAccount.accountNumber || '—' },
        { label: 'Current Balance', value: formatCurrency(currentBal) },
        { label: 'Funding Amount', value: formatCurrency(amountNum) },
        { label: 'Projected Balance', value: formatCurrency(currentBal + amountNum) },
      ],
      target: { accountId: detailAccount.id, amount: amountNum },
    });
  };

  const handleExecuteConfirm = async () => {
    if (!confirmState || actionBusy) return;
    setActionBusy(true);
    try {
      const { type, target } = confirmState;
      if (type === 'DEACTIVATE_USER') {
        const msg = await adminApi.deactivateUser(target.userId);
        notify({ title: 'User deactivated', message: msg, tone: 'warning' });
        await refreshModalAndLists(selectedUserRow);
      } else if (type === 'BLOCK_ACCOUNT') {
        await adminApi.blockAccount(target.accountId);
        notify({ title: 'Account blocked', message: 'Account status set to BLOCKED.', tone: 'warning' });
        await refreshModalAndLists(selectedUserRow);
      } else if (type === 'UNBLOCK_ACCOUNT') {
        await adminApi.unblockAccount(target.accountId);
        notify({ title: 'Account unblocked', message: 'Account status restored to ACTIVE.', tone: 'success' });
        await refreshModalAndLists(selectedUserRow);
      } else if (type === 'CLOSE_ACCOUNT') {
        await adminApi.closeAccount(target.accountId);
        notify({ title: 'Account closed', message: 'Account has been permanently CLOSED.', tone: 'danger' });
        await refreshModalAndLists(selectedUserRow);
      } else if (type === 'FUND_ACCOUNT') {
        await adminApi.fundAccount({ accountId: target.accountId, amount: target.amount });
        setFundAmount('');
        setFundError('');
        notify({
          title: 'Account funded',
          message: `${formatCurrency(target.amount)} credited to the account.`,
          tone: 'success',
        });
        await refreshModalAndLists(selectedUserRow);
      } else if (type === 'REVOKE_DEVICE') {
        await adminApi.revokeDevice(target.deviceIdentifier);
        notify({
          title: 'Device revoked',
          message: `${target.deviceName || target.deviceIdentifier} revoked and unused authorizations released.`,
          tone: 'warning',
        });
        await Promise.all([
          fetchDevices(devicesPageIndex),
          fetchAuthorizations(authsPageIndex),
          fetchOverview(),
          fetchUsers(usersPageIndex),
        ]);
      } else if (type === 'REVOKE_AUTH') {
        await adminApi.revokeAuthorization(target.authorizationId);
        notify({
          title: 'Authorization revoked',
          message: 'Unused reserved wallet balance has been released.',
          tone: 'warning',
        });
        await Promise.all([
          fetchAuthorizations(authsPageIndex),
          fetchOverview(),
          fetchUsers(usersPageIndex),
        ]);
      }
      setConfirmState(null);
    } catch (err) {
      notify({
        title: 'Action failed',
        message: err?.message || 'Unable to complete administrative action.',
        tone: 'danger',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const anyLoading =
    overviewLoading || usersLoading || txLoading || devicesLoading || authsLoading;
  const managingSelf = isCurrentAdminRow(detailUser || selectedUserRow);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-950">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
          <span>
            <strong>Live Admin Console:</strong> Data and actions use Spring Boot{' '}
            <code className="font-mono">/api/v1/admin/**</code> (enforced by{' '}
            <code className="font-mono">ROLE_ADMIN</code>). Passwords, public keys, and private keys are never displayed.
          </span>
        </div>
        <Button
          variant="secondary"
          size="sm"
          icon={RefreshCw}
          loading={anyLoading}
          disabled={!isOnline || actionBusy}
          onClick={handleRefreshAll}
        >
          Refresh All
        </Button>
      </div>

      {/* Simple Navigation Tabs */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
        {ADMIN_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors sm:text-sm ${
                isActive
                  ? 'bg-navy-900 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">System Overview</h2>
            <Badge tone="success" dot>Live</Badge>
          </div>

          {overviewLoading && !overview ? (
            <Card>
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                Loading overview metrics…
              </div>
            </Card>
          ) : overviewError ? (
            <Card>
              <div
                className="flex flex-wrap items-center justify-between gap-3 text-xs text-rose-800"
                role="alert"
              >
                <span>{overviewError}</span>
                <Button variant="secondary" size="sm" icon={RefreshCw} onClick={fetchOverview}>
                  Retry
                </Button>
              </div>
            </Card>
          ) : overview ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <StatCard label="Total Users" value={overview.totalUsers} icon={Users} accent="navy" />
              <StatCard label="Active Users" value={overview.activeUsers} icon={UserCheck} accent="emerald" />
              <StatCard label="Active Accounts" value={overview.activeAccounts} icon={ShieldCheck} accent="brand" />
              <StatCard label="Blocked Accounts" value={overview.blockedAccounts} icon={Ban} accent="amber" />
              <StatCard
                label="Total Offline Wallet Balance"
                value={formatCurrency(overview.totalWalletFloat)}
                icon={Wallet}
                accent="navy"
              />
              <StatCard
                label="Reserved Wallet Balance"
                value={formatCurrency(overview.totalReservedFloat)}
                icon={Lock}
                accent="amber"
              />
              <StatCard label="Active Devices" value={overview.activeDevices} icon={Smartphone} accent="emerald" />
              <StatCard label="Revoked Devices" value={overview.revokedDevices} icon={ShieldAlert} accent="rose" />
              <StatCard label="Active Authorizations" value={overview.activeAuthorizations} icon={KeyRound} accent="brand" />
              <StatCard label="Pending Payments" value={overview.pendingPayments} icon={Clock} accent="amber" />
              <StatCard label="Successful Payments" value={overview.successPayments} icon={CheckCircle2} accent="emerald" />
              <StatCard label="Failed Payments" value={overview.failedPayments} icon={XCircle} accent="rose" />
            </div>
          ) : null}
        </section>
      )}

      {/* TAB 2: USERS & ACCOUNTS */}
      {activeTab === 'users' && (
        <Card>
          <CardHeader
            title="Users & Accounts"
            subtitle="Manage profiles, deactivation, account status, and funding"
            action={
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                loading={usersLoading}
                disabled={!isOnline}
                onClick={() => fetchUsers(usersPageIndex)}
              >
                Refresh
              </Button>
            }
          />
          <SectionState
            loading={usersLoading}
            error={usersError}
            isEmpty={usersPage.content.length === 0}
            emptyIcon={Users}
            emptyTitle="No users found"
            emptyDescription="No registered user accounts exist on this page."
            onRetry={() => fetchUsers(usersPageIndex)}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1040px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">User ID</th>
                    <th className="py-2.5 pr-4">Full Name</th>
                    <th className="py-2.5 pr-4">Email</th>
                    <th className="py-2.5 pr-4">Phone</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">User Status</th>
                    <th className="py-2.5 pr-4">Account Number</th>
                    <th className="py-2.5 pr-4">Account Status</th>
                    <th className="py-2.5 pr-4 text-right">Account Balance</th>
                    <th className="py-2.5 pr-4 text-right">Wallet Balance</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersPage.content.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-slate-600">{u.id}</td>
                      <td className="py-3 pr-4 font-medium text-slate-900">
                        {u.fullName || '—'}
                        {isCurrentAdminRow(u) && (
                          <span className="ml-1.5 text-[10px] font-normal text-indigo-600">(You)</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">{u.email || '—'}</td>
                      <td className="py-3 pr-4 font-mono text-slate-600">{u.phoneNumber || '—'}</td>
                      <td className="py-3 pr-4">
                        <Badge tone={u.role === 'ADMIN' ? 'navy' : 'neutral'}>{u.role || '—'}</Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={userStatusTone(u.status)} dot>{u.status || '—'}</Badge>
                      </td>
                      <td className="py-3 pr-4 font-mono text-slate-700">{u.accountNumber || '—'}</td>
                      <td className="py-3 pr-4">
                        {u.accountStatus ? (
                          <Badge tone={accountStatusTone(u.accountStatus)} dot>{u.accountStatus}</Badge>
                        ) : (
                          <span className="text-slate-400">None</span>
                        )}
                      </td>
                      <td className="tabular-nums py-3 pr-4 text-right font-medium text-slate-900">
                        {u.accountBalance !== null ? formatCurrency(u.accountBalance) : '—'}
                      </td>
                      <td className="tabular-nums py-3 pr-4 text-right font-semibold text-slate-900">
                        {u.walletBalance !== null ? formatCurrency(u.walletBalance) : '—'}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={UserCog}
                          disabled={!isOnline || actionBusy}
                          onClick={() => openManageModal(u)}
                        >
                          Manage
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              pageData={usersPage}
              loading={usersLoading}
              onPageChange={fetchUsers}
            />
          </SectionState>
        </Card>
      )}

      {/* TAB 3: TRANSACTIONS */}
      {activeTab === 'transactions' && (
        <Card>
          <CardHeader
            title="Transactions"
            subtitle="Paginated payment transactions across all accounts (most recent first)"
            action={
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                loading={txLoading}
                disabled={!isOnline}
                onClick={() => fetchTransactions(txPageIndex)}
              >
                Refresh
              </Button>
            }
          />
          <SectionState
            loading={txLoading}
            error={txError}
            isEmpty={txPage.content.length === 0}
            emptyIcon={ArrowLeftRight}
            emptyTitle="No transactions yet"
            emptyDescription="Settled, pending, and failed payment transactions will appear here."
            onRetry={() => fetchTransactions(txPageIndex)}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Tx ID</th>
                    <th className="py-2.5 pr-4">Reference</th>
                    <th className="py-2.5 pr-4">Sender Account</th>
                    <th className="py-2.5 pr-4">Receiver Account</th>
                    <th className="py-2.5 pr-4 text-right">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Created At</th>
                    <th className="py-2.5">Completed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {txPage.content.map((tx) => (
                    <tr key={tx.transactionId} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4 font-mono text-slate-600">{tx.transactionId}</td>
                      <td
                        className="py-3 pr-4 font-mono text-slate-700"
                        title={tx.transactionReference || ''}
                      >
                        {truncateId(tx.transactionReference, 10, 6)}
                      </td>
                      <td className="py-3 pr-4 font-mono text-slate-700">{tx.senderAccountNumber || '—'}</td>
                      <td className="py-3 pr-4 font-mono text-slate-700">{tx.receiverAccountNumber || '—'}</td>
                      <td className="tabular-nums py-3 pr-4 text-right font-semibold text-slate-900">
                        {tx.amount !== null ? formatCurrency(tx.amount) : '—'}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={txStatusTone(tx.status)} dot>{tx.status || '—'}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-500">{formatDateTime(tx.createdAt)}</td>
                      <td className="py-3 text-slate-500">
                        {tx.completedAt ? formatDateTime(tx.completedAt) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              pageData={txPage}
              loading={txLoading}
              onPageChange={fetchTransactions}
            />
          </SectionState>
        </Card>
      )}

      {/* TAB 4: DEVICES */}
      {activeTab === 'devices' && (
        <Card>
          <CardHeader
            title="Registered Devices"
            subtitle="Paginated device inventory without exposing cryptographic public keys"
            action={
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                loading={devicesLoading}
                disabled={!isOnline}
                onClick={() => fetchDevices(devicesPageIndex)}
              >
                Refresh
              </Button>
            }
          />
          <SectionState
            loading={devicesLoading}
            error={devicesError}
            isEmpty={devicesPage.content.length === 0}
            emptyIcon={Smartphone}
            emptyTitle="No registered devices"
            emptyDescription="Devices registered by users will appear here."
            onRetry={() => fetchDevices(devicesPageIndex)}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Device Identifier</th>
                    <th className="py-2.5 pr-4">Device Name</th>
                    <th className="py-2.5 pr-4">Owner</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Registered At</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {devicesPage.content.map((d) => (
                    <tr key={d.deviceIdentifier} className="hover:bg-slate-50/70">
                      <td
                        className="py-3 pr-4 font-mono text-slate-700"
                        title={d.deviceIdentifier || ''}
                      >
                        {truncateId(d.deviceIdentifier, 10, 6)}
                      </td>
                      <td className="py-3 pr-4 font-medium text-slate-900">{d.deviceName || '—'}</td>
                      <td className="py-3 pr-4 text-slate-700">
                        <div>{d.ownerEmail || '—'}</div>
                        {d.ownerId !== null && (
                          <div className="font-mono text-[11px] text-slate-400">ID: {d.ownerId}</div>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={deviceStatusTone(d.status)} dot>{d.status || '—'}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-500">{formatDateTime(d.registeredAt)}</td>
                      <td className="py-3 text-right">
                        {d.status === 'ACTIVE' ? (
                          <Button
                            variant="danger"
                            size="sm"
                            icon={Ban}
                            disabled={!isOnline || actionBusy}
                            onClick={() =>
                              setConfirmState({
                                type: 'REVOKE_DEVICE',
                                title: 'Revoke Registered Device',
                                message:
                                  'Active authorizations linked to this device will be revoked or expired, and any unused reserved wallet balance will be released.',
                                confirmLabel: 'Revoke Device',
                                variant: 'danger',
                                details: [
                                  { label: 'Device Name', value: d.deviceName || '—' },
                                  { label: 'Device ID', value: truncateId(d.deviceIdentifier, 10, 6) },
                                  { label: 'Owner', value: d.ownerEmail || '—' },
                                ],
                                target: {
                                  deviceIdentifier: d.deviceIdentifier,
                                  deviceName: d.deviceName,
                                },
                              })
                            }
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              pageData={devicesPage}
              loading={devicesLoading}
              onPageChange={fetchDevices}
            />
          </SectionState>
        </Card>
      )}

      {/* TAB 5: AUTHORIZATIONS */}
      {activeTab === 'authorizations' && (
        <Card>
          <CardHeader
            title="Offline Authorizations"
            subtitle="Paginated spending authorizations across all wallets"
            action={
              <Button
                variant="ghost"
                size="sm"
                icon={RefreshCw}
                loading={authsLoading}
                disabled={!isOnline}
                onClick={() => fetchAuthorizations(authsPageIndex)}
              >
                Refresh
              </Button>
            }
          />
          <SectionState
            loading={authsLoading}
            error={authsError}
            isEmpty={authsPage.content.length === 0}
            emptyIcon={KeyRound}
            emptyTitle="No authorizations found"
            emptyDescription="Offline spending authorizations created by users will appear here."
            onRetry={() => fetchAuthorizations(authsPageIndex)}
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium tracking-wider text-slate-500 uppercase">
                    <th className="py-2.5 pr-4">Authorization ID</th>
                    <th className="py-2.5 pr-4">Device ID</th>
                    <th className="py-2.5 pr-4">Owner</th>
                    <th className="py-2.5 pr-4 text-right">Authorized</th>
                    <th className="py-2.5 pr-4 text-right">Remaining</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Expiry</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {authsPage.content.map((a) => (
                    <tr key={a.authorizationId} className="hover:bg-slate-50/70">
                      <td
                        className="py-3 pr-4 font-mono text-slate-700"
                        title={a.authorizationId || ''}
                      >
                        {truncateId(a.authorizationId, 10, 6)}
                      </td>
                      <td
                        className="py-3 pr-4 font-mono text-slate-600"
                        title={a.deviceIdentifier || ''}
                      >
                        {truncateId(a.deviceIdentifier, 8, 5)}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        <div>{a.ownerEmail || '—'}</div>
                        {a.ownerId !== null && (
                          <div className="font-mono text-[11px] text-slate-400">ID: {a.ownerId}</div>
                        )}
                      </td>
                      <td className="tabular-nums py-3 pr-4 text-right font-medium text-slate-900">
                        {a.authorizedAmount !== null ? formatCurrency(a.authorizedAmount) : '—'}
                      </td>
                      <td className="tabular-nums py-3 pr-4 text-right font-semibold text-emerald-700">
                        {a.remainingAmount !== null ? formatCurrency(a.remainingAmount) : '—'}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge tone={authStatusTone(a.status)} dot>{a.status || '—'}</Badge>
                      </td>
                      <td className="py-3 pr-4 text-slate-500">
                        <div>{formatDateTime(a.expiresAt)}</div>
                        <div className="text-[11px] text-slate-400">
                          {formatRelativeExpiry(a.expiresAt)}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        {a.status === 'ACTIVE' ? (
                          <Button
                            variant="danger"
                            size="sm"
                            icon={Ban}
                            disabled={!isOnline || actionBusy}
                            onClick={() =>
                              setConfirmState({
                                type: 'REVOKE_AUTH',
                                title: 'Revoke Offline Authorization',
                                message:
                                  'This prevents future offline payments under this authorization and releases its unused remaining reserved balance.',
                                confirmLabel: 'Revoke Authorization',
                                variant: 'danger',
                                details: [
                                  { label: 'Authorization ID', value: truncateId(a.authorizationId, 10, 6) },
                                  { label: 'Owner', value: a.ownerEmail || '—' },
                                  { label: 'Remaining to Release', value: formatCurrency(a.remainingAmount ?? 0) },
                                ],
                                target: { authorizationId: a.authorizationId },
                              })
                            }
                          >
                            Revoke
                          </Button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationControls
              pageData={authsPage}
              loading={authsLoading}
              onPageChange={fetchAuthorizations}
            />
          </SectionState>
        </Card>
      )}

      {/* USER & ACCOUNT MANAGEMENT MODAL */}
      <Modal
        open={Boolean(selectedUserRow)}
        onClose={closeManageModal}
        title="Manage User & Account"
        subtitle={
          selectedUserRow
            ? `User ID ${selectedUserRow.id} · Role: ${selectedUserRow.role || '—'}`
            : ''
        }
        size="lg"
      >
        {modalLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
            Loading user and account details…
          </div>
        ) : modalError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
            {modalError}
          </div>
        ) : detailUser ? (
          <div className="space-y-6">
            {/* User Details & Edit Form */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">User Profile</h3>
                  <p className="text-[11px] text-slate-500">
                    Joined {formatDateTime(detailUser.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={selectedUserRow?.role === 'ADMIN' ? 'navy' : 'neutral'}>
                    {selectedUserRow?.role || '—'}
                  </Badge>
                  <Badge tone={userStatusTone(detailUser.status)} dot>
                    {detailUser.status || '—'}
                  </Badge>
                </div>
              </div>

              <form onSubmit={handleSaveUser} className="space-y-3" noValidate>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="admin-edit-name" className="mb-1 block text-xs font-medium text-slate-700">
                      Full Name
                    </label>
                    <input
                      id="admin-edit-name"
                      type="text"
                      disabled={editSaving || actionBusy}
                      value={editForm.fullName}
                      onChange={(e) => {
                        setEditForm((p) => ({ ...p, fullName: e.target.value }));
                        setEditErrors((p) => ({ ...p, fullName: '', form: '' }));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                    />
                    {editErrors.fullName && (
                      <p className="mt-1 text-[11px] text-rose-600">{editErrors.fullName}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="admin-edit-phone" className="mb-1 block text-xs font-medium text-slate-700">
                      Phone Number
                    </label>
                    <input
                      id="admin-edit-phone"
                      type="tel"
                      maxLength={10}
                      disabled={editSaving || actionBusy}
                      value={editForm.phoneNumber}
                      onChange={(e) => {
                        setEditForm((p) => ({ ...p, phoneNumber: e.target.value }));
                        setEditErrors((p) => ({ ...p, phoneNumber: '', form: '' }));
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                    />
                    {editErrors.phoneNumber && (
                      <p className="mt-1 text-[11px] text-rose-600">{editErrors.phoneNumber}</p>
                    )}
                  </div>
                </div>
                <div>
                  <label htmlFor="admin-edit-email" className="mb-1 block text-xs font-medium text-slate-700">
                    Email Address
                  </label>
                  <input
                    id="admin-edit-email"
                    type="email"
                    disabled={editSaving || actionBusy || managingSelf}
                    value={editForm.email}
                    onChange={(e) => {
                      setEditForm((p) => ({ ...p, email: e.target.value }));
                      setEditErrors((p) => ({ ...p, email: '', form: '' }));
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                  />
                  {managingSelf && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Editing your own email is disabled to avoid invalidating your active JWT session.
                    </p>
                  )}
                  {editErrors.email && (
                    <p className="mt-1 text-[11px] text-rose-600">{editErrors.email}</p>
                  )}
                </div>

                {editErrors.form && (
                  <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-700">
                    {editErrors.form}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Button type="submit" size="sm" loading={editSaving} disabled={actionBusy || !isOnline}>
                    Save Changes
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={Ban}
                    disabled={
                      managingSelf ||
                      detailUser.status === 'DEACTIVATED' ||
                      actionBusy ||
                      editSaving ||
                      !isOnline
                    }
                    onClick={() =>
                      setConfirmState({
                        type: 'DEACTIVATE_USER',
                        title: 'Deactivate User',
                        message:
                          'Deactivating this user immediately blocks future sign-ins. Are you sure you want to proceed?',
                        confirmLabel: 'Deactivate User',
                        variant: 'danger',
                        details: [
                          { label: 'User ID', value: String(detailUser.id) },
                          { label: 'Email', value: detailUser.email || '—' },
                          { label: 'Current Status', value: detailUser.status || '—' },
                        ],
                        target: { userId: detailUser.id },
                      })
                    }
                  >
                    {detailUser.status === 'DEACTIVATED'
                      ? 'Already Deactivated'
                      : managingSelf
                        ? 'Cannot Deactivate Self'
                        : 'Deactivate User'}
                  </Button>
                </div>
              </form>
            </div>

            {/* Account Details & Management */}
            <div className="space-y-4 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">Main Account</h3>
                  <p className="text-[11px] text-slate-500">
                    Account status controls and direct administrative funding
                  </p>
                </div>
                {detailAccount && (
                  <Badge tone={accountStatusTone(detailAccount.status)} dot>
                    {detailAccount.status}
                  </Badge>
                )}
              </div>

              {!detailAccount ? (
                <p className="text-xs text-slate-500">No main account linked to this user.</p>
              ) : (
                <>
                  <dl className="grid gap-3 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-slate-500">Account Number</dt>
                      <dd className="mt-0.5 font-mono font-medium text-slate-900">
                        {detailAccount.accountNumber || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Main Balance</dt>
                      <dd className="tabular-nums mt-0.5 font-semibold text-slate-900">
                        {detailAccount.balance !== null ? formatCurrency(detailAccount.balance) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Created At</dt>
                      <dd className="mt-0.5 text-slate-700">{formatDateTime(detailAccount.createdAt)}</dd>
                    </div>
                  </dl>

                  {/* Account Status Actions */}
                  <div className="flex flex-wrap gap-2">
                    {detailAccount.status === 'ACTIVE' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Ban}
                        disabled={managingSelf || actionBusy || !isOnline}
                        onClick={() =>
                          setConfirmState({
                            type: 'BLOCK_ACCOUNT',
                            title: 'Block Main Account',
                            message:
                              'Blocking prevents transfers, wallet loads, and offline settlement until an administrator unblocks the account.',
                            confirmLabel: 'Block Account',
                            variant: 'danger',
                            details: [
                              { label: 'Account Number', value: detailAccount.accountNumber || '—' },
                              { label: 'Owner', value: detailUser.email || '—' },
                            ],
                            target: { accountId: detailAccount.id },
                          })
                        }
                      >
                        {managingSelf ? 'Cannot Block Own Account' : 'Block Account'}
                      </Button>
                    )}

                    {detailAccount.status === 'BLOCKED' && (
                      <Button
                        variant="success"
                        size="sm"
                        icon={CheckCircle2}
                        disabled={actionBusy || !isOnline}
                        onClick={() =>
                          setConfirmState({
                            type: 'UNBLOCK_ACCOUNT',
                            title: 'Unblock Main Account',
                            message: 'Restore this account from BLOCKED back to ACTIVE status?',
                            confirmLabel: 'Unblock Account',
                            variant: 'primary',
                            details: [
                              { label: 'Account Number', value: detailAccount.accountNumber || '—' },
                              { label: 'Owner', value: detailUser.email || '—' },
                            ],
                            target: { accountId: detailAccount.id },
                          })
                        }
                      >
                        Unblock Account
                      </Button>
                    )}

                    {(detailAccount.status === 'ACTIVE' || detailAccount.status === 'BLOCKED') && (
                      <Button
                        variant="danger"
                        size="sm"
                        icon={XCircle}
                        disabled={managingSelf || actionBusy || !isOnline}
                        onClick={() =>
                          setConfirmState({
                            type: 'CLOSE_ACCOUNT',
                            title: 'Close Account (Irreversible)',
                            message:
                              'WARNING: Closing an account is permanent and irreversible. A CLOSED account cannot be unblocked, funded, or used for payments.',
                            confirmLabel: 'Permanently Close',
                            variant: 'danger',
                            details: [
                              { label: 'Account Number', value: detailAccount.accountNumber || '—' },
                              { label: 'Current Balance', value: formatCurrency(detailAccount.balance ?? 0) },
                            ],
                            target: { accountId: detailAccount.id },
                          })
                        }
                      >
                        {managingSelf ? 'Cannot Close Own Account' : 'Close Account'}
                      </Button>
                    )}
                  </div>

                  {/* Fund Account Form (ACTIVE accounts only) */}
                  {detailAccount.status === 'ACTIVE' && (
                    <form
                      onSubmit={handleRequestFund}
                      className="space-y-2 border-t border-slate-100 pt-3"
                    >
                      <label htmlFor="admin-fund-amount" className="block text-xs font-medium text-slate-700">
                        Fund Main Account (INR)
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <input
                          id="admin-fund-amount"
                          type="number"
                          step="0.01"
                          min="0.01"
                          disabled={actionBusy}
                          value={fundAmount}
                          onChange={(e) => {
                            setFundAmount(e.target.value);
                            setFundError('');
                          }}
                          placeholder="e.g. 1000.00"
                          className="w-48 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 tabular-nums focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60"
                        />
                        <Button
                          type="submit"
                          size="sm"
                          icon={ArrowDownLeft}
                          disabled={actionBusy || !isOnline}
                        >
                          Review &amp; Fund
                        </Button>
                      </div>
                      {fundError && <p className="text-[11px] text-rose-600">{fundError}</p>}
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* SHARED CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => {
          if (!actionBusy) setConfirmState(null);
        }}
        onConfirm={handleExecuteConfirm}
        loading={actionBusy}
        variant={confirmState?.variant || 'primary'}
        title={confirmState?.title || 'Confirm Action'}
        message={confirmState?.message || ''}
        details={confirmState?.details || []}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
      />
    </div>
  );
}

function DemoAdminDashboard() {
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
