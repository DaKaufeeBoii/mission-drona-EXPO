// app/(tabs)/index.tsx
import React, { useEffect, useState } from "react";
import { View, Text, Button, TouchableOpacity, Switch, Alert, StyleSheet, ScrollView, Platform } from "react-native";
import { db } from "../../firebaseConfig";
import { ref, push, onValue } from "firebase/database";
import * as Location from "expo-location";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";

// NOTE: If your project uses TypeScript strict rules and errors on implicit anys,
// rename this file to .tsx (it already is) — the code below uses plain JS-friendly patterns.

function haversineDistance(lat1:number, lon1:number, lat2:number, lon2:number) {
  function toRad(x:number){ return x * Math.PI/180; }
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

export default function HomeScreen() {
  const [food, setFood] = useState<number>(0);
  const [medicine, setMedicine] = useState<number>(0);
  const [sos, setSos] = useState<boolean>(false);
  const [service, setService] = useState<string>("None");
  const [location, setLocation] = useState<any>(null);
  const [loadingLocation, setLoadingLocation] = useState<boolean>(false);

  const [requests, setRequests] = useState<any[]>([]);
  const [drones, setDrones] = useState<any[]>([]);
  const [showTrack, setShowTrack] = useState<boolean>(false);

  useEffect(() => {
    // realtime listeners
    const reqRef = ref(db, "requests");
    onValue(reqRef, snapshot => {
      const val = snapshot.val() || {};
      const arr = Object.keys(val).map(k => ({ id: k, ...val[k] }));
      arr.sort((a,b) => (b.timestamp || 0) - (a.timestamp || 0));
      setRequests(arr);
    });

    const drRef = ref(db, "drones");
    onValue(drRef, snapshot => {
      const val = snapshot.val() || {};
      const arr = Object.keys(val).map(k => ({ id: k, ...val[k] }));
      setDrones(arr);
    });
  }, []);

  const fetchLocation = async () => {
    try {
      setLoadingLocation(true);
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied", "Enable location permission for this app.");
        setLoadingLocation(false);
        return null;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      setLocation(pos.coords);
      setLoadingLocation(false);
      return pos.coords;
    } catch (e:any) {
      setLoadingLocation(false);
      Alert.alert("Location error", e.message || String(e));
      return null;
    }
  };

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
      await push(ref(db, "requests"), payload);
      Alert.alert("Sent", "Your details were sent in realtime.");
    } catch (e:any) {
      Alert.alert("Error", e.message || String(e));
    }
  };

  // compute mock ETA between a request and a drone (minutes)
  const computeETA = (req:any, drone:any) => {
    const speedKmh = 30; // mock drone speed
    const distance = haversineDistance(req.lat, req.lng, drone.lat, drone.lng);
    const minutes = Math.max(1, Math.round((distance / speedKmh) * 60));
    return `${minutes} min`;
  };

  // TRACK screen (modal-like)
  if (showTrack) {
    const center = requests.length ? { latitude: Number(requests[0].lat), longitude: Number(requests[0].lng), latitudeDelta:0.06, longitudeDelta:0.06 } : { latitude:17.44, longitude:78.45, latitudeDelta:0.1, longitudeDelta:0.1 };
    return (
      <View style={{flex:1}}>
        <View style={styles.trackHeader}>
          <Button title="← Back" onPress={() => setShowTrack(false)} />
          <Text style={{color:"#fff", fontWeight:"700"}}>Track</Text>
          <View style={{width:60}}/>
        </View>

        <MapView style={{flex:1}} provider={PROVIDER_GOOGLE} initialRegion={center}>
          {requests.map(r => (
            <Marker key={r.id} coordinate={{ latitude:Number(r.lat), longitude:Number(r.lng)}} title="Request" description={`Food:${r.food} Meds:${r.medicine} SOS:${r.sos}`} pinColor="blue" />
          ))}
          {drones.map(d => (
            <Marker key={d.id} coordinate={{ latitude:Number(d.lat), longitude:Number(d.lng)}} title={`Drone ${d.id}`} pinColor="orange" />
          ))}
        </MapView>

        <View style={styles.bottomPane}>
          {requests.length === 0 ? <Text style={{color:"#fff"}}>No requests</Text> :
            requests.slice(0,1).map(r => (
              <View key={r.id}>
                <Text style={{color:"#fff", fontWeight:"700"}}>Selected request</Text>
                {drones.length === 0 ? <Text style={{color:"#fff"}}>No drones</Text> :
                  drones.map(d => <Text key={d.id} style={{color:"#fff"}}>{`Drone ${d.id}: ${computeETA(r,d)} (dist ${haversineDistance(r.lat,r.lng,d.lat,d.lng).toFixed(2)} km)`}</Text>)
                }
              </View>
            ))
          }
        </View>
      </View>
    );
  }

  // HOME screen UI
  return (
    <ScrollView style={styles.container}>
      <Text style={styles.welcome}>WELCOME, DUS INNOVATIONS!</Text>

      <View style={styles.infoBox}>
        <Text style={{color:"#fff", fontWeight:"600"}}>Disaster Response app for Citizens</Text>
        <Text style={{color:"#fff", marginTop:6}}>Call - 7667 for Mission DRONA</Text>
        <Text style={{color:"#fff"}}>Call - 112 for emergency report</Text>
      </View>

      <View style={styles.rowBoxes}>
        <View style={styles.smallBox}>
          <Text style={{fontWeight:"700"}}>Food</Text>
          <View style={styles.counter}>
            <TouchableOpacity onPress={() => setFood(Math.max(food-1,0))}><Text style={styles.counterBtn}>-</Text></TouchableOpacity>
            <Text style={styles.counterVal}>{food}</Text>
            <TouchableOpacity onPress={() => setFood(food+1)}><Text style={styles.counterBtn}>+</Text></TouchableOpacity>
          </View>
        </View>

        <View style={styles.largeBox}>
          <Text style={{fontWeight:"800", fontSize:22, color:"#e33", textAlign:"center"}}>SOS</Text>
          <Text style={{textAlign:"center", marginTop:8}}>Use this for emergency rescue</Text>
          <View style={{marginTop:8}}>
            <Button title={sos ? "SOS: ON" : "PRESS FOR RESCUE"} onPress={() => setSos(!sos)} color={sos ? "#d33" : undefined} />
          </View>
        </View>

        <View style={styles.smallBox}>
          <Text style={{fontWeight:"700"}}>Medicine</Text>
          <View style={styles.counter}>
            <TouchableOpacity onPress={() => setMedicine(Math.max(medicine-1,0))}><Text style={styles.counterBtn}>-</Text></TouchableOpacity>
            <Text style={styles.counterVal}>{medicine}</Text>
            <TouchableOpacity onPress={() => setMedicine(medicine+1)}><Text style={styles.counterBtn}>+</Text></TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={styles.serviceBox}>
        <Text style={{fontWeight:"700", marginBottom:8}}>Service needed</Text>
        <View style={{flexDirection:"row", justifyContent:"space-between"}}>
          {["None","Medical","Rescue","Food Supplies"].map(s => (
            <TouchableOpacity key={s} onPress={() => setService(s)} style={[styles.serviceBtn, service===s && {borderColor:"#0f0", borderWidth:2}]}>
              <Text>{s}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <TouchableOpacity style={styles.locationBtn} onPress={fetchLocation}>
        <Text style={{color:"#fff", fontWeight:"700"}}>{loadingLocation ? "Getting location..." : "TAP HERE TO SAVE YOUR LOCATION"}</Text>
      </TouchableOpacity>

      <View style={{marginTop:12}}>
        <Button title="SEND DETAILS (Realtime)" onPress={sendRequest} />
      </View>

      <View style={{marginTop:12}}>
        <Button title="TRACK" onPress={() => setShowTrack(true)} />
      </View>

      <View style={{marginTop:20}}>
        <Text style={{color:"#fff", fontWeight:"700"}}>Latest requests</Text>
        {requests.length===0 ? <Text style={{color:"#ddd"}}>No requests yet</Text> :
          requests.slice(0,5).map(r => (
            <View key={r.id} style={{padding:8, borderBottomWidth:1, borderBottomColor:"#1d3"}}>
              <Text style={{color:"#fff"}}>Food:{r.food} Meds:{r.medicine} SOS:{String(r.sos)}</Text>
              <Text style={{color:"#ddd", fontSize:12}}>{new Date(r.timestamp).toLocaleString()}</Text>
            </View>
          ))
        }
      </View>

      <View style={{height:40}} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex:1, backgroundColor:"#07343B", padding:12, paddingTop:20 },
  welcome: { color:"#7f7", fontSize:18, fontWeight:"800", marginBottom:12 },
  infoBox: { backgroundColor:"#1B8C6A", padding:12, borderRadius:8, marginBottom:12 },
  rowBoxes: { flexDirection:"row", justifyContent:"space-between", marginTop:12 },
  smallBox: { backgroundColor:"#0E6F74", padding:12, borderRadius:8, width:"30%", alignItems:"center" },
  largeBox: { backgroundColor:"#0E6F74", padding:12, borderRadius:8, width:"36%", alignItems:"center", justifyContent:"center" },
  counter: { flexDirection:"row", alignItems:"center", marginTop:8 },
  counterBtn: { fontSize:20, paddingHorizontal:10, paddingVertical:6, backgroundColor:"#ddd", borderRadius:6 },
  counterVal: { fontSize:18, fontWeight:"700", marginHorizontal:8, color:"#fff" },
  serviceBox: { backgroundColor:"#0f5b5f", padding:12, borderRadius:8, marginTop:12 },
  serviceBtn: { padding:8, borderRadius:6, backgroundColor:"#eaeaea", alignItems:"center", width:80 },
  locationBtn: { marginTop:12, backgroundColor:"#2CAF77", padding:12, borderRadius:30, alignItems:"center" },
  trackHeader: { height:56, backgroundColor:"#072e2f", flexDirection:"row", alignItems:"center", justifyContent:"space-between", paddingHorizontal:12 },
  bottomPane: { padding:12, backgroundColor:"#0b3b3b" }
});
