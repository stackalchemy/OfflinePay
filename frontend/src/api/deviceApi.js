import { axiosClient } from './axiosClient';

/**
 * Device Management API — Confirmed Spring Boot Endpoints
 *
 * - POST   /devices/register                      { deviceName, publicKey }
 * - GET    /devices
 * - DELETE /devices/{deviceIdentifier}
 * - GET    /devices/{deviceIdentifier}/public-key
 *
 * Security: Never send private keys to the backend. Only JWK public keys are exported.
 */
export const deviceApi = {
  async registerDevice({ deviceName, publicKey }) {
    const response = await axiosClient.post('/devices/register', {
      deviceName: deviceName.trim(),
      publicKey,
    });
    return response.data;
  },

  async getMyDevices() {
    const response = await axiosClient.get('/devices');
    return Array.isArray(response.data) ? response.data : [];
  },

  async getMyDevice(deviceIdentifier) {
    const response = await axiosClient.get(
      `/devices/${encodeURIComponent(deviceIdentifier)}`
    );
    return response.data;
  },

  async revokeDevice(deviceIdentifier) {
    const response = await axiosClient.delete(
      `/devices/${encodeURIComponent(deviceIdentifier)}`
    );
    return response.data;
  },

  async getDevicePublicKey(deviceIdentifier) {
    const response = await axiosClient.get(
      `/devices/${encodeURIComponent(deviceIdentifier)}/public-key`
    );
    return response.data;
  },
};
