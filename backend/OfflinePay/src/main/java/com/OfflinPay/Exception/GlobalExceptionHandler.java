package com.OfflinPay.Exception;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import com.OfflinPay.DTO.exceptionResponse.ErrorResponseDTO;
import com.OfflinPay.DTO.exceptionResponse.ValidationExceptionResponseDTO;
import com.OfflinPay.DTO.exceptionResponse.ExceptionForResourceNotFound;
import com.OfflinPay.DTO.exceptionResponse.ExceptionforDuplicate;
import jakarta.servlet.http.HttpServletRequest;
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


    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponseDTO> handleAccessDeniedException(
            AccessDeniedException ex,
            HttpServletRequest request) {

        ErrorResponseDTO error = new ErrorResponseDTO();

        error.setStatus_code(HttpStatus.FORBIDDEN.value());
        error.setError(HttpStatus.FORBIDDEN.getReasonPhrase());
        error.setMessage(ex.getMessage());
        error.setPath(request.getRequestURI());
        error.setTimestamp(LocalDateTime.now());

        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(error);
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<ErrorResponseDTO> handleIllegalStateException(
            IllegalStateException ex,
            HttpServletRequest request) {

        ErrorResponseDTO error = new ErrorResponseDTO();

        error.setStatus_code(HttpStatus.CONFLICT.value());
        error.setError("Conflict");
        error.setMessage(ex.getMessage());
        error.setPath(request.getRequestURI());
        error.setTimestamp(LocalDateTime.now());

        return ResponseEntity.status(HttpStatus.CONFLICT).body(error);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<String> handleIllegalArgumentException(
            IllegalArgumentException ex) {

        return ResponseEntity
                .badRequest()
                .body(ex.getMessage());
    }




    @ExceptionHandler(Exception.class)
    public ResponseEntity<String> handleGenericException(Exception ex) {

        ex.printStackTrace();

        return ResponseEntity
                .status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ex.getClass().getName() + ": " + ex.getMessage());
    }
}
