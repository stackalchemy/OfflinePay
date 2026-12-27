
import { apiRequest } from "./api";
import { getDeviceKeyPair } from "../storage/keyStorage";
import { exportDevicePublicKey } from "../crypto/deviceCrypto";

export async function registerCurrentDevice(deviceName) {
    const keyPair = await getDeviceKeyPair();

    if (!keyPair) {
        throw new Error("Device keys not found. Generate keys first.");
    }

    const publicKey = await exportDevicePublicKey(keyPair.publicKey);

    return await apiRequest("/devices/register", {
        method: "POST",
        body: JSON.stringify({
            deviceName,
            publicKey,
        }),
    });
}

export async function getMyDevices() {
    return await apiRequest("/devices",{method:"GET"});
}
export async function revokeDevice(deviceIdentifier) {
    return await apiRequest(
        `/devices/${encodeURIComponent(deviceIdentifier)}`,
        {
            method: "DELETE",
        }
    );
}