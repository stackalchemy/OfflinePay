
package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.Device;
import com.OfflinPay.Entity.DeviceStatus;

public class DevicePublicKeyResponseDTO {

    private String deviceIdentifier;
    private String publicKey;
    private DeviceStatus status;

    public DevicePublicKeyResponseDTO(
            String deviceIdentifier,
            String publicKey,
            DeviceStatus status) {

        this.deviceIdentifier = deviceIdentifier;
        this.publicKey = publicKey;
        this.status = status;
    }

    public static DevicePublicKeyResponseDTO fromEntity(Device device) {
        return new DevicePublicKeyResponseDTO(
                device.getDeviceIdentifier(),
                device.getPublicKey(),
                device.getStatus()
        );
    }

    public String getDeviceIdentifier() {
        return deviceIdentifier;
    }

    public String getPublicKey() {
        return publicKey;
    }

    public DeviceStatus getStatus() {
        return status;
    }
}
