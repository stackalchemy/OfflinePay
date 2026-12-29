import { apiClient, normalizeApiError } from './api';
import { mockService } from './mockService';

/**
 * Auth Service
 *
 * Real Spring Boot endpoint integrated:
 *   POST /api/v1/users (UserCreateRequest -> UserCreateResponse 201 Created)
 *
 * Note: The inspected Spring Boot backend does not currently implement a /login
 * or /me endpoint in SecurityConfig/Controllers, so login uses the clearly separated
 * mockService while preserving real backend registration when reachable.
 */
export const authService = {
  async registerUser({ fullName, email, phoneNumber, password }, { useMockOnly = false } = {}) {
    const requestDto = {
      fullName: fullName.trim(),
      email: email.trim(),
      phoneNumber: phoneNumber.trim(),
      password,
    };

    if (useMockOnly) {
      const user = await mockService.registerUser(requestDto);
      return { user, source: 'MOCK' };
    }

    try {
      const response = await apiClient.post('/api/v1/users', requestDto);
      // Mirror non-sensitive profile metadata so user can immediately sign in via simulated login
      mockService.registerLocalProfileMirror(response.data);
      return { user: response.data, source: 'BACKEND' };
    } catch (error) {
      const normalized = normalizeApiError(error);
      throw normalized;
    }
  },

  async loginUser({ identifier, password }) {
    const result = await mockService.loginUser({ identifier, password });
    return result;
  },
};
