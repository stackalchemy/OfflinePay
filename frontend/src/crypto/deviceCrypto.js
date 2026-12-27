import {
    createUnsignedPaymentPacket,
    createSigningPayload,
} from "../utils/paymentPacket";
/**
 * Generates an ECDSA P-256 device key pair.
 *
 * Private key: non-extractable.
 * Public key: exportable for backend registration.
 */
export async function generateDeviceKeyPair() {
    if (!window.crypto?.subtle) {
        throw new Error(
            "Web Crypto API is not available. Use HTTPS or localhost."
        );
    }

    const keyPair = await window.crypto.subtle.generateKey(
        {
            name: "ECDSA",
            namedCurve: "P-256",
        },
        false,
        ["sign", "verify"]
    );

    return keyPair;
}

/**
 * Signs data using the device's private key.
 */
export async function signData(privateKey, data) {
    const encoder = new TextEncoder();
    const encodedData = encoder.encode(data);

    const signature = await window.crypto.subtle.sign(
        {
            name: "ECDSA",
            hash: "SHA-256",
        },
        privateKey,
        encodedData
    );

    return signature;
}

/**
 * Verifies data using the device's public key.
 */
export async function verifySignature(publicKey, data, signature) {
    const encoder = new TextEncoder();
    const encodedData = encoder.encode(data);

    return await window.crypto.subtle.verify(
        {
            name: "ECDSA",
            hash: "SHA-256",
        },
        publicKey,
        signature,
        encodedData
    );
}

/**
 * Converts signature bytes into Base64.
 */
export function signatureToBase64(signature) {
    const bytes = new Uint8Array(signature);

    let binary = "";

    bytes.forEach((byte) => {
        binary += String.fromCharCode(byte);
    });

    return window.btoa(binary);
}


/**
 * Creates and signs an offline payment packet.
 */
export async function createSignedPaymentPacket(
    paymentDetails,
    privateKey
) {
    const unsignedPacket =
        createUnsignedPaymentPacket(paymentDetails);

    const signingData = createSigningPayload(unsignedPacket);

    const signature = await signData(privateKey, signingData);

    return {
        ...unsignedPacket,
        signature: signatureToBase64(signature),
    };
}

/**
 * Converts Base64 signature back into bytes.
 */
export function base64ToSignature(base64) {
    const binary = window.atob(base64);

    const bytes = new Uint8Array(binary.length);

    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }

    return bytes;
}

/**
 * Verifies a complete signed payment packet.
 */
export async function verifySignedPaymentPacket(
    packet,
    publicKey
) {
    if (!packet || typeof packet.signature !== "string") {
        return false;
    }

    const { signature, ...unsignedPacket } = packet;

    const signingData = createSigningPayload(unsignedPacket);

    const signatureBytes = base64ToSignature(signature);

    return verifySignature(
        publicKey,
        signingData,
        signatureBytes
    );
}

/**
 * Exports the device public key as a JWK object.
 * The private key is never exported.
 */
export async function exportDevicePublicKey(publicKey) {
    if (!publicKey) {
        throw new Error("Device public key is missing.");
    }

    const jwk = await window.crypto.subtle.exportKey(
        "jwk",
        publicKey
    );

    if (
        jwk.kty !== "EC" ||
        jwk.crv !== "P-256" ||
        !jwk.x ||
        !jwk.y ||
        jwk.d
    ) {
        throw new Error("Invalid device public key format.");
    }

    return JSON.stringify(jwk);
}

