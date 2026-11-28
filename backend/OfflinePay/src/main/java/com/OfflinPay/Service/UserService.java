package com.OfflinPay.Service;
import com.OfflinPay.Repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class UserService {

    private final UserRepository userRepository;
    private PasswordEncoder passwordencoder;


    public UserService(UserRepository userRepository,PasswordEncoder passwordencoder){

        this.userRepository=userRepository;
        this.passwordencoder= this.passwordencoder;
    }

    //create user
    public createUser(UserRepository userRepository){



    }

}
