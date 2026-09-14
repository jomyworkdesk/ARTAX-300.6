import { useState, useEffect } from 'react';
import { FileText, CheckCircle, AlertTriangle, Clock, RefreshCw, Power, ShoppingCart, Undo2 } from 'lucide-react';
import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useSnackbar } from '../components/Snackbar';
import { API_BASE_URL, apiFetch } from '../services/apiService';
import '../Styles/Dashboard.css';

const getDates = (days) => {
  const toDate = new Date();
  const fromDate = new Date();
  fromDate.setDate(toDate.getDate() - days);
  return {
    fromDate: fromDate.toISOString().split('T')[0],
    toDate: toDate.toISOString().split('T')[0]
  };
};

const formatLastSynced = (date = new Date()) =>
  date.toLocaleString('en-AE', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  });

const getTransactionStatus = (status) => {
  const stat = String(status ?? '').trim();
  const upperStat = stat.toUpperCase();

  if (stat === '1') {
    return { label: 'Pending', color: 'warning', chartKey: 'Pending' };
  }

  if (stat === '3' || upperStat === 'SUCCESS') {
    return { label: 'Success', color: 'success', chartKey: 'Success' };
  }

  if (stat === '4' || upperStat === 'ERROR' || upperStat === 'FAILED') {
    return { label: 'Failed', color: 'error', chartKey: 'Failed' };
  }

  return null;
};

const getCurrencyCode = (source) =>
  String(source?.invoice_currency_code ?? source?.InvoiceCurrencyCode ?? '').trim().toUpperCase();

