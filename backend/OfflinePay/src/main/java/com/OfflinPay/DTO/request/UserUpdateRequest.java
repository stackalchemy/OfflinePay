package com.OfflinPay.DTO.request;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class UserUpdateRequest {


    @Size(max = 100, message = "Name cannot exceed 100 characters")
    private String fullName;

    @Size(max = 100, message = "email cannot exccede 100 characters")
    @Email
    private String Email;

    @Pattern(
            regexp = "^[6-9]\\d{9}$",
            message = "Enter a valid 10-digit Indian mobile number")
    private String PhoneNumber;


    public UserUpdateRequest() {
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName( String fullName) {
        this.fullName = fullName;
    }

    public  String getEmail() {
        return Email;
    }

    public void setEmail( String email) {
        this.Email = email;
    }

    public  String getPhoneNumber() {
        return PhoneNumber;
    }

    public void setPhoneNumber( String phoneNumber) {
        this.PhoneNumber = phoneNumber;
    }
}