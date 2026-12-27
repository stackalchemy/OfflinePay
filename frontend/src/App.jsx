
import { useState, useEffect } from "react";
import Login from "./pages/Login";
import { isAuthenticated, logoutUser } from "./services/authService";
import {
  registerCurrentDevice,
  getMyDevices,
  revokeDevice,
} from "./services/deviceService";
import {
  createSignedPaymentPacket,
  verifySignedPaymentPacket,
  exportDevicePublicKey,
} from "./crypto/deviceCrypto";

import {
  getDeviceKeyPair,
  saveDeviceInfo,
  getDeviceInfo,
} from "./storage/keyStorage";
import "./App.css";
import {createSigningPayload} from "./utils/paymentPacket.js";

function App() {
  const [authenticated, setAuthenticated] = useState(isAuthenticated());

  const [status, setStatus] = useState("Waiting for test...");
  const [packet, setPacket] = useState(null);
  const [results, setResults] = useState(null);
  const [deviceName, setDeviceName] = useState("My Browser Device");
  const [registeredDevice, setRegisteredDevice] = useState(null);
  const [deviceLoading, setDeviceLoading] = useState(false);
  const [devices, setDevices] = useState([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [devicesError, setDevicesError] = useState("");

  useEffect(() => {
    async function loadRegisteredDevice() {
      try {
        const device = await getDeviceInfo();

        if (device) {
          setRegisteredDevice(device);
          console.log("Restored registered device:", device);
        }
      } catch (error) {
        console.error("Failed to restore device:", error);
      }
    }

    if (authenticated) {
      loadRegisteredDevice();
    }
  }, [authenticated]);
  function handleLogout() {
    logoutUser();
    setAuthenticated(false);
  }


  async function testPaymentPacket() {
    try {
      setStatus("Creating signed payment packet...");
      setPacket(null);
      setResults(null);

      if (!registeredDevice) {
        throw new Error("Register this device before creating payments.");
      }

      if (registeredDevice.status !== "ACTIVE") {
        throw new Error("This device is not active.");
      }

      const keyPair = await getDeviceKeyPair();

      if (!keyPair) {
        throw new Error("No saved device keys found.");
      }

      const paymentDetails = {
        senderDeviceIdentifier: registeredDevice.deviceIdentifier,
        authorizationId: "262cbda8-c323-461b-8513-2f40146fe27c",
        receiverAccountNumber: "ACC123456789",
        amount: "200.00",
        expiresAt: Date.now() + 5 * 60 * 1000
      };

      // 1. Generate signed payment packet
      const signedPacket = await createSignedPaymentPacket(
          paymentDetails,
          keyPair.privateKey
      );

      // 2. Verify using the matching public key
      const originalValid = await verifySignedPaymentPacket(
          signedPacket,
          keyPair.publicKey
      );

      console.log("LOCAL SIGNATURE VERIFICATION:", originalValid);

      // 3. Confirm tampering is detected
      const tamperedPacket = {
        ...signedPacket,
        amount: "500.00"
      };

      const tamperedValid = await verifySignedPaymentPacket(
          tamperedPacket,
          keyPair.publicKey
      );

      console.log("TAMPERED PACKET VERIFICATION:", tamperedValid);

      // 4. Export public key for debugging
      const publicKeyJson = await exportDevicePublicKey(
          keyPair.publicKey
      );

      console.log(
          "CURRENT FRONTEND PUBLIC KEY:",
          publicKeyJson
      );

      console.log(
          "CURRENT DEVICE ID:",
          registeredDevice.deviceIdentifier
      );

      // 5. Create the exact signing payload
      const signingPayload = createSigningPayload(signedPacket);

      console.log("DEVICE IDENTIFIER:", registeredDevice.deviceIdentifier);
      console.log("PUBLIC KEY:", publicKeyJson);
      console.log("SIGNING PAYLOAD:", signingPayload);
      console.log("SIGNATURE:", signedPacket.signature);

      // 6. Stop if local cryptographic verification fails
      if (!originalValid) {
        throw new Error(
            "Local signature verification failed. Check the device key pair."
        );
      }

      if (tamperedValid) {
        throw new Error(
            "Security test failed: modified payment was accepted."
        );
      }

      // 7. Display ONLY the actual payment packet
      setPacket(signedPacket);

      setResults({
        original: originalValid,
        tampered: tamperedValid
      });

      setStatus("Payment packet created and locally verified!");

    } catch (error) {
      console.error("Payment packet test failed:", error);
      setStatus(`Error: ${error.message}`);
    }
  }


  async function testPublicKeyExport() {
    try {
      const keyPair = await getDeviceKeyPair();

      if (!keyPair) {
        throw new Error("No saved device keys found.");
      }

      const publicKey = await exportDevicePublicKey(
          keyPair.publicKey
      );

      console.log(
          "Exported public key:",
          JSON.parse(publicKey)
      );

      setStatus("Public key export successful!");
    } catch (error) {
      console.error("Public key export failed:", error);
      setStatus(`Export error: ${error.message}`);
    }
  }
  async function handleDeviceRegistration() {
    try {
      setDeviceLoading(true);
      setStatus("Registering device...");

      const response = await registerCurrentDevice(deviceName);

      await saveDeviceInfo(response);

      setRegisteredDevice(response);
      setStatus("Device registered successfully!");

      console.log("Registered device:", response);

    } catch (error) {
      console.error("Device registration failed:", error);
      setStatus(`Device registration failed: ${error.message}`);

    } finally {
      setDeviceLoading(false);
    }
  }
  async function handleLoadDevices() {
    try {
      setDevicesLoading(true);
      setDevicesError("");

      const response = await getMyDevices();

      setDevices(response);

      console.log("Devices retrieved:", response);
    } catch (error) {
      console.error("Failed to retrieve devices:", error);
      setDevicesError(error.message);
    } finally {
      setDevicesLoading(false);
    }
  }
  async function handleRevokeDevice(deviceIdentifier) {
    const confirmed = window.confirm(
        "Are you sure you want to revoke this device?"
    );

    if (!confirmed) {
      return;
    }

    try {
      setDevicesLoading(true);
      setDevicesError("");

      await revokeDevice(deviceIdentifier);

      setStatus("Device revoked successfully!");

      await handleLoadDevices();

      // Update the locally saved device status if this is the current device.
      if (registeredDevice?.deviceIdentifier === deviceIdentifier) {
        const updatedDevice = {
          ...registeredDevice,
          status: "REVOKED",
        };

        await saveDeviceInfo(updatedDevice);
        setRegisteredDevice(updatedDevice);
      }

    } catch (error) {
      console.error("Device revocation failed:", error);
      setDevicesError(error.message);
    } finally {
      setDevicesLoading(false);
    }
  }
  if (!authenticated) {
    return <Login />;
  }

  return (
      <main style={{ padding: "30px", fontFamily: "Arial" }}>
        <header>
          <h1>OfflinePay Dashboard</h1>
          <button onClick={handleLogout}>Logout</button>
        </header>

        <hr />

        <section>
          <h2>Device Registration</h2>

          <input
              type="text"
              value={deviceName}
              onChange={(e) => setDeviceName(e.target.value)}
              placeholder="Enter device name"
          />

          <button
              onClick={handleDeviceRegistration}
              disabled={deviceLoading || !deviceName.trim()}
          >
            {deviceLoading ? "Registering..." : "Register This Device"}
          </button>

          {registeredDevice && (
              <div>
                <h3>Registered Device</h3>

                <p>
                  Device ID: {registeredDevice.deviceIdentifier}
                </p>

                <p>
                  Device Name: {registeredDevice.deviceName}
                </p>

                <p>
                  Status: {registeredDevice.status}
                </p>
              </div>
          )}
        </section>

        <section>
          <hr />

          <h2>My Registered Devices</h2>

          <button
              onClick={handleLoadDevices}
              disabled={devicesLoading}
          >
            {devicesLoading ? "Loading..." : "Refresh Devices"}
          </button>

          {devicesError && (
              <p style={{ color: "red" }}>
                {devicesError}
              </p>
          )}

          {devices.length === 0 && !devicesLoading && !devicesError && (
              <p>No devices loaded. Click Refresh Devices.</p>
          )}

          {devices.map((device) => (
              <div
                  key={device.deviceIdentifier}
                  style={{
                    border: "1px solid #ccc",
                    padding: "12px",
                    marginTop: "10px",
                    borderRadius: "8px",
                  }}
              >
                <h3>{device.deviceName}</h3>

                <p>
                  Device ID: {device.deviceIdentifier}
                </p>

                <p>
                  Status: {device.status}
                </p>
                {device.status === "ACTIVE" && (
                    <button
                        onClick={() => handleRevokeDevice(device.deviceIdentifier)}
                        disabled={devicesLoading}
                    >
                      Revoke Device
                    </button>
                )}
              </div>
          ))}
        </section>

        <h2>Signed Payment Packet Testing</h2>

        <button onClick={testPaymentPacket}>
          Test Signed Payment Packet
        </button>

        <button onClick={testPublicKeyExport}>
          Test Public Key Export
        </button>

        <h3>Status: {status}</h3>

        {packet && (
            <>
              <h3>Generated Payment Packet</h3>

              <pre
                  style={{
                    overflowWrap: "anywhere",
                    whiteSpace: "pre-wrap",
                  }}
              >
                        {JSON.stringify(packet, null, 2)}
                    </pre>
            </>
        )}

        {results && (
            <>
              <h3>Verification Results</h3>

              <p>Original packet: {String(results.original)}</p>
              <p>Tampered packet: {String(results.tampered)}</p>
            </>
        )}
      </main>
  );
}

export default App;
