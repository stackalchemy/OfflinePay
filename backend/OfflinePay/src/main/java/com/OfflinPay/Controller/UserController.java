package com.OfflinPay.Controller;

import com.OfflinPay.DTO.request.UserCreateRequest;
import com.OfflinPay.DTO.response.UserCreateResponse;
import com.OfflinPay.Service.UserService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private UserService userservice;

    public UserController(UserService userservice) {
        this.userservice = userservice;
    }

    @PostMapping
    public ResponseEntity<UserCreateResponse> createUser(@RequestBody
                                                             @Valid  UserCreateRequest userCreateRequest){
        UserCreateResponse userResponse=userservice.createUser(userCreateRequest);

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(userResponse);
    }

}
