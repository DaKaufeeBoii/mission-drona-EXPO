// App.js
import React, { useEffect, useState, useRef } from "react";
import { StyleSheet, Text, View, Button, Switch, Alert, TouchableOpacity, Platform, ActivityIndicator, Picker } from "react-native";
import { db } from "./firebaseConfig";
import { ref, push, onValue, set } from "firebase/database";
import * as Location from "expo-location";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";

// Replace with your website endpoint that will accept POSTs later.
// For now you can leave it blank or point to the Express sample below (http://localhost:3000/receive)
const SITE_ENDPOINT = ""; // e.g. "https://yourserver.example.com/receive"

function haversineDistance(lat1, lon1, lat2, lon2) {
  function toRad(x) { return x * Math.PI / 180; }
  const R = 6371; // km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

export default function App() {
  const [screen, setScreen] = useState("home"); // home | track
  const [food, setFood] = useState(0);
  const [medicine, setMedicine] = useState(0);
  const [sos, setSos] = useState(false);
  const [service, setService] = useState("None");
  const [location, setLocation] = useState(null);
  const [loadingLocation, setLoadingLocation] = useState(false);

  const [requests, setRequests] = useState([]);
  const [drones, setDrones] = useState([]);

  // Listen to Firebase nodes
  useEffect(() => {
    const reqRef = ref(db, "requests");
    const unsubReq = onValue(reqRef, (snap) => {
      const val = snap.val() || {};
      const arr = Object.keys(val).map(k => ({ id: k, ...val[k] }));
      // show newest first
      arr.sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));
      setRequests(arr);
    });

    const drRef = ref(db, "drones");
    const unsubDr = onValue(drRef, (snap) => {
      const val = snap.val() || {};
      const arr = Object.keys(val).map(k => ({ id: k, ...val[k] }));
      setDrones(arr);
    });

    return () => {
      // Firebase onValue returns an unsubscribe function only when using onValue from modular SDK,
      // but for compatibility, we don't have to explicitly call. If you want stricter cleanup,
      // keep references and call off(). For simplicity, nothing required here.
    };
  }, []);

  // Get location
  const fetchLocation = async () => {
    try {
      setLoadingLocation(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied", "Location permission is required.");
        setLoadingLocation(false);
        return null;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      setLocation(loc.coords);
      setLoadingLocation(false);
      return loc.coords;
    } catch (e) {
      setLoadingLocation(false);
      Alert.alert("Location error", e.message || String(e));
      return null;
    }
  };

  // Send request to Firebase + optional external website
  const sendRequest = async () => {
    try {
      let coords = location;
      if (!coords) coords = await fetchLocation();
      if (!coords) return;

      const payload = {
        food,
        medicine,
        sos,
        service,
        lat: coords.latitude,
        lng: coords.longitude,
        timestamp: Date.now()
      };

      // push to Firebase realtime database
      await push(ref(db, "requests"), payload);

      // optionally POST to a website endpoint (useful if you plan a custom server)
      if (SITE_ENDPOINT) {
        fetch(SITE_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }).catch(err => {
          console.warn("Failed to post to website endpoint:", err.message || err);
        });
      }

      Alert.alert("Sent", "Your request has been sent in realtime.");
    } catch (e) {
      Alert.alert("Error", e.message || String(e));
    }
  };

  // Quick helper: format ETA for each drone relative to the first request (or a given request)
  const computeETAForRequest = (req, drone) => {
    // assume drone speed 30 km/h -> 0.5 km/min
    const speedKmh = 30;
    const distance = haversineDistance(req.lat, req.lng, drone.lat, drone.lng); // km
    const hours = distance / speedKmh;
    const minutes = Math.max(1, Math.round(hours * 60));
    return `${minutes} min`;
  };

  // Render Track screen
  if (screen === "track") {
    const initialRegion = requests.length ? {
      latitude: Number(requests[0].lat),
      longitude: Number(requests[0].lng),
      latitudeDelta: 0.06,
      longitudeDelta: 0.06
    } : { latitude: 17.44, longitude: 78.45, latitudeDelta: 0.1, longitudeDelta: 0.1 };

    return (
      <SafeAreaView style={{flex:1}}>
        <View style={styles.header}>
          <Button title="← Back" onPress={() => setScreen("home")} />
          <Text style={styles.headerTitle}>Track</Text>
          <View style={{width:60}} />
        </View>

        <MapView
          style={{flex:1}}
          provider={PROVIDER_GOOGLE}
          initialRegion={initialRegion}
        >
          {requests.map(r => (
            <Marker
              key={r.id}
              coordinate={{ latitude: Number(r.lat), longitude: Number(r.lng) }}
              title={`Request`}
              description={`Food:${r.food} Meds:${r.medicine} SOS:${r.sos}`}
              pinColor="blue"
            />
          ))}

          {drones.map(d => (
            <Marker
              key={d.id}
              coordinate={{ latitude: Number(d.lat), longitude: Number(d.lng) }}
              title={`Drone ${d.id}`}
              description={`Status: ${d.status || "enroute"}`}
              pinColor="orange"
            />
          ))}
        </MapView>

        {/* bottom summary of ETA for first request (mock) */}
        <View style={styles.bottomPane}>
          {requests.length === 0 ? <Text>No requests to show</Text> : (
            requests.slice(0,1).map(req => (
              <View key={req.id}>
                <Text style={{fontWeight:"700"}}>Selected Request ETA</Text>
                {drones.length === 0 ? <Text>No drones currently available</Text> :
                  drones.map(d => (
                    <Text key={d.id}>{`Drone ${d.id}: ${computeETAForRequest(req, d)} (distance ${haversineDistance(req.lat, req.lng, d.lat, d.lng).toFixed(2)} km)`}</Text>
                  ))
                }
              </View>
            ))
          )}
        </View>
      </SafeAreaView>
    );
  }

  // Home screen UI
  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>Mission DRONA</Text>

      <View style={styles.tile}>
        <Text style={{fontWeight:"600"}}>Select Service</Text>
        <View style={{marginTop:8}}>
          {/* simple Picker; on Android, use @react-native-picker/picker for better UI if desired */}
          <Picker
            selectedValue={service}
            onValueChange={(val) => setService(val)}
            style={{height:40, width:200}}
            mode="dropdown"
          >
            <Picker.Item label="None" value="None" />
            <Picker.Item label="Medical" value="Medical" />
            <Picker.Item label="Rescue" value="Rescue" />
            <Picker.Item label="Food Delivery" value="Food Delivery" />
          </Picker>
        </View>
      </View>

      <View style={styles.tile}>
        <Text>Food packets</Text>
        <View style={styles.counter}>
          <TouchableOpacity onPress={() => setFood(Math.max(food-1,0))}><Text style={styles.counterBtn}>-</Text></TouchableOpacity>
          <Text style={styles.counterVal}>{food}</Text>
          <TouchableOpacity onPress={() => setFood(food+1)}><Text style={styles.counterBtn}>+</Text></TouchableOpacity>
        </View>
      </View>

      <View style={styles.tile}>
        <Text>Medicine packets</Text>
        <View style={styles.counter}>
          <TouchableOpacity onPress={() => setMedicine(Math.max(medicine-1,0))}><Text style={styles.counterBtn}>-</Text></TouchableOpacity>
          <Text style={styles.counterVal}>{medicine}</Text>
          <TouchableOpacity onPress={() => setMedicine(medicine+1)}><Text style={styles.counterBtn}>+</Text></TouchableOpacity>
        </View>
      </View>

      <View style={styles.tile}>
        <View style={{flexDirection:"row", alignItems:"center", justifyContent:"space-between"}}>
          <Text>SOS required?</Text>
          <Switch value={sos} onValueChange={setSos} />
        </View>
      </View>

      <View style={{marginTop:12}}>
        <Button title={loadingLocation ? "Getting location..." : "📍 Fetch & Save My Location"} onPress={fetchLocation} disabled={loadingLocation} />
      </View>

      <View style={{marginTop:12}}>
        <Button title="🚨 Send Request (Realtime)" onPress={sendRequest} />
      </View>

      <View style={{marginTop:12}}>
        <Button title="📡 Track Drones" onPress={() => setScreen("track")} />
      </View>

      <View style={{marginTop:20}}>
        <Text style={{fontWeight:"600"}}>Latest Requests (live)</Text>
        {requests.length === 0 ? <Text style={{color:"#666"}}>No requests yet</Text> :
          requests.slice(0,5).map(r => (
            <View key={r.id} style={{paddingVertical:6, borderBottomWidth:1, borderBottomColor:"#eee"}}>
              <Text>Food: {r.food} • Meds: {r.medicine} • SOS: {String(r.sos)}</Text>
              <Text style={{fontSize:12, color:"#666"}}>{new Date(r.timestamp).toLocaleString()}</Text>
            </View>
          ))
        }
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, padding: 16, paddingTop: 36, backgroundColor:"#0b2b30" },
  title: { fontSize:20, fontWeight:"800", textAlign:"center", color:"#cfc" },
  tile: { backgroundColor:"#072e2f", marginVertical:8, padding:12, borderRadius:10 },
  counter: { flexDirection:"row", alignItems:"center", justifyContent:"space-between", width:120, marginTop:8 },
  counterBtn: { fontSize:20, padding:8, backgroundColor:"#ddd", borderRadius:6 },
  counterVal: { fontSize:18, fontWeight:"700" },
  header: { height:56, flexDirection:"row", alignItems:"center", justifyContent:"space-between", paddingHorizontal:12, backgroundColor:"#072e2f" },
  headerTitle: { fontSize:18, color:"#fff" },
  bottomPane: { padding:12, backgroundColor:"#0b3b3b" }
});
