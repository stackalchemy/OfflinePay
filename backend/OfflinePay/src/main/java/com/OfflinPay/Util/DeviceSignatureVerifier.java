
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
            PublicKey publicKey = parsePublicKey(publicKeyJson);

            String cleanSignature = signatureBase64
                    .replaceAll("\\s+", "");


            byte[] signatureBytes =
                    Base64.getDecoder().decode(cleanSignature);

            if (signatureBytes.length != 64) {
                throw new IllegalArgumentException(
                        "Invalid P-256 signature length"
                );
            }

            // Browser Web Crypto produces a 64-byte P1363 signature.
// Standard Java SHA256withECDSA expects DER encoding.

            byte[] payloadBytes = signingPayload.getBytes(
                    java.nio.charset.StandardCharsets.UTF_8
            );

// Test 1: Raw P1363 format
            Signature p1363Verifier = Signature.getInstance(
                    "SHA256withECDSAinP1363Format"
            );

            p1363Verifier.initVerify(publicKey);
            p1363Verifier.update(payloadBytes);

            boolean p1363Valid = p1363Verifier.verify(signatureBytes);

// Test 2: DER format
            byte[] derSignature = convertP1363ToDer(signatureBytes);

            Signature derVerifier = Signature.getInstance(
                    "SHA256withECDSA"
            );

            derVerifier.initVerify(publicKey);
            derVerifier.update(payloadBytes);

            boolean derValid = derVerifier.verify(derSignature);

            System.out.println("P1363 VERIFICATION: " + p1363Valid);
            System.out.println("DER VERIFICATION: " + derValid);
            System.out.println("PUBLIC KEY ALGORITHM: " + publicKey.getAlgorithm());
            System.out.println("PUBLIC KEY FORMAT: " + publicKey.getFormat());

            return p1363Valid || derValid;

        } catch (Exception exception) {

            exception.printStackTrace();

            return false;
        }
    }


    private static PublicKey parsePublicKey(String publicKeyJson)
            throws Exception {

        JsonNode jwk = JSON_MAPPER.readTree(publicKeyJson);

        if (!"EC".equals(jwk.path("kty").asString())) {
            throw new IllegalArgumentException("Invalid key type");
        }

        if (!"P-256".equals(jwk.path("crv").asString())) {
            throw new IllegalArgumentException("Invalid curve");
        }

        if (!jwk.path("d").isMissingNode()) {
            throw new IllegalArgumentException(
                    "Private key material is not allowed"
            );
        }

        byte[] xBytes = Base64.getUrlDecoder()
                .decode(jwk.path("x").asString());

        byte[] yBytes = Base64.getUrlDecoder()
                .decode(jwk.path("y").asString());

        if (xBytes.length != 32 || yBytes.length != 32) {
            throw new IllegalArgumentException(
                    "Invalid P-256 coordinates"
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

    private static byte[] convertP1363ToDer(byte[] signature) {

        if (signature.length != 64) {
            throw new IllegalArgumentException(
                    "Invalid P-256 signature length"
            );
        }

        byte[] r = encodeDerInteger(
                java.util.Arrays.copyOfRange(signature, 0, 32)
        );

        byte[] s = encodeDerInteger(
                java.util.Arrays.copyOfRange(signature, 32, 64)
        );

        int sequenceLength = r.length + s.length;

        byte[] der = new byte[sequenceLength + 2];

        der[0] = 0x30;
        der[1] = (byte) sequenceLength;

        System.arraycopy(r, 0, der, 2, r.length);
        System.arraycopy(s, 0, der, 2 + r.length, s.length);

        return der;
    }

    private static byte[] encodeDerInteger(byte[] value) {

        int firstNonZero = 0;

        while (firstNonZero < value.length - 1
                && value[firstNonZero] == 0) {
            firstNonZero++;
        }

        byte[] integer = java.util.Arrays.copyOfRange(
                value,
                firstNonZero,
                value.length
        );

        boolean needsPadding = (integer[0] & 0x80) != 0;

        byte[] result = new byte[
                2 + integer.length + (needsPadding ? 1 : 0)
                ];

        result[0] = 0x02;
        result[1] = (byte) (
                integer.length + (needsPadding ? 1 : 0)
        );

        System.arraycopy(
                integer,
                0,
                result,
                2 + (needsPadding ? 1 : 0),
                integer.length
        );

        return result;
    }
}
