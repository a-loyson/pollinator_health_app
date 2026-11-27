import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import Map from "../screens/Map";
import Home from "../screens/Home";
import Collection from "../screens/Collection";
import { MaterialCommunityIcons, Ionicons } from "@expo/vector-icons";
import { StyleSheet, Pressable, Text } from "react-native";
import { signOut } from "firebase/auth";
import { auth } from "../services/firebase";

const Tab = createBottomTabNavigator();

// Tab order (left -> right): Map, Home, Image Repository.
// The camera button lives on the Home screen itself (see screens/Home.js).
export default function Tabs() {
  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarShowLabel: false,
        tabBarStyle: {
          position: "absolute",
          height: 70,
          elevation: 5,
          backgroundColor: "#7E8973",
          borderTopWidth: 0,
        },
        tabBarIconStyle: { marginTop: 5 },
        tabBarActiveTintColor: "#EAE2DC",
        tabBarInactiveTintColor: "#EAE2DC",
      })}
    >
      <Tab.Screen
        name="Map"
        component={Map}
        options={{
          tabBarIcon: ({ focused, color }) => (
            <MaterialCommunityIcons
              name={focused ? "map" : "map-outline"}
              size={28}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Home"
        component={Home}
        options={({ navigation }) => ({
          headerShown: true,
          title: "Home",
          headerStyle: {
            backgroundColor: "#dcd8ce",
          },
          headerTintColor: "#4c5345",
          headerTitleStyle: {
            fontWeight: "bold",
          },
          headerRight: () => (
            <Pressable
              style={({ pressed }) => [
                styles.logoutButton,
                pressed && styles.logoutButtonPressed,
              ]}
              onPress={() => signOut(auth)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Log out"
            >
              <Ionicons name="log-out-outline" size={20} color="#EAE2DC" />
              <Text style={styles.logoutText}>LOGOUT</Text>
            </Pressable>
          ),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={focused ? "home" : "home-outline"}
              size={28}
              color={color}
            />
          ),
        })}
      />
      <Tab.Screen
        name="Image Repository"
        component={Collection}
        options = {{
          headerShown: true,
          title: "Image Repository",
          headerStyle: {
            backgroundColor: "#dcd8ce",
          },
          headerTintColor: "#4c5345",
          headerTitleStyle: {
            fontWeight: "bold",
          },
          tabBarIcon: ({ focused, color }) => (
          <Ionicons
            name={focused ? "cloud-upload" : "cloud-upload-outline"}
            size={28}
            color={color}
          />
          ),
        }}
      ></Tab.Screen>
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  // Round "icon + LOGOUT" badge in the app's dark green.
  logoutButton: {
    backgroundColor: "#4c5345",
    width: 52,
    height: 52,
    borderRadius: 26,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
    // Light rim + soft shadow for the raised "button" look.
    borderWidth: 2,
    borderColor: "#7E8973",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 4,
  },
  logoutButtonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.95 }],
  },
  logoutText: {
    color: "#EAE2DC",
    fontSize: 8.5,
    fontWeight: "bold",
    letterSpacing: 0.4,
    marginTop: -1,
  },
});
