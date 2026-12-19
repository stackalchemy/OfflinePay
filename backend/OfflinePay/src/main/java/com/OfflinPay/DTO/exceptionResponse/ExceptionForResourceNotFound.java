package com.OfflinPay.DTO.exceptionResponse;

import java.time.LocalDateTime;

public class ExceptionForResourceNotFound {
    private LocalDateTime timestamp;
    private int Status_code;
    private String error;
    private String message;
    private String path;

    public ExceptionForResourceNotFound(String message, LocalDateTime timestamp, int status_code, String error, String path) {
        this.message = message;
        this.timestamp = timestamp;
        Status_code = status_code;
        this.error = error;
        this.path = path;
    }

    public LocalDateTime getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(LocalDateTime timestamp) {
        this.timestamp = timestamp;
    }

    public int getStatus_code() {
        return Status_code;
    }

    public void setStatus_code(int status_code) {
        Status_code = status_code;
    }

    public String getError() {
        return error;
    }

    public void setError(String error) {
        this.error = error;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }

    public String getPath() {
        return path;
    }

    public void setPath(String path) {
        this.path = path;
    }
}
