package com.OfflinPay.Service;
import com.OfflinPay.DTO.response.UserCreateResponse;
import com.OfflinPay.DTO.response.UserProfileResponse;
import com.OfflinPay.Entity.User;
import com.OfflinPay.Entity.UserStatus;
import com.OfflinPay.Exception.DuplicateResourceException;
import com.OfflinPay.Repository.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import com.OfflinPay.DTO.request.UserCreateRequest;

import java.time.LocalDateTime;

@Service
public class UserService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordencoder;


    public UserService(UserRepository userRepository, PasswordEncoder passwordencoder) {

        this.userRepository = userRepository;
        this.passwordencoder = passwordencoder;
    }

    //create user
    public UserCreateResponse createUser(UserCreateRequest userCreateRequest) {
        if (userRepository.existsByEmail(userCreateRequest.getEmail())) {
            throw new DuplicateResourceException("email "+ userCreateRequest.getEmail()+ "already existed");

        }
        if (userRepository.existsByPhoneNumber(userCreateRequest.getPhoneNumber())) {
            throw new DuplicateResourceException("Phone Number" + userCreateRequest.getPhoneNumber()+ " already existed");

        }

        User user = mapToEntity(userCreateRequest);
        User savedUser = userRepository.save(user);
       
           return mapToDTO(savedUser);


    }

    //get user by id
    public UserProfileResponse getUserByID(Long ID){

    }


    private User mapToEntity(UserCreateRequest req) {

        User user = new User();
        user.setFullName(req.getFullName());
        user.setEmail(req.getEmail());
        user.setPhoneNumber(req.getPhoneNumber());
        user.setPasswordHash(passwordencoder.encode(req.getPassword()));
        user.setCreatedAt(LocalDateTime.now());
        user.setStatus(UserStatus.PENDING);
        return user;
    }
    private UserCreateResponse mapToDTO(User user){
        UserCreateResponse userCreateResponse=new UserCreateResponse();
        userCreateResponse.setFullName(user.getFullName());
        userCreateResponse.setEmail(user.getEmail());
        userCreateResponse.setPhoneNumber(user.getPhoneNumber());
        userCreateResponse.setStatus(user.getStatus());
        userCreateResponse.setId(user.getId());
        userCreateResponse.setCreatedAt(user.getCreatedAt());
        return userCreateResponse;
    }


}