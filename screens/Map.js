import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Text,
  View,
  StyleSheet,
  Pressable,
  Image,
  Platform,
  ActivityIndicator,
} from "react-native";
import MapView, { PROVIDER_GOOGLE, PROVIDER_DEFAULT, Marker } from "react-native-maps";
import * as Location from "expo-location";
import { getSightings, toMapSightings } from "../services/SightingService";

const initial_region = {
  latitude: 40.037945540082966,
  longitude: -75.34229987537816,
  latitudeDelta: 0.0922,
  longitudeDelta: 0.0421,
};

// Google Maps is only configured for Android (android.config.googleMaps in
// app.json). Forcing PROVIDER_GOOGLE on iOS without the Google Maps SDK/key
// makes the map fail to render, so iOS uses Apple Maps.
const MAP_PROVIDER = Platform.OS === "android" ? PROVIDER_GOOGLE : PROVIDER_DEFAULT;

export default function Map({ navigation }) {
  const mapRef = useRef(null);
  const [selectedPin, setSelectedPin] = useState(null);
  const [savedSightings, setSavedSightings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userLocated, setUserLocated] = useState(false);

  const loadSightings = useCallback(async () => {
    setLoading(true);
    const data = await getSightings();
    setSavedSightings(toMapSightings(data));
    setLoading(false);
  }, []);

  // "focus" fires on first open (tabs mount lazily) and on every return to
  // the tab, so new uploads appear without restarting the app.
  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", loadSightings);
    return unsubscribe;
  }, [navigation, loadSightings]);

  // initialRegion is only read once, so move the camera explicitly once the
  // user's position is known.
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") return;
        const loc = await Location.getCurrentPositionAsync({});
        setUserLocated(true);
        mapRef.current?.animateToRegion(
          {
            ...initial_region,
            latitude: loc.coords.latitude,
            longitude: loc.coords.longitude,
          },
          500
        );
      } catch (err) {
        console.log("Location error:", err);
      }
    })();
  }, []);

  // Without the user's location, frame the sightings instead of an
  // arbitrary default area.
  useEffect(() => {
    if (userLocated || savedSightings.length === 0) return;
    mapRef.current?.fitToCoordinates(
      savedSightings.map(({ latitude, longitude }) => ({ latitude, longitude })),
      {
        edgePadding: { top: 80, right: 60, bottom: 160, left: 60 },
        animated: true,
      }
    );
  }, [savedSightings, userLocated]);

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        provider={MAP_PROVIDER}
        initialRegion={initial_region}
        showsUserLocation={true}
        onPress={() => setSelectedPin(null)}
      >
        {savedSightings.map((item) => (
          <Marker
            key={item.id}
            coordinate={{
              latitude: item.latitude,
              longitude: item.longitude,
            }}
            title={item.species}
            onPress={() => setSelectedPin(item)}
          />
        ))}
      </MapView>
      {loading && (
        <View style={styles.loadingBadge} pointerEvents="none">
          <ActivityIndicator size="small" color="#4c5345" />
          <Text style={styles.loadingText}>Loading sightings…</Text>
        </View>
      )}
      {selectedPin && (
        <View style={styles.bottomPanel}>
          <View style={styles.row}>
            <Image
              source={{ uri: selectedPin.image }}
              style={styles.thumbnail}
            />
            <View style={styles.infoContainer}>
              <Text style={styles.speciesText}>{selectedPin.species}</Text>
              <Text style={styles.dateText}>
                {new Date(selectedPin.date).toLocaleDateString()}
              </Text>
              <Pressable
                style={styles.detailsButton}
                onPress={() =>
                  navigation.navigate("SightingDetails", { sighting: selectedPin })
                }
              >
                <Text style={styles.detailsButtonText}>Details</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  map: {
    width: "100%",
    height: "100%",
  },
  loadingBadge: {
    position: "absolute",
    top: 50,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EAE2DC",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    elevation: 3,
  },
  loadingText: {
    marginLeft: 8,
    color: "#4c5345",
  },
  bottomPanel: {
    position: "absolute",
    bottom: 120,
    left: 20,
    right: 20,
    backgroundColor: "#EAE2DC",
    padding: 15,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  infoContainer: {
    marginLeft: 12,
    flex: 1,
  },
  thumbnail: {
    width: 80,
    height: 80,
    borderRadius: 10,
    backgroundColor: "#d0d0d0",
  },
  speciesText: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#4c5345",
  },
  dateText: {
    marginTop: 2,
    fontSize: 14,
    color: "#333",
  },
  detailsButton: {
    marginTop: 10,
    backgroundColor: "#4c5345",
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 5,
    alignItems: "center",
  },
  detailsButtonText: {
    color: "#EAE2DC",
    fontWeight: "500",
  },
});
