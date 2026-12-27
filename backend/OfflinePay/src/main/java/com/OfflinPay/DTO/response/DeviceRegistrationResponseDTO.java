
package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.Device;
import com.OfflinPay.Entity.DeviceStatus;

import java.time.LocalDateTime;

public class DeviceRegistrationResponseDTO {

    private String deviceIdentifier;
    private String deviceName;
    private DeviceStatus status;
    private LocalDateTime registeredAt;

    public DeviceRegistrationResponseDTO(
            String deviceIdentifier,
            String deviceName,
            DeviceStatus status,
            LocalDateTime registeredAt) {

        this.deviceIdentifier = deviceIdentifier;
        this.deviceName = deviceName;
        this.status = status;
        this.registeredAt = registeredAt;
    }

    public static DeviceRegistrationResponseDTO fromEntity(Device device) {
        return new DeviceRegistrationResponseDTO(
                device.getDeviceIdentifier(),
                device.getDeviceName(),
                device.getStatus(),
                device.getRegisteredAt()
        );
    }

    public String getDeviceIdentifier() {
        return deviceIdentifier;
    }

    public String getDeviceName() {
        return deviceName;
    }

    public DeviceStatus getStatus() {
        return status;
    }

    public LocalDateTime getRegisteredAt() {
        return registeredAt;
    }
}
