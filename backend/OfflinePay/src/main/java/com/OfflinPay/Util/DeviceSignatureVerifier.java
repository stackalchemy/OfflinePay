
package com.OfflinPay.Util;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigInteger;
import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Base64;

public final class DeviceSignatureVerifier {

    private static final JsonMapper JSON_MAPPER =
            JsonMapper.builder().build();

    private DeviceSignatureVerifier() {
    }

    public static boolean verify(
            String publicKeyJson,
            String signingPayload,
            String signatureBase64
    ) {
        try {
            if (publicKeyJson == null
                    || signingPayload == null
                    || signatureBase64 == null) {
                throw new IllegalArgumentException(
                        "Public key, payload and signature are required."
                );
            }

            PublicKey publicKey = parsePublicKey(publicKeyJson);

            // Inspect the received signature before decoding.
            System.out.println("========== SIGNATURE DIAGNOSTICS ==========");
            System.out.println("SIGNATURE LENGTH: " + signatureBase64.length());
            System.out.println("SIGNATURE VALUE: [" + signatureBase64 + "]");
            System.out.println("SIGNATURE LAST CHARACTERS: "
                    + signatureBase64.substring(
                    Math.max(0, signatureBase64.length() - 8)
            ));

            for (int i = 0; i < signatureBase64.length(); i++) {
                char c = signatureBase64.charAt(i);

                boolean validCharacter =
                        (c >= 'A' && c <= 'Z')
                                || (c >= 'a' && c <= 'z')
                                || (c >= '0' && c <= '9')
                                || c == '+'
                                || c == '/'
                                || c == '=';

                if (!validCharacter) {
                    System.out.println(
                            "INVALID CHARACTER AT INDEX " + i
                                    + ": " + (int) c
                    );
                }
            }

            System.out.println("===========================================");

            String cleanSignature = signatureBase64.trim();

            if (cleanSignature.length() != 88) {
                throw new IllegalArgumentException(
                        "Expected 88 Base64 characters for a 64-byte "
                                + "P-256 signature, received: "
                                + cleanSignature.length()
                );
            }

            byte[] signatureBytes =
                    Base64.getDecoder().decode(cleanSignature);

            if (signatureBytes.length != 64) {
                throw new IllegalArgumentException(
                        "Expected 64 signature bytes, received: "
                                + signatureBytes.length
                );
            }

            Signature verifier = Signature.getInstance(
                    "SHA256withECDSAinP1363Format"
            );

            verifier.initVerify(publicKey);

            verifier.update(
                    signingPayload.getBytes(
                            java.nio.charset.StandardCharsets.UTF_8
                    )
            );

            boolean valid = verifier.verify(signatureBytes);

            System.out.println(
                    "JAVA SIGNATURE VERIFICATION: " + valid
            );

            System.out.println(
                    "SIGNATURE LENGTH: " + signatureBytes.length
            );

            System.out.println(
                    "PUBLIC KEY ALGORITHM: " + publicKey.getAlgorithm()
            );

            System.out.println(
                    "PUBLIC KEY FORMAT: " + publicKey.getFormat()
            );

            return valid;

        } catch (Exception exception) {
            System.err.println(
                    "SIGNATURE VERIFICATION ERROR: "
                            + exception.getMessage()
            );

            exception.printStackTrace();

            return false;
        }
    }

    private static PublicKey parsePublicKey(String publicKeyJson)
            throws Exception {

        JsonNode jwk = JSON_MAPPER.readTree(publicKeyJson);

        if (!"EC".equals(jwk.path("kty").asString())) {
            throw new IllegalArgumentException("Invalid key type.");
        }

        if (!"P-256".equals(jwk.path("crv").asString())) {
            throw new IllegalArgumentException("Invalid curve.");
        }

        if (!jwk.path("d").isMissingNode()) {
            throw new IllegalArgumentException(
                    "Private key material is not allowed."
            );
        }

        byte[] xBytes = Base64.getUrlDecoder()
                .decode(jwk.path("x").asString());

        byte[] yBytes = Base64.getUrlDecoder()
                .decode(jwk.path("y").asString());

        if (xBytes.length != 32 || yBytes.length != 32) {
            throw new IllegalArgumentException(
                    "Invalid P-256 coordinates."
            );
        }

        BigInteger x = new BigInteger(1, xBytes);
        BigInteger y = new BigInteger(1, yBytes);

        AlgorithmParameters parameters =
                AlgorithmParameters.getInstance("EC");

        parameters.init(new ECGenParameterSpec("secp256r1"));

        ECParameterSpec ecSpec =
                parameters.getParameterSpec(ECParameterSpec.class);

        ECPublicKeySpec keySpec = new ECPublicKeySpec(
                new ECPoint(x, y),
                ecSpec
        );

        return KeyFactory.getInstance("EC")
                .generatePublic(keySpec);
    }
}
