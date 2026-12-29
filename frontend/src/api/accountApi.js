import { axiosClient } from './axiosClient';

/**
 * Account API — Confirmed Spring Boot Endpoint
 *
 * - GET /accounts/me -> AccountCreateResponseDTO
 *   { Id (or id), accountNumber, balance, status, createdAt, userId }
 *
 * Authentication: Handled by axiosClient JWT Bearer interceptor.
 */
export const ACCOUNT_API_STATUS = {
  confirmed: true,
  note: 'GET /api/v1/accounts/me integrated.',
};

export const accountApi = {
  async getMyAccount() {
    const response = await axiosClient.get('/accounts/me');
    const data = response.data;
    if (!data || typeof data !== 'object') {
      throw {
        status: response.status,
        message: 'Backend returned an empty or invalid account response.',
        fieldErrors: {},
        isNetworkError: false,
        isUnauthorized: false,
      };
    }

    return {
      ...data,
      id: data.id ?? data.Id ?? null,
      balance: data.balance !== undefined && data.balance !== null ? Number(data.balance) : null,
    };
  },
};
