
package com.OfflinPay.Repository;

import com.OfflinPay.Entity.Device;
import com.OfflinPay.Entity.DeviceStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import com.OfflinPay.Repository.DeviceRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface DeviceRepository extends JpaRepository<Device, Long> {


    List<Device> findByUserId(Long userId);

    List<Device> findByUserIdAndStatus(Long userId, DeviceStatus status);

    boolean existsByDeviceIdentifier(String deviceIdentifier);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT d FROM Device d
        WHERE d.deviceIdentifier = :deviceIdentifier
        """)
    Optional<Device> findByDeviceIdentifierWithLock(
            @Param("deviceIdentifier") String deviceIdentifier
    );


    Optional<Device> findByDeviceIdentifier(String deviceIdentifier);

    List<Device> findByUserIdAndPublicKey(Long userId, String publicKey);

    long countByStatus(DeviceStatus status);

    @Query(
            value = "SELECT d FROM Device d JOIN FETCH d.user ORDER BY d.registeredAt DESC",
            countQuery = "SELECT COUNT(d) FROM Device d"
    )
    Page<Device> findAllWithOwner(Pageable pageable);

}
