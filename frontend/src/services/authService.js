import { apiRequest } from "./api";

export async function loginUser(email, password) {
    const response = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({
            email,
            password,
        }),
    });

    if (!response?.accessToken) {
        throw new Error("Access token not received from server.");
    }

    localStorage.setItem("accessToken", response.accessToken);

    return response;
}

export function logoutUser() {
    localStorage.removeItem("accessToken");
}

export function isAuthenticated() {
    return Boolean(localStorage.getItem("accessToken"));
}