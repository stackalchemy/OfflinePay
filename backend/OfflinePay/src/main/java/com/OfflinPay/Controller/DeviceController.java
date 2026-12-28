
package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.DeviceRegistrationRequestDTO;
import com.OfflinPay.DTO.response.DevicePublicKeyResponseDTO;
import com.OfflinPay.DTO.response.DeviceRegistrationResponseDTO;
import com.OfflinPay.Entity.Device;
import com.OfflinPay.Service.DeviceService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/devices")
public class DeviceController {

    private final DeviceService deviceService;

    public DeviceController(DeviceService deviceService) {
        this.deviceService = deviceService;
    }

    @PostMapping("/register")
    public ResponseEntity<DeviceRegistrationResponseDTO> registerDevice(
            @Valid @RequestBody DeviceRegistrationRequestDTO request,
            Authentication authentication) {

        String email = authentication.getName();

        Device device = deviceService.registerDevice(
                email,
                request.getDeviceName(),
                request.getPublicKey()
        );

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(DeviceRegistrationResponseDTO.fromEntity(device));
    }

    @DeleteMapping("/{deviceIdentifier}")
    public ResponseEntity<DeviceRegistrationResponseDTO> revokeDevice(
            @PathVariable String deviceIdentifier,
            Authentication authentication) {

        Device device = deviceService.revokeDevice(
                authentication.getName(),
                deviceIdentifier
        );

        return ResponseEntity.ok(
                DeviceRegistrationResponseDTO.fromEntity(device)
        );
    }


    @GetMapping
    public ResponseEntity<List<DeviceRegistrationResponseDTO>> getMyDevices(
            Authentication authentication) {

        List<DeviceRegistrationResponseDTO> devices =
                deviceService.getMyDevices(authentication.getName())
                        .stream()
                        .map(DeviceRegistrationResponseDTO::fromEntity)
                        .toList();

        return ResponseEntity.ok(devices);
    }

    @GetMapping("/{deviceIdentifier}")
    public ResponseEntity<DeviceRegistrationResponseDTO> getMyDevice(
            @PathVariable String deviceIdentifier,
            Authentication authentication) {

        Device device = deviceService.getMyDevice(
                authentication.getName(),
                deviceIdentifier
        );

        return ResponseEntity.ok(
                DeviceRegistrationResponseDTO.fromEntity(device)
        );
    }

    @GetMapping("/{deviceIdentifier}/public-key")
    public ResponseEntity<DevicePublicKeyResponseDTO> getDevicePublicKey(
            @PathVariable String deviceIdentifier) {

        Device device = deviceService.getActiveDevicePublicKey(deviceIdentifier);

        return ResponseEntity.ok(
                DevicePublicKeyResponseDTO.fromEntity(device)
        );
    }


}
