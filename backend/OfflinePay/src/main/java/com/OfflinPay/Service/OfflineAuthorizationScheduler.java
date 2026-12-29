
package com.OfflinPay.Service;

import com.OfflinPay.Entity.OfflineAuthorization;
import com.OfflinPay.Entity.OfflineAuthorizationStatus;
import com.OfflinPay.Repository.OfflineAuthorizationRepository;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;

@Component
public class OfflineAuthorizationScheduler {

    private final OfflineAuthorizationRepository authorizationRepository;
    private final OfflineAuthorizationService authorizationService;

    public OfflineAuthorizationScheduler(
            OfflineAuthorizationRepository authorizationRepository,
            OfflineAuthorizationService authorizationService) {

        this.authorizationRepository = authorizationRepository;
        this.authorizationService = authorizationService;
    }

    @Scheduled(fixedDelay = 60000)
    public void processExpiredAuthorizations() {

        List<OfflineAuthorization> expiredAuthorizations =
                authorizationRepository
                        .findByStatusAndExpiresAtLessThanEqual(
                                OfflineAuthorizationStatus.ACTIVE,
                                LocalDateTime.now(ZoneOffset.UTC)
                        );

        for (OfflineAuthorization authorization : expiredAuthorizations) {
            authorizationService.expireAuthorization(
                    authorization.getAuthorizationId()
            );
        }
    }
}
