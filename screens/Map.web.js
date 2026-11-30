import React, { useState, useEffect, useRef, useCallback } from "react";
import { Text, View, StyleSheet, Pressable, Image, ActivityIndicator } from "react-native";
import { getSightings, toMapSightings } from "../services/SightingService";

// react-native-maps has no web implementation, so the web build renders the
// same sightings with Leaflet + OpenStreetMap tiles (no API key needed).
// Leaflet is loaded from a CDN on first use to keep it out of the native bundle.
const LEAFLET_VERSION = "1.9.4";
const LEAFLET_JS = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}/leaflet.js`;
const LEAFLET_CSS = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}/leaflet.css`;

const DEFAULT_CENTER = [40.037945540082966, -75.34229987537816];
const DEFAULT_ZOOM = 12;

let leafletPromise = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;

  leafletPromise = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${LEAFLET_CSS}"]`)) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = LEAFLET_CSS;
      document.head.appendChild(css);
    }
    const script = document.createElement("script");
    script.src = LEAFLET_JS;
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = () => {
      leafletPromise = null; // allow a retry
      reject(new Error("Could not load the map library."));
    };
    document.body.appendChild(script);
  });
  return leafletPromise;
}

export default function Map({ navigation }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const userLocatedRef = useRef(false);

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savedSightings, setSavedSightings] = useState([]);
  const [selectedPin, setSelectedPin] = useState(null);

  // Create the Leaflet map once.
  useEffect(() => {
    let cancelled = false;
    let resizeObserver;

    loadLeaflet()
      .then((L) => {
        if (cancelled || !containerRef.current) return;
        const map = L.map(containerRef.current, { zoomControl: true }).setView(
          DEFAULT_CENTER,
          DEFAULT_ZOOM
        );
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap contributors",
        }).addTo(map);
        map.on("click", () => setSelectedPin(null));

        layerRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;

        // The tab can be laid out at 0x0 before it is shown; recompute the
        // size whenever the container changes so tiles render fully.
        resizeObserver = new ResizeObserver(() => map.invalidateSize());
        resizeObserver.observe(containerRef.current);

        setMapReady(true);

        if (navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (!mapRef.current) return;
              userLocatedRef.current = true;
              const here = [pos.coords.latitude, pos.coords.longitude];
              map.setView(here, DEFAULT_ZOOM);
              L.circleMarker(here, {
                radius: 7,
                color: "#ffffff",
                weight: 2,
                fillColor: "#2b7bff",
                fillOpacity: 1,
              }).addTo(map);
            },
            () => {}, // permission denied: keep default / sightings view
            { timeout: 10000 }
          );
        }
      })
      .catch((err) => {
        if (!cancelled) setMapError(err.message);
      });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // "focus" fires on first open (tabs mount lazily) and on every return.
  const loadSightings = useCallback(async () => {
    setLoading(true);
    const data = await getSightings();
    setSavedSightings(toMapSightings(data));
    setLoading(false);
  }, []);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      loadSightings();
      // Map may have been hidden while another tab was active.
      setTimeout(() => mapRef.current?.invalidateSize(), 0);
    });
    return unsubscribe;
  }, [navigation, loadSightings]);

  // Draw markers whenever the map is ready or the sightings change.
  useEffect(() => {
    const L = window.L;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!mapReady || !L || !map || !layer) return;

    layer.clearLayers();
    savedSightings.forEach((item) => {
      L.circleMarker([item.latitude, item.longitude], {
        radius: 9,
        color: "#EAE2DC",
        weight: 2,
        fillColor: "#4c5345",
        fillOpacity: 0.9,
      })
        .bindTooltip(item.species)
        .on("click", (e) => {
          L.DomEvent.stopPropagation(e);
          setSelectedPin(item);
        })
        .addTo(layer);
    });

    if (!userLocatedRef.current && savedSightings.length > 0) {
      const bounds = L.latLngBounds(
        savedSightings.map((s) => [s.latitude, s.longitude])
      );
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
    }
  }, [mapReady, savedSightings]);

  return (
    <View style={styles.container}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0, zIndex: 0 }} />

      {mapError && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{mapError}</Text>
          <Text style={styles.errorSub}>Check your connection and reload the page.</Text>
        </View>
      )}

      {(loading || !mapReady) && !mapError && (
        <View style={styles.loadingBadge} pointerEvents="none">
          <ActivityIndicator size="small" color="#4c5345" />
          <Text style={styles.loadingText}>
            {mapReady ? "Loading sightings…" : "Loading map…"}
          </Text>
        </View>
      )}

      {selectedPin && (
        <View style={styles.bottomPanel}>
          <View style={styles.row}>
            <Image source={{ uri: selectedPin.image }} style={styles.thumbnail} />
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
    backgroundColor: "#EAE2DC",
  },
  loadingBadge: {
    position: "absolute",
    top: 20,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EAE2DC",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    zIndex: 1000,
    boxShadow: "0 1px 4px rgba(0,0,0,0.25)",
  },
  loadingText: {
    marginLeft: 8,
    color: "#4c5345",
  },
  errorBox: {
    position: "absolute",
    top: "40%",
    left: 20,
    right: 20,
    alignItems: "center",
    zIndex: 1000,
  },
  errorText: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#4c5345",
  },
  errorSub: {
    marginTop: 4,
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
    zIndex: 1000,
    boxShadow: "0 2px 6px rgba(0,0,0,0.3)",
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
