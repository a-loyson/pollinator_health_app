import React, { useState, useEffect, useRef } from "react";
import { Button, Image, Text, TextInput, View, StyleSheet, ScrollView, Pressable, ActivityIndicator, Alert } from "react-native";
import * as Location from "expo-location";
import DateTimePicker from "@react-native-community/datetimepicker";
import ModelService from "../services/modelService";
import { uploadToFirebase } from "../services/uploadImage";
import { API_URL } from "../config";
import { getAuthHeader } from "../services/authHeader";
import { screenImage, SCREEN } from "../services/screenImage";
import { storage } from "../services/firebase";
import { ref, deleteObject } from "firebase/storage";

export default function SubmissionDetails({ route, navigation }) {
  const { image, metadata } = route.params;
  const [description, setDescription] = useState("");
  const [locationText, setLocationText] = useState("");
  const [location, setLocation] = useState(metadata?.location || null);
  const [date, setDate] = useState(metadata?.date ? new Date(metadata.date) : new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [stage, setStage] = useState("Analyzing plant image...");
  const isFormValid = date && location !== null;

  // Identifies the current analysis run. Bumping it cancels any in-flight run:
  // the model can't be interrupted mid-prediction, but once a step finishes
  // the run checks this and stops before uploading, saving or navigating.
  const runIdRef = useRef(0);

  // If the user leaves the screen (Cancel, back gesture, hardware back),
  // make sure a pending analysis doesn't later push the results screen.
  useEffect(() => () => { runIdRef.current += 1; }, []);

  const cancelAnalysis = () => {
    runIdRef.current += 1;
    setIsAnalyzing(false);
  };


  function parseLocationString(text) {
    try {
      const [lat, lon] = text.split(",").map(Number);
      if (isNaN(lat) || isNaN(lon)) return null;
      return { latitude: lat, longitude: lon };
    } catch {
      return null;
    }
  }

  useEffect(() => {
    if (metadata?.location) {
      console.log("Using EXIF GPS:", metadata.location);
      return; // skip GPS lookup
    }

    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        console.log("Location permission denied");
        return;
      }

      try {
        const loc = await Location.getCurrentPositionAsync({});
        setLocation({
          latitude: loc.coords.latitude,
          longitude: loc.coords.longitude,
        });
        setLocationText(`${loc.coords.latitude.toFixed(6)}, ${loc.coords.longitude.toFixed(6)}`);
      } catch (e) {
        console.log("Error fetching location:", e);
      }
    })();
  }, []);

  const onDateChange = (event, selectedDate) => {
    setShowDatePicker(false);
    if (selectedDate) setDate(selectedDate);
  };
  
  const formatDate = (date) => {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = date.getFullYear();
  return `${month}-${day}-${year}`;
};

  const handleSubmit = async () => {
    if (!location) {
      Alert.alert("Invalid Location", "Please enter a valid coordinate.");
      return;
    }

    const runId = ++runIdRef.current;
    const isCancelled = () => runIdRef.current !== runId;

    setIsAnalyzing(true);
    setStage("Checking photo...");

    try {
      // 1. Upload first: the screening check runs on the server and needs the
      //    photo's Storage URL.
      console.log("Uploading image to Firebase Storage...");
      const imageUrl = await uploadToFirebase(image);
      console.log("Image uploaded:", imageUrl);
      if (isCancelled()) return;

      // 2. Is this plausibly a Solidago at all? The species model only knows
      //    the 18 Solidago species and would otherwise "identify" anything.
      const screening = await screenImage(imageUrl);
      console.log("Photo screening:", screening);
      if (isCancelled()) return;

      if (
        screening.category === SCREEN.NOT_FLOWER ||
        screening.category === SCREEN.FLOWER_NOT_SOLIDAGO
      ) {
        // Rejected photos aren't saved as sightings: drop the upload too.
        deleteObject(ref(storage, imageUrl)).catch((e) =>
          console.log("Could not delete rejected upload:", e.message)
        );
        navigation.push("Details", {
          image: imageUrl,
          rejection: { category: screening.category, reason: screening.reason },
        });
        return;
      }

      // 3. Possible Solidago (or the check was unavailable - fail open).
      setStage("Identifying species...");
      const prediction = await ModelService.predictSpecies(image);
      if (isCancelled()) return;

      // Persist the sighting to the Django backend. This is a best-effort save:
      // the backend runs over cleartext HTTP on a LAN IP and may be unreachable
      // from the device, which should not block the user from seeing results.
      try {
        const authHeader = await getAuthHeader();
        console.log("Saving sighting to backend:", `${API_URL}/api/sightings/create/`);
        const res = await fetch(`${API_URL}/api/sightings/create/`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeader,
          },
          body: JSON.stringify({
            image: imageUrl,
            description,
            location,
            date: date.toISOString(),
            prediction: {
              top: prediction.topPrediction,
              all: prediction.allPredictions,
            },
          }),
        });
        console.log("Sighting saved, status:", res.status);
      } catch (saveError) {
        console.log("Sighting save failed (backend unreachable?):", saveError.message);
        if (isCancelled()) return;
        Alert.alert(
          "Saved locally only",
          "Your species result is ready, but the sighting could not be saved to the server. Check that the backend is running and reachable."
        );
      }
      if (isCancelled()) return;

      navigation.push("Details", {
        image: imageUrl,
        prediction: prediction.topPrediction,
        allPredictions: prediction.allPredictions,
        predictedSpecies: prediction.predictedSpecies,
        combinedAccuracy: prediction.combinedAccuracy,
        inceptionV3Prediction: prediction.inceptionV3TopPrediction,
        inceptionV3AllPredictions: prediction.inceptionV3AllPredictions,
        inceptionV3ModelAccuracy: prediction.inceptionV3ModelAccuracy,
        bestModel: prediction.bestModel,
        screening: screening.category,
        description,
        location,
      });
    } catch (error) {
      if (isCancelled()) return;
      Alert.alert("Error", "Could not analyze image: " + error.message);
    } finally {
      // Only the active run may clear the spinner; a cancelled run already did.
      if (!isCancelled()) setIsAnalyzing(false);
    }
  };

  return (
    <ScrollView style = {{ backgroundColor: "#EAE2DC" }} contentContainerStyle={{ paddingBottom: 100 }}>
      <Image source={{ uri: image }} style={styles.imageTop} />
      <View style={styles.fieldContainer}>
      <Text style={styles.prompt}>Confirm Date</Text>
      <Pressable
        onPress={() => setShowDatePicker(true)}
        style={styles.input}
      >
        <Text>{formatDate(date)}</Text>
      </Pressable>
      {showDatePicker && (
              <DateTimePicker
                value={date}
                mode="date"
                display="default"
                onChange={onDateChange}
                maximumDate={new Date()} 
              />
            )}
      <Text style={styles.prompt}>Confirm Location</Text>
      <TextInput
        style={styles.input}
        placeholder="Enter coordinates"
        // value={
        //   location
        //     ? `${location.latitude.toFixed(6)}, ${location.longitude.toFixed(6)}`
        //     : ""
        // }
        value={locationText}
        onChangeText={(text) => {
          setLocationText(text);
          const loc = parseLocationString(text);
          setLocation(loc);
        }}
      />
    <Text style={styles.prompt}>Notes (optional)</Text>
      <TextInput
        style={styles.input}
        value={description}
        onChangeText={setDescription}
      />
      <Pressable
        style={[
          styles.submitButton,
          !isFormValid && { backgroundColor: "#aaa" },  // visually disabled
        ]}
        onPress={handleSubmit}
        disabled={!image || isAnalyzing || !isFormValid}>
        {isAnalyzing ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={{ color: "#ffffffff" }}>Submit</Text>
        )}
      </Pressable>
      <Pressable style={styles.cancelButton}
        onPress={() => navigation.goBack()}>
        <Text style={{ color: "#000000ff" }}>Cancel</Text>
      </Pressable>
    </View>

    {isAnalyzing && (
      <View style={styles.loadingOverlay}>
        <ActivityIndicator size="large" color="#606551" />
        <Text style={styles.loadingText}>{stage}</Text>
        <Pressable
          style={({ pressed }) => [styles.overlayCancelButton, pressed && { opacity: 0.7 }]}
          onPress={cancelAnalysis}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Cancel analysis"
        >
          <Text style={styles.overlayCancelText}>Cancel</Text>
        </Pressable>
      </View>
    )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 20,
  },
  prompt: {
    color: "#2f2f28",
    fontSize:16,
    fontWeight: "bold",
    marginBottom: 10,
    textAlign: "left",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    padding: 10,
    marginBottom: 15,
    borderRadius: 6,
  },
  fieldContainer: {
    width: "85%",       
    alignSelf: "center",
    marginBottom: 20,
  },
  imageTop: {
    width: "100%",
    height: "300",
    resizeMode: "contain",
    borderRadius: 8,
    marginBottom: 20,
  },
  submitButton: {
    backgroundColor: "#606551",
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(234, 226, 220, 0.85)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 15,
    color: "#2f2f28",
    fontWeight: "600",
  },
  overlayCancelButton: {
    marginTop: 20,
    backgroundColor: "#ffffff",
    paddingVertical: 12,
    paddingHorizontal: 40,
    borderRadius: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  overlayCancelText: {
    color: "#2f2f28",
    fontWeight: "bold",
    fontSize: 15,
  },
  cancelButton: {
    backgroundColor: "rgba(255, 255, 255, 1)",
    top: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: "center",
  },
});
