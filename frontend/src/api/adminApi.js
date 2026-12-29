/**
 * Admin API — Pending Backend Confirmation
 *
 * Note: Frontend role checks are strictly for UI visibility.
 * Backend Spring Security authorization remains authoritative.
 */
export const ADMIN_API_STATUS = {
  confirmed: false,
  note: 'Pending backend confirmation (admin overview endpoints).',
};

function notConfirmed(operation) {
  return Promise.reject({
    status: 501,
    message: `${operation} endpoint is pending backend confirmation.`,
    fieldErrors: {},
    isNetworkError: false,
    isUnauthorized: false,
  });
}

export const adminApi = {
  getOverview() {
    return notConfirmed('Admin Overview');
  },
  getUsers() {
    return notConfirmed('Admin Users List');
  },
  getWallets() {
    return notConfirmed('Admin Wallets List');
  },
  getTransactions() {
    return notConfirmed('Admin Transactions List');
  },
  getDevices() {
    return notConfirmed('Admin Devices List');
  },
  getAuthorizations() {
    return notConfirmed('Admin Authorizations List');
  },
};