const formatCurrencyAmount = (amount, currencyCode) => {
  if (amount === null || amount === undefined || amount === '') return '-';
  const currency = String(currencyCode || '').trim().toUpperCase();
  const number = Number(amount);
  const formattedAmount = Number.isFinite(number)
    ? number.toLocaleString('en-AE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })
    : amount;

  return currency ? `${currency} ${formattedAmount}` : String(formattedAmount);
};

const Dashboard = () => {
  const snackbar = useSnackbar();
  const [timePeriod, setTimePeriod] = useState(7);
  const [dashboardCounts, setDashboardCounts] = useState({ invoices: {}, creditNotes: {}, purchases: {} });
  const [loading, setLoading] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [autoSendOn, setAutoSendOn] = useState(false);
  const [autoSendSaving, setAutoSendSaving] = useState(false);
  const [lastSynced, setLastSynced] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      const { fromDate, toDate } = getDates(timePeriod);
      const params = new URLSearchParams({ fromDate, toDate });
      
      const invDashRes = await apiFetch(`${API_BASE_URL}/invoice/dashboard?${params.toString()}`);
      const cnDashRes = await apiFetch(`${API_BASE_URL}/creditnote/dashboard?${params.toString()}`);
      const purchaseDashRes = await apiFetch(`${API_BASE_URL}/purchase/dashboard?${params.toString()}`);

      const invData = invDashRes.ok ? await invDashRes.json() : {};
      const cnData = cnDashRes.ok ? await cnDashRes.json() : {};
      const purchaseData = purchaseDashRes.ok ? await purchaseDashRes.json() : {};

      setDashboardCounts({ invoices: invData, creditNotes: cnData, purchases: purchaseData });

      const txParams = new URLSearchParams({ type: 'all', fromDate, toDate });
      const invTxRes = await apiFetch(`${API_BASE_URL}/invoice/getinvoices?${txParams.toString()}`);
      const cnTxRes = await apiFetch(`${API_BASE_URL}/creditnote/getcreditnotes?${txParams.toString()}`);

      const invTxData = invTxRes.ok ? await invTxRes.json() : [];
      const cnTxData = cnTxRes.ok ? await cnTxRes.json() : [];

      const mergedTx = [
        ...(Array.isArray(invTxData) ? invTxData : []).map(inv => ({ ...inv, docTypeLabel: 'Invoice', docType: 4 })),
        ...(Array.isArray(cnTxData) ? cnTxData : []).map(cn => ({ ...cn, docTypeLabel: 'Credit Note', docType: 1 }))
      ].filter(txn => String(txn.Status ?? '').trim() !== '0')
      .sort((a, b) => {
        const qa = Number(a.QueueID || 0);
        const qb = Number(b.QueueID || 0);
        return qb - qa;
      });

      setTransactions(mergedTx);
      setLastSynced(formatLastSynced());
    } catch (err) {
      console.error('Dashboard fetch error:', err);
      snackbar.error('Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [timePeriod]);

  useEffect(() => {
    const fetchAutoSend = async () => {
      try {
        const response = await apiFetch(`${API_BASE_URL}/configure/autosend`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || 'Failed to load auto send setting');
        }

        setAutoSendOn(Number(data.data?.autosend) === 1);
      } catch (err) {
        console.error('Auto send fetch error:', err);
        snackbar.error('Failed to load auto send setting');
      }
    };

    fetchAutoSend();
  }, []);

  const toggleAutoSend = async () => {
    const next = !autoSendOn;
    setAutoSendOn(next);
    setAutoSendSaving(true);

    try {
      const response = await apiFetch(`${API_BASE_URL}/configure/autosend`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ autosend: next ? 1 : 2 })
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || 'Failed to update auto send setting');
      }

      setAutoSendOn(Number(data.data?.autosend) === 1);
      snackbar.success(`Auto send ${next ? 'enabled' : 'disabled'}`);
    } catch (err) {
      console.error('Auto send update error:', err);
      setAutoSendOn(!next);
      snackbar.error(err.message || 'Failed to update auto send setting');
    } finally {
      setAutoSendSaving(false);
    }
  };

  // Calculate KPIs
  const invDash = dashboardCounts.invoices || {};
  const cnDash = dashboardCounts.creditNotes || {};
  const purchaseDash = dashboardCounts.purchases || {};

  const totalInvoices = invDash.total || 0;
  const totalCreditNotes = cnDash.total || 0;
  const totalPurchases = purchaseDash.purchase || 0;
  const totalPurchaseReturns = purchaseDash.purchaseReturn || 0;
  const pending = (invDash.pending || 0) + (cnDash.pending || 0);
  const success = (invDash.success || invDash.received || 0) + (cnDash.success || cnDash.received || 0);
  const failed = (invDash.failed || invDash.error || 0) + (cnDash.failed || cnDash.error || 0);

  const kpis = [
    { 
      title: "Invoices", 
      value: totalInvoices.toLocaleString(), 
      trend: null, 
      icon: <FileText size={20} className="kpi-icon blue" />, 
      color: "blue" 
    },
    { 
      title: "Credit Notes", 
      value: totalCreditNotes.toLocaleString(), 
      trend: null, 
      icon: <FileText size={20} className="kpi-icon indigo" />, 
      color: "indigo" 
    },
   
    { 
      title: "Pending", 
      value: pending.toLocaleString(), 
      trend: null, 
      icon: <Clock size={20} className="kpi-icon purple" />, 
      color: "purple" 
    },
    { 
      title: "Success", 
      value: success.toLocaleString(), 
      trend: null, 
      icon: <CheckCircle size={20} className="kpi-icon green" />, 
      color: "green" 
    },
    { 
      title: "Failed", 
      value: failed.toLocaleString(), 
      trend: null, 
      icon: <AlertTriangle size={20} className="kpi-icon red" />, 
      color: "red" 
    },
     {
      title: "Purchase",
      value: totalPurchases.toLocaleString(),
      trend: null,
      icon: <ShoppingCart size={20} className="kpi-icon teal" />,
      color: "teal"
    },
    {
      title: "Purchase Return",
      value: totalPurchaseReturns.toLocaleString(),
      trend: null,
      icon: <Undo2 size={20} className="kpi-icon amber" />,
      color: "amber"
    }
  ];

  const statusData = [
    { name: 'Pending', value: pending, color: '#f97316' },
    { name: 'Success', value: success, color: 'var(--success)' },
    { name: 'Failed', value: failed, color: 'var(--error)' }
  ];

  const getVolumeData = (txs, days) => {
    let data = [];
    const baseDate = new Date();
    const grouped = txs.reduce((acc, txn) => {
      if (!txn.InvoiceIssueDate) return acc;
      const dateStr = txn.InvoiceIssueDate.split('T')[0];
      if (!acc[dateStr]) {
        acc[dateStr] = { Success: 0, Pending: 0, Failed: 0 };
      }
      const statusInfo = getTransactionStatus(txn.Status);
      if (statusInfo) acc[dateStr][statusInfo.chartKey] += 1;
      return acc;
    }, {});

    if (days <= 14) {
      for(let i = days - 1; i >= 0; i--) {
        let d = new Date(baseDate);
        d.setDate(baseDate.getDate() - i);
        let dateStr = d.toISOString().split('T')[0];
        let label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        let counts = grouped[dateStr] || { Success: 0, Pending: 0, Failed: 0 };
        data.push({ date: label, ...counts });
      }
    } else {
      const intervals = 7;
      const intervalDays = Math.ceil(days / intervals);
      for (let i = intervals - 1; i >= 0; i--) {
        let start = new Date(baseDate);
        start.setDate(baseDate.getDate() - ((i + 1) * intervalDays) + 1);
        let end = new Date(baseDate);
        end.setDate(baseDate.getDate() - (i * intervalDays));
        let label = `${start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
        let intervalCounts = { Success: 0, Pending: 0, Failed: 0 };
        for (let j = 0; j < intervalDays; j++) {
          let d = new Date(start);
          d.setDate(start.getDate() + j);
          let dateStr = d.toISOString().split('T')[0];
          let counts = grouped[dateStr] || { Success: 0, Pending: 0, Failed: 0 };
          intervalCounts.Success += counts.Success;
          intervalCounts.Pending += counts.Pending;
          intervalCounts.Failed += counts.Failed;
        }
        data.push({ date: label, ...intervalCounts });
      }
    }
    return data;
  };

  const volumeData = getVolumeData(transactions, timePeriod);

  const topClients = transactions
    .reduce((acc, txn) => {
      const existing = acc.find(c => c.name === txn.Customer);
      if (existing) {
        existing.invoices += 1;
        existing.volume += Number(txn.InvTotIncl || 0);
        if (existing.currency !== getCurrencyCode(txn)) {
          existing.currency = 'MIXED';
        }
      } else {
        acc.push({
          name: txn.Customer || 'Unknown',
          invoices: 1,
          volume: Number(txn.InvTotIncl || 0),
          currency: getCurrencyCode(txn)
        });
      }
      return acc;
    }, [])
    .sort((a, b) => b.volume - a.volume)
    .slice(0, 4)
    .map(c => ({
      ...c,
      volume: c.currency === 'MIXED'
        ? c.volume.toLocaleString('en-AE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : formatCurrencyAmount(c.volume, c.currency)
    }));

  const recentErrors = transactions
    .filter(txn => String(txn.Status) === '4' || String(txn.Status).toUpperCase() === 'ERROR' || String(txn.Status).toUpperCase() === 'FAILED')
    .map(txn => ({
      id: txn.InvoiceNumber || txn.InvNumber || 'N/A',
      client: txn.Customer || 'Unknown',
      date: txn.InvoiceIssueDate ? txn.InvoiceIssueDate.split('T')[0] : 'N/A',
      type: txn.docTypeLabel,
      error: 'Failed to process document'
    }));

  const recentActivity = transactions
    .map(txn => {
      const statusInfo = getTransactionStatus(txn.Status);

      if (!statusInfo) {
        return null;
      }

      return {
        id: txn.InvoiceNumber || txn.InvNumber || 'N/A',
        client: txn.Customer || 'Unknown',
        date: txn.InvoiceIssueDate ? txn.InvoiceIssueDate.split('T')[0] : 'N/A',
        type: txn.docTypeLabel,
        amount: formatCurrencyAmount(txn.InvTotIncl, getCurrencyCode(txn)),
        status: statusInfo.label,
        color: statusInfo.color
      };
    })
    .filter(Boolean);

  return (
    <div className="dashboard">
      {/* Header and Time Period Toggle */}
      <div className="dashboard-header flex-row justify-between items-center">
        <h1 className="dashboard-title">Dashboard Overview</h1>
        
        <div className="header-actions-right flex-row items-center gap-4">
          <div className="sync-badges flex-row gap-2">
            <button onClick={toggleAutoSend} className={`power-btn ${autoSendOn ? 'on' : 'off'}`} aria-label={autoSendOn ? 'Auto send: On' : 'Auto send: Off'} title={autoSendOn ? 'Auto send: On' : 'Auto send: Off'} disabled={autoSendSaving}>
              {autoSendOn ? (
                <>
                  <Power size={16} />
                  <span className="power-label">Auto Send</span>
                </>
              ) : (
                <>
                  <span className="power-label">Auto Send</span>
                  <Power size={16} />
                </>
              )}
            </button>
            <span className="sync-badge"><Clock size={14} /> Last Synced: {lastSynced || 'Loading...'}</span>
          </div>
          
          <div className="time-toggle">
          {[1, 7, 30, 90, 180].map(days => (
            <button 
              key={days}
              className={`toggle-btn ${timePeriod === days ? 'active' : ''}`}
              onClick={() => setTimePeriod(days)}
            >
              {days}D
            </button>
          ))}
          </div>
          
          <button 
            className="btn-secondary"
            onClick={fetchData}
            disabled={loading}
          >
            <RefreshCw size={18} className={loading ? 'spinning' : ''} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* KPI Cards Section */}
      <div className="kpi-grid">
        {kpis.map((kpi, index) => (
          <div key={index} className="card kpi-card">
            <div className="kpi-header">
              <span className="kpi-title">{kpi.title}</span>
              <div className={`kpi-icon-wrapper bg-${kpi.color}-light`}>
                {kpi.icon}
              </div>
            </div>
            <div className="kpi-body">
              <h2 className="kpi-value">
                {kpi.value}
                {kpi.trend === 'up' && <span className="kpi-trend up">↑</span>}
                {kpi.trend === 'down' && <span className="kpi-trend down">↓</span>}
              </h2>
            </div>
          </div>
        ))}
      </div>

      {/* Main Charts Array */}
      <div className="dashboard-grid">
        {/* Distribution Chart */}
        <div className="card chart-card">
          <h3 className="card-title">Document Status Distribution</h3>
          <div className="pie-chart-container">
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={statusData}
                  cx="50%"
                  cy="50%"
                  innerRadius={70}
                  outerRadius={110}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="none"
                >
                  {statusData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="custom-legend">
              {statusData.map((item, index) => (
                <div key={index} className="legend-item">
                  <div className="legend-label">
                    <span className="legend-dot" style={{ backgroundColor: item.color }}></span>
                    <span className="legend-text">{item.name}</span>
                  </div>
                  <span className="legend-value">{item.value.toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Volume Chart */}
        <div className="card chart-card flex-col align-center">
          <h3 className="card-title">Document Volume ({timePeriod} Days)</h3>
          <div className="bar-chart-container">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={volumeData} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-color)" />
                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} dx={-10} />
                <Tooltip cursor={{ fill: 'var(--bg-surface-hover)' }} />
                <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
                <Bar dataKey="Success" stackId="a" fill="var(--success)" radius={[0, 0, 4, 4]} />
                <Bar dataKey="Pending" stackId="a" fill="#f97316" />
                <Bar dataKey="Failed" stackId="a" fill="var(--error)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Top Clients Module */}
        <div className="card top-clients-card">
          <h3 className="card-title">Top Clients Volume</h3>
          <div className="top-clients-list">
            {topClients.map((client, idx) => (
              <div key={idx} className="client-item">
                <div className="client-info">
                  <span className="client-name">{client.name}</span>
                  <span className="client-invoices">{client.invoices} documents</span>
                </div>
                <div className="client-stats">
                  <span className="client-volume">{client.volume}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="card recent-errors-card">
        <h3 className="card-title">Recent Failed Documents ({timePeriod} Days)</h3>
        <div className="recent-errors-list">
          {recentErrors.map((error, index) => (
            <div key={index} className="error-item">
              <div className="error-item-header">
                <span className="error-id">{error.id}</span>
                <span className="error-client">Client: {error.client}</span>
              </div>
              <div className="error-item-details">
                <span className="error-date">{error.date}</span>
                <span className="error-type badge info-light" style={{ marginRight: '8px' }}>{error.type}</span>
                <span className="error-message badge error-light">{error.error}</span>
              </div>
            </div>
          ))}
          {recentErrors.length === 0 && (
             <div className="error-item" style={{ justifyContent: 'center', color: 'var(--text-secondary)' }}>
                 No failed documents in this period.
             </div>
          )}
        </div>
      </div>
      <div className="card recent-activity-card" style={{ marginTop: '20px', marginBottom: '20px' }}>
        <h3 className="card-title">Recent Activity</h3>
        <div className="table-responsive recent-activity-table-wrapper" style={{ overflowX: 'auto' }}>
          <table className="table" style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse', minWidth: '600px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <th style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontWeight: '600', fontSize: '13px' }}>Document</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontWeight: '600', fontSize: '13px' }}>Client</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontWeight: '600', fontSize: '13px' }}>Date</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontWeight: '600', fontSize: '13px' }}>Amount</th>
                <th style={{ padding: '12px 16px', color: 'var(--text-secondary)', fontWeight: '600', fontSize: '13px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentActivity.map((act, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }} className="table-row-hover">
                  <td style={{ padding: '12px 16px' }}>
                    <div style={{ fontWeight: '500', color: 'var(--text-primary)' }}>{act.id}</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>{act.type}</div>
                  </td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-primary)' }}>{act.client}</td>
                  <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{act.date}</td>
                  <td style={{ padding: '12px 16px', fontWeight: '500', color: 'var(--text-primary)' }}>{act.amount}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span className={`badge ${act.color === 'warning' ? '' : act.color + '-light'}`} 
                          style={act.color === 'warning' ? { backgroundColor: '#fff7ed', color: '#f97316' } : {}}>
                      {act.status}
                    </span>
                  </td>
                </tr>
              ))}
              {recentActivity.length === 0 && (
                 <tr>
                    <td colSpan="5" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-secondary)' }}>No recent activity.</td>
                 </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};

export default Dashboard;
