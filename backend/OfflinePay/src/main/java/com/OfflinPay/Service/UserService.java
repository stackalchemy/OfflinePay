package com.OfflinPay.Service;
import com.OfflinPay.DTO.request.UserUpdateRequest;
import com.OfflinPay.DTO.response.UserCreateResponse;
import com.OfflinPay.DTO.response.UserProfileResponse;
import com.OfflinPay.Entity.User;
import com.OfflinPay.Entity.UserStatus;
import com.OfflinPay.Exception.DuplicateResourceException;
import com.OfflinPay.Exception.ResourceNotFoundException;
import com.OfflinPay.Repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import com.OfflinPay.DTO.request.UserCreateRequest;

import java.time.LocalDateTime;
import java.util.Optional;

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
    public UserProfileResponse getUserByID(Long Id){
        User user=userRepository.findById(Id)
                .orElseThrow(()->new ResourceNotFoundException(("User not found with id :" + Id)));

      UserProfileResponse ReponseShownToUser= mapToUserProfileRepsponseDto(user);

      return ReponseShownToUser;
    }




    //update user
    public UserProfileResponse updateUser(Long Id,UserUpdateRequest userUpdateRequest) {
        System.out.println(userUpdateRequest.getFullName());
        System.out.println(userUpdateRequest.getEmail());
        System.out.println(userUpdateRequest.getPhoneNumber());

        if(userUpdateRequest.getFullName()==null &&
                userUpdateRequest.getPhoneNumber()==null &&
                userUpdateRequest.getEmail()==null){
            throw new IllegalArgumentException("atleast one field is provided");
        }


        User user=userRepository.findById(Id)
               .orElseThrow(()->new ResourceNotFoundException("user not found"));



       if (userUpdateRequest.getEmail()!=null && userRepository.existsByEmailAndIdNot(userUpdateRequest.getEmail(), Id)) {
                throw new DuplicateResourceException("User with this email : " + userUpdateRequest.getEmail() + "already exist");
            }
        if (userUpdateRequest.getPhoneNumber()!=null && userRepository.existsByphoneNumberAndIdNot(userUpdateRequest.getPhoneNumber(), Id)) {
            throw new DuplicateResourceException("User with this phone Number : " + userUpdateRequest.getPhoneNumber() + "already exist");
        }

        if(userUpdateRequest.getFullName()!=null){
            user.setFullName(userUpdateRequest.getFullName());
        }
        if(userUpdateRequest.getPhoneNumber()!=null){
            user.setPhoneNumber(userUpdateRequest.getPhoneNumber());
        }
        if(userUpdateRequest.getEmail()!=null){
            user.setEmail(userUpdateRequest.getEmail());
        }


       User updatedUser=userRepository.save(user);
        return mapToUserProfileRepsponseDto(updatedUser);
    }

    public String deactivateUser(Long Id){
      Optional<User>user= userRepository.findById(Id);
      if(user.isEmpty()){
          throw new ResourceNotFoundException("Accout is already Deactivated");
      }
      User existingUser=user.get();
      UserStatus status=existingUser.getStatus();
      if(status==UserStatus.DEACTIVATED){
          throw new IllegalStateException();
      }
      existingUser.setStatus(UserStatus.DEACTIVATED);
        userRepository.save(existingUser);
     return "account deactivated";
    }




        private UserProfileResponse mapToUserProfileRepsponseDto(User user){
        UserProfileResponse userProfileResponse=new UserProfileResponse();
           userProfileResponse.setFullName(user.getFullName());
           userProfileResponse.setEmail(user.getEmail());
           userProfileResponse.setId(user.getId());
           userProfileResponse.setPhoneNumber(user.getPhoneNumber());
           userProfileResponse.setStatus(user.getStatus());
           userProfileResponse.setCreatedAt(user.getCreatedAt());
           return userProfileResponse;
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