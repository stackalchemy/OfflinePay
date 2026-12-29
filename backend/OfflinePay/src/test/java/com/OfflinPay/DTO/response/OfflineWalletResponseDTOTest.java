package com.OfflinPay.DTO.response;

import com.OfflinPay.Entity.OfflineWallet;
import com.OfflinPay.Entity.OfflineWalletStatus;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDateTime;

import static org.junit.jupiter.api.Assertions.*;

class OfflineWalletResponseDTOTest {

    @Test
    void fromEntityShouldMapReservedAndAvailableBalance() {
        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(42L);
        wallet.setBalance(new BigDecimal("1200.00"));
        wallet.setReservedBalance(new BigDecimal("350.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);
        LocalDateTime now = LocalDateTime.now();
        wallet.setCreatedAt(now);

        OfflineWalletResponseDTO dto = OfflineWalletResponseDTO.fromEntity(wallet);

        assertEquals(42L, dto.getWalletId());
        assertEquals(0, new BigDecimal("1200.00").compareTo(dto.getBalance()));
        assertEquals(0, new BigDecimal("350.00").compareTo(dto.getReservedBalance()));
        assertEquals(0, new BigDecimal("850.00").compareTo(dto.getAvailableBalance()));
        assertEquals(OfflineWalletStatus.ACTIVE, dto.getStatus());
        assertEquals(now, dto.getCreatedAt());
    }

    @Test
    void fromEntityShouldRejectNegativeReservedBalance() {
        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(1L);
        wallet.setBalance(new BigDecimal("500.00"));
        wallet.setReservedBalance(new BigDecimal("-10.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);

        assertThrows(IllegalStateException.class, () -> OfflineWalletResponseDTO.fromEntity(wallet));
    }

    @Test
    void fromEntityShouldRejectReservedBalanceExceedingWalletBalance() {
        OfflineWallet wallet = new OfflineWallet();
        wallet.setId(1L);
        wallet.setBalance(new BigDecimal("500.00"));
        wallet.setReservedBalance(new BigDecimal("600.00"));
        wallet.setStatus(OfflineWalletStatus.ACTIVE);

        assertThrows(IllegalStateException.class, () -> OfflineWalletResponseDTO.fromEntity(wallet));
    }
}
