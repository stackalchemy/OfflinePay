
package com.OfflinPay.Util;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.security.AlgorithmParameters;
import java.security.KeyFactory;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPublicKeySpec;
import java.util.Base64;

public final class PublicKeyValidator {

    private static final JsonMapper JSON_MAPPER =
            JsonMapper.builder().build();

    private PublicKeyValidator() {
    }

    public static void validateEcdsaP256PublicKey(String publicKey) {

        try {
            JsonNode jwk = JSON_MAPPER.readTree(publicKey);
            // 1. Validate key type
            if (!"EC".equals(jwk.path("kty").asText())) {
                throw new IllegalArgumentException(
                        "Public key must use EC key type");
            }

            // 2. Validate curve
            if (!"P-256".equals(jwk.path("crv").asText())) {
                throw new IllegalArgumentException(
                        "Public key must use P-256 curve");
            }

            // 3. Reject private key material
            if (jwk.has("d")) {
                throw new IllegalArgumentException(
                        "Private key material is not allowed");
            }

            String x = jwk.path("x").asText(null);
            String y = jwk.path("y").asText(null);

            if (x == null || y == null || x.isBlank() || y.isBlank()) {
                throw new IllegalArgumentException(
                        "Public key coordinates are required");
            }

            // 4. Decode Base64URL coordinates
            byte[] xBytes = Base64.getUrlDecoder().decode(x);
            byte[] yBytes = Base64.getUrlDecoder().decode(y);

            if (xBytes.length != 32 || yBytes.length != 32) {
                throw new IllegalArgumentException(
                        "Invalid P-256 public key coordinates");
            }

            // 5. Obtain standard P-256 parameters
            AlgorithmParameters parameters =
                    AlgorithmParameters.getInstance("EC");

            parameters.init(new ECGenParameterSpec("secp256r1"));

            ECParameterSpec ecParameters =
                    parameters.getParameterSpec(ECParameterSpec.class);

            // 6. Construct and validate the public key
            ECPoint point = new ECPoint(
                    new java.math.BigInteger(1, xBytes),
                    new java.math.BigInteger(1, yBytes)
            );

            ECPublicKeySpec publicKeySpec =
                    new ECPublicKeySpec(point, ecParameters);

            KeyFactory.getInstance("EC")
                    .generatePublic(publicKeySpec);

        } catch (IllegalArgumentException exception) {
            throw exception;

        } catch (Exception exception) {
            throw new IllegalArgumentException(
                    "Invalid ECDSA P-256 public key",
                    exception
            );
        }
    }
}
