import { axiosClient } from './axiosClient';

/**
 * Auth API — Confirmed Spring Boot Endpoints
 *
 * - POST /auth/login  { email, password } -> { accessToken, ... }
 * - POST /users       { fullName, email, phoneNumber, password } -> UserCreateResponse
 *
 * Pending backend confirmation:
 * - GET /auth/me (current user profile & role)
 * - POST /auth/refresh
 * - POST /auth/logout
 */
export const authApi = {
  async login({ email, password }) {
    const response = await axiosClient.post('/auth/login', {
      email: email.trim(),
      password,
    });
    if (!response.data?.accessToken) {
      throw {
        status: response.status,
        message: 'Server response did not include an accessToken.',
        fieldErrors: {},
        isNetworkError: false,
        isUnauthorized: false,
      };
    }
    return response.data;
  },

  async register({ fullName, email, phoneNumber, password }) {
    const response = await axiosClient.post('/users', {
      fullName: fullName.trim(),
      email: email.trim(),
      phoneNumber: phoneNumber.trim(),
      password,
    });
    return response.data;
  },
};
