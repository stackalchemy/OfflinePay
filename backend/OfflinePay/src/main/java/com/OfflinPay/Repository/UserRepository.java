package com.OfflinPay.Repository;

import com.OfflinPay.Entity.User;
import com.OfflinPay.Entity.UserStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User,Long> {


    //check whether email exist
    boolean existsByEmail(String email);

    //check whether phone number exist
    boolean existsByPhoneNumber(String phoneNumber);

   boolean existsByphoneNumberAndIdNot(String phoneNumber, Long Id);

    //update student from id
    //check whether mail exist
    boolean existsByEmailAndIdNot(String email, Long Id);


    //find user by email
    Optional<User>findByEmail(String email);

    long countByStatus(UserStatus status);

    @Query(
            value = "SELECT u FROM User u LEFT JOIN FETCH u.account ORDER BY u.id ASC",
            countQuery = "SELECT COUNT(u) FROM User u"
    )
    Page<User> findAllWithAccount(Pageable pageable);
}
