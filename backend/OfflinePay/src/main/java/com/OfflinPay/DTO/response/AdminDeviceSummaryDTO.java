package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.DeviceStatus;

import java.time.LocalDateTime;

public record AdminDeviceSummaryDTO(
        String deviceIdentifier,
        String deviceName,
        Long ownerId,
        String ownerEmail,
        DeviceStatus status,
        LocalDateTime registeredAt
) {
}
