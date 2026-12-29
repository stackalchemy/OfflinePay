import { useEffect, useMemo, useState } from 'react';
import { Calendar, Eye, Filter, RefreshCw, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { transactionService } from '../services/transactionService';
import { StatusBadge } from '../components/common/StatusBadge';
import { TransactionReceiptModal } from '../components/transactions/TransactionReceiptModal';
import { formatCurrency, formatDateTime } from '../utils/formatters';

export function Transactions() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedTxn, setSelectedTxn] = useState(null);

  const loadTransactions = async () => {
    setLoading(true);
    try {
      const data = await transactionService.getAllTransactions(user?.id);
      setTransactions(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, [user?.id]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return transactions.filter((txn) => {
      if (statusFilter !== 'ALL' && txn.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && (txn.type || 'DEBIT') !== typeFilter) return false;

      if (fromDate) {
        const txnDate = new Date(txn.createdAt);
        const start = new Date(`${fromDate}T00:00:00`);
        if (txnDate < start) return false;
      }
      if (toDate) {
        const txnDate = new Date(txn.createdAt);
        const end = new Date(`${toDate}T23:59:59`);
        if (txnDate > end) return false;
      }

      if (query) {
        const haystack = [
          txn.id,
          txn.clientTxnId,
          txn.receiver,
          txn.receiverName,
          txn.receiverHandle,
          txn.senderName,
          txn.note,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });
  }, [transactions, search, statusFilter, typeFilter, fromDate, toDate]);

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('ALL');
    setTypeFilter('ALL');
    setFromDate('');
    setToDate('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Filter Transactions</h2>
            <p className="card-subtitle">
              Search by transaction ID, recipient, note, status, type, or date range
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={resetFilters}>
              Clear Filters
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={loadTransactions} disabled={loading}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px',
          }}
        >
          <div className="form-group">
            <label className="form-label" htmlFor="txn-search">Search</label>
            <div className="input-wrap">
              <span className="input-icon-left"><Search size={15} /></span>
              <input
                id="txn-search"
                type="text"
                className="input input-with-icon"
                placeholder="ID, phone, name, note..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="txn-status">Status</label>
            <div className="input-wrap">
              <span className="input-icon-left"><Filter size={15} /></span>
              <select
                id="txn-status"
                className="select input-with-icon"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILED">FAILED</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="txn-type">Type</label>
            <select
              id="txn-type"
              className="select"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="ALL">All Types</option>
              <option value="DEBIT">DEBIT</option>
              <option value="CREDIT">CREDIT</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="txn-from">From Date</label>
            <div className="input-wrap">
              <span className="input-icon-left"><Calendar size={15} /></span>
              <input
                id="txn-from"
                type="date"
                className="input input-with-icon"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="txn-to">To Date</label>
            <div className="input-wrap">
              <span className="input-icon-left"><Calendar size={15} /></span>
              <input
                id="txn-to"
                type="date"
                className="input input-with-icon"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Ledger & Local Queue Records ({filtered.length})</h2>
            <p className="card-subtitle">Click any row or View Receipt to inspect full metadata</p>
          </div>
        </div>

        {loading ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            Loading transaction history...
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
            No matching transactions found.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Transaction ID</th>
                  <th>Sender / Receiver</th>
                  <th>Type</th>
                  <th>Date & Time</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((txn) => (
                  <tr key={txn.id || txn.clientTxnId}>
                    <td>
                      <div className="mono" style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                        {txn.id || txn.clientTxnId}
                      </div>
                      {txn.isLocalOnly && (
                        <span className="badge badge-warning" style={{ marginTop: '4px', fontSize: '0.7rem' }}>
                          LOCAL QUEUE (UNSYNCED)
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {txn.type === 'CREDIT' ? txn.senderName : txn.receiverName || txn.receiver}
                      </div>
                      <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--color-text-muted)' }}>
                        {txn.type === 'CREDIT' ? txn.senderPhone : txn.receiverHandle || txn.receiver}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-neutral">{txn.type || 'DEBIT'}</span>
                    </td>
                    <td style={{ fontSize: '0.84rem', color: 'var(--color-text-secondary)' }}>
                      {formatDateTime(txn.createdAt)}
                    </td>
                    <td className="tabular" style={{ fontWeight: 700 }}>
                      {txn.type === 'CREDIT' ? '+' : '-'}
                      {formatCurrency(txn.amount)}
                    </td>
                    <td>
                      <StatusBadge status={txn.status} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSelectedTxn(txn)}
                      >
                        <Eye size={14} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <TransactionReceiptModal
        transaction={selectedTxn}
        open={Boolean(selectedTxn)}
        onClose={() => setSelectedTxn(null)}
      />
    </div>
  );
}
