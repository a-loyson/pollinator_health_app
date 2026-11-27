import React, { useState } from "react";
import {
  View,
  TextInput,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../services/firebase";

export default function ForgotPasswordScreen({ navigation, route }) {
  const [email, setEmail] = useState(route?.params?.email ?? "");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  const sendReset = async () => {
    setError("");
    const trimmed = email.trim();
    if (!trimmed) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, trimmed);
      setSent(true);
    } catch (e) {
      if (e.code === "auth/invalid-email") {
        setError("Please enter a valid email address.");
      } else if (e.code === "auth/user-not-found") {
        // Don't reveal whether an account exists; show the same confirmation.
        setSent(true);
      } else if (e.code === "auth/too-many-requests") {
        setError("Too many attempts. Please wait a few minutes and try again.");
      } else if (e.code === "auth/network-request-failed") {
        setError("Network error. Check your connection and try again.");
      } else {
        setError("Couldn't send the reset email. Please try again.");
      }
      console.log("password reset error:", e);
    } finally {
      setLoading(false);
    }
  };

  if (sent) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Check your email</Text>
        <View style={styles.fieldContainer}>
          <Text style={styles.message}>
            If an account exists for{" "}
            <Text style={{ fontWeight: "bold" }}>{email.trim()}</Text>, a link to
            reset your password has been sent. Follow the link, then come back
            and log in with your new password.
          </Text>
          <Text style={styles.hint}>
            Don't see it? Check your spam or junk folder.
          </Text>

          <TouchableOpacity
            style={styles.submitButton}
            onPress={() => navigation.navigate("Login")}
          >
            <Text style={{ color: "white", fontWeight: "bold" }}>
              Back to Login
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => setSent(false)}
          >
            <Text style={{ fontWeight: "bold" }}>Use a different email</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Reset your password</Text>

      <View style={styles.fieldContainer}>
        <Text style={styles.message}>
          Enter the email you registered with and we'll send you a link to reset
          your password.
        </Text>

        <Text style={styles.prompt}>Email</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="send"
          onSubmitEditing={sendReset}
          editable={!loading}
        />

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.submitButton, loading && { opacity: 0.7 }]}
          onPress={sendReset}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={{ color: "white", fontWeight: "bold" }}>
              Send reset link
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => navigation.navigate("Login")}
          disabled={loading}
        >
          <Text style={{ fontWeight: "bold" }}>Back to Login</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#EAE2DC",
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 20,
    color: "#4c5345",
  },
  message: {
    color: "#2f2f28",
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 20,
  },
  hint: {
    color: "#6b6b60",
    fontSize: 13,
    marginBottom: 10,
  },
  prompt: {
    color: "#2f2f28",
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 10,
    textAlign: "left",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 12,
    marginBottom: 15,
    borderRadius: 6,
    width: "100%",
  },
  errorText: {
    color: "#c0392b",
    marginBottom: 10,
    fontSize: 14,
  },
  fieldContainer: {
    width: "85%",
    alignSelf: "center",
    marginBottom: 20,
  },
  submitButton: {
    backgroundColor: "#4c5345",
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  cancelButton: {
    backgroundColor: "white",
    marginTop: 10,
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
});
