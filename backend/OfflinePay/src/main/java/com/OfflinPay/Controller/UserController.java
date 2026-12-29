package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.UserCreateRequest;
import com.OfflinPay.DTO.request.UserUpdateRequest;
import com.OfflinPay.DTO.response.UserCreateResponse;
import com.OfflinPay.DTO.response.UserProfileResponse;
import com.OfflinPay.Entity.User;
import com.OfflinPay.Service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private UserService userservice;

    public UserController(UserService userservice) {
        this.userservice = userservice;
    }

    //Create Request
    @PostMapping
    public ResponseEntity<UserCreateResponse> createUser(@RequestBody
                                                             @Valid  UserCreateRequest userCreateRequest){
        UserCreateResponse userResponse=userservice.createUser(userCreateRequest);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(userResponse);
    }

    //update request
    @PatchMapping("/{id}")
    public ResponseEntity<UserProfileResponse>updateUser(
            @PathVariable Long id,
            @RequestBody @Valid UserUpdateRequest userUpdateRequest,
            Authentication authentication){

        UserProfileResponse userProfileResponse=userservice.updateUser(
                id,
                userUpdateRequest,
                authentication.getName());
        return ResponseEntity.ok(userProfileResponse);



    }

    //deactivate account
    @PatchMapping("/{Id}/deactivate")
            public ResponseEntity<String> deactivateUser(
                    @PathVariable Long Id,
                    Authentication authentication){
         String message= userservice.deactivateUser(Id, authentication.getName());
        return   ResponseEntity.ok(message);

    }


}
