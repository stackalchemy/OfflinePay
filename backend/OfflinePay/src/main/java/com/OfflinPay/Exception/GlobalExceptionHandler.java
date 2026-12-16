package com.OfflinPay.Exception;


import com.OfflinPay.DTO.ValidationExceptionResponseDTO;
import com.OfflinPay.DTO.response.ExceptionForResourceNotFound;
import com.OfflinPay.DTO.response.ExceptionforDuplicate;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.cglib.core.Local;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {



    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ExceptionForResourceNotFound>handleResourceNotFoundException
                                                                             (ResourceNotFoundException ex,
                                                                                 HttpServletRequest request){

        ExceptionForResourceNotFound resourceNotFoundException=new ExceptionForResourceNotFound(
                ex.getMessage(),
                LocalDateTime.now(),
                HttpStatus.NOT_FOUND.value(),
                HttpStatus.NOT_FOUND.getReasonPhrase(),
                request.getRequestURI());

        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(resourceNotFoundException);
    }



    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ValidationExceptionResponseDTO> handleValidException(MethodArgumentNotValidException ex,
                                                                               HttpServletRequest request){

        Map<String,String> fieldErrors=new HashMap<>();

        ex.getBindingResult()
                .getFieldErrors()
                .forEach(error->fieldErrors.put(error.getField(),error.getDefaultMessage()));


        ValidationExceptionResponseDTO errorResponse=new ValidationExceptionResponseDTO(
                LocalDateTime.now(),
                HttpStatus.BAD_REQUEST.value(),
                HttpStatus.BAD_REQUEST.getReasonPhrase(),
                "Validation Failed",
                request.getRequestURI(),
                fieldErrors
        );

        return ResponseEntity
                .status(HttpStatus.BAD_REQUEST)
                .body(errorResponse);
    }

    @ExceptionHandler(DuplicateResourceException.class)
    public ResponseEntity<ExceptionforDuplicate>handleDuplicateResourceException(DuplicateResourceException ex,
                                                                                 HttpServletRequest request){

               ExceptionforDuplicate exceptionforDuplicate=new ExceptionforDuplicate(
                       LocalDateTime.now(),
                       HttpStatus.CONFLICT.value(),
                       HttpStatus.CONFLICT.getReasonPhrase(),
                       ex.getMessage(),
                       request.getRequestURI()
               );

               return ResponseEntity.status(HttpStatus.CONFLICT)
                       .body(exceptionforDuplicate);
    }





    @ExceptionHandler(Exception.class)
    public ResponseEntity<String>handleGenericException(Exception ex){

        ex.printStackTrace();
        return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body("something went wrong ");
    }
}
