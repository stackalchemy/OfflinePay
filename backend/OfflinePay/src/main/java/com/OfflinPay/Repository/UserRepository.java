package com.OfflinPay.Repository;

import com.OfflinPay.Entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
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
}
