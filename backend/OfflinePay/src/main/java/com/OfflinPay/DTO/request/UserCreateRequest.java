package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class UserCreateRequest {


    @NotBlank(message="name is required")
    @Size(min = 2, max = 50)
    private String fullName;

    @NotBlank(message = "email is required")
    @Email
    private String email;

    @NotBlank(message = "phoneNumber is required")
    @Pattern(regexp = "^[6-9]\\d{9}$")
    private String phoneNumber;


    @NotBlank(message = "password is required")
    @Size(min = 8, max=15)
    private String password;

    public UserCreateRequest() {
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPhoneNumber() {
        return phoneNumber;
    }

    public void setPhoneNumber(String phoneNumber) {
        this.phoneNumber = phoneNumber;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }
}
