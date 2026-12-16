package com.OfflinPay.Entity;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotNull;
import org.hibernate.validator.constraints.UniqueElements;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name="Accounts")
public class Account {
   
    @NotNull
    @Column(unique = true)
    private String accountNumber;

    @NotNull
    @BigDecimal.ZERO
    private BigDecimal Balance;

    @Enumerated(EnumType.STRING)
    private AccountStatus status;

    @NotNull
    private LocalDateTime createdAt;

    @OneToOne
    @JoinColumn
    private User user;


}
