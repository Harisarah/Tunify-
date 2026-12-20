import React, { useState } from "react";
import { SafeAreaView, View, Text, TouchableOpacity, ScrollView, StyleSheet } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";

const tracks = [
  { id: "1", title: "Midnight City", artist: "M83", duration: "4:03", color: "#293C35" },
  { id: "2", title: "Blinding Lights", artist: "The Weeknd", duration: "3:20", color: "#49302E" },
  { id: "3", title: "Starboy", artist: "The Weeknd", duration: "3:50", color: "#34304A" },
  { id: "4", title: "A Sky Full of Stars", artist: "Coldplay", duration: "4:28", color: "#34445A" }
];

export default function App() {
  const [selected, setSelected] = useState(tracks[0]);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState("Home");

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>TUNIFY<Text style={styles.dot}>.</Text></Text>
          <Text style={styles.tagline}>YOUR MUSIC. YOUR WORLD.</Text>
        </View>
        <TouchableOpacity style={styles.avatar}><Ionicons name="person" size={19} color="#C8FF42" /></TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.eyebrow}>WELCOME BACK</Text>
        <Text style={styles.heading}>Find your{ "\n" }frequency.</Text>
        <View style={styles.search}>
          <Ionicons name="search" size={19} color="#858B84" />
          <Text style={styles.searchText}>Search songs, artists, albums</Text>
        </View>

        <View style={styles.sectionRow}>
          <Text style={styles.section}>Made for you</Text>
          <Text style={styles.seeAll}>SEE ALL</Text>
        </View>
        <TouchableOpacity style={styles.feature} onPress={() => { setSelected(tracks[0]); setPlaying(true); }}>
          <View style={styles.featureArt}>
            <Ionicons name="musical-notes" size={48} color="#C8FF42" />
          </View>
          <View style={styles.featureInfo}>
            <Text style={styles.featureLabel}>YOUR DAILY MIX</Text>
            <Text style={styles.featureTitle}>The sound of{ "\n" }your day.</Text>
            <Text style={styles.featureSub}>A mix picked for your mood</Text>
          </View>
          <Ionicons name="play-circle" size={42} color="#C8FF42" />
        </TouchableOpacity>

        <View style={styles.sectionRow}>
          <Text style={styles.section}>Recently played</Text>
          <Text style={styles.seeAll}>VIEW ALL</Text>
        </View>
        {tracks.map((track) => (
          <TouchableOpacity key={track.id} style={styles.track} onPress={() => { setSelected(track); setPlaying(true); }}>
            <View style={[styles.trackArt, { backgroundColor: track.color }]}>
              <Ionicons name="musical-note" size={21} color="#E9F0E5" />
            </View>
            <View style={styles.trackText}>
              <Text style={styles.trackTitle}>{track.title}</Text>
              <Text style={styles.artist}>{track.artist}</Text>
            </View>
            <Text style={styles.duration}>{track.duration}</Text>
            <Ionicons name="ellipsis-vertical" size={18} color="#737A72" />
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.player}>
        <View style={styles.miniArt}><Ionicons name="musical-note" color="#C8FF42" size={18} /></View>
        <View style={styles.playerText}>
          <Text style={styles.playerTitle}>{selected.title}</Text>
          <Text style={styles.artist}>{selected.artist}</Text>
        </View>
        <TouchableOpacity onPress={() => setPlaying(!playing)} style={styles.playButton}>
          <Ionicons name={playing ? "pause" : "play"} size={23} color="#090B0A" />
        </TouchableOpacity>
      </View>
      <View style={styles.nav}>
        {["Home", "Search", "Library"].map((item) => (
          <TouchableOpacity key={item} style={styles.navItem} onPress={() => setTab(item)}>
            <Ionicons name={item === "Home" ? "home" : item === "Search" ? "search" : "library"} size={20} color={tab === item ? "#C8FF42" : "#777E76"} />
            <Text style={[styles.navLabel, tab === item && styles.navActive]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#090B0A" },
  header: { paddingHorizontal: 22, paddingTop: 12, paddingBottom: 10, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  brand: { color: "#F3F5F0", fontSize: 25, fontWeight: "900", letterSpacing: 2 },
  dot: { color: "#C8FF42" },
  tagline: { color: "#7F877B", fontSize: 8, letterSpacing: 2.1, marginTop: 2 },
  avatar: { width: 39, height: 39, borderRadius: 20, borderWidth: 1, borderColor: "#343A31", alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 22, paddingBottom: 24 },
  eyebrow: { color: "#C8FF42", fontSize: 10, letterSpacing: 2, marginTop: 23, fontWeight: "700" },
  heading: { color: "#F3F5F0", fontSize: 37, lineHeight: 41, fontWeight: "800", marginTop: 8, marginBottom: 20 },
  search: { height: 49, borderRadius: 13, backgroundColor: "#171B17", flexDirection: "row", alignItems: "center", paddingHorizontal: 15, gap: 10 },
  searchText: { color: "#858B84", fontSize: 13 },
  sectionRow: { marginTop: 29, marginBottom: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  section: { color: "#F0F2ED", fontSize: 18, fontWeight: "700" },
  seeAll: { color: "#A7B19F", fontSize: 9, letterSpacing: 1.3, fontWeight: "700" },
  feature: { backgroundColor: "#171D16", borderRadius: 17, padding: 14, flexDirection: "row", alignItems: "center", gap: 13 },
  featureArt: { width: 91, height: 103, borderRadius: 12, backgroundColor: "#273628", alignItems: "center", justifyContent: "center" },
  featureInfo: { flex: 1 },
  featureLabel: { color: "#C8FF42", fontSize: 8, letterSpacing: 1.5, fontWeight: "800" },
  featureTitle: { color: "#F3F5F0", fontSize: 19, lineHeight: 22, fontWeight: "800", marginTop: 5 },
  featureSub: { color: "#899187", fontSize: 10, marginTop: 5 },
  track: { flexDirection: "row", alignItems: "center", paddingVertical: 9, gap: 12 },
  trackArt: { width: 45, height: 45, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  trackText: { flex: 1 },
  trackTitle: { color: "#F0F2ED", fontSize: 13, fontWeight: "600" },
  artist: { color: "#8B9288", fontSize: 11, marginTop: 3 },
  duration: { color: "#777E76", fontSize: 10, marginRight: 4 },
  player: { marginHorizontal: 12, marginBottom: 8, backgroundColor: "#20271E", borderRadius: 13, padding: 9, flexDirection: "row", alignItems: "center", gap: 10 },
  miniArt: { width: 36, height: 36, borderRadius: 7, backgroundColor: "#303D2B", alignItems: "center", justifyContent: "center" },
  playerText: { flex: 1 },
  playerTitle: { color: "#F2F4EF", fontSize: 12, fontWeight: "700" },
  playButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: "#C8FF42", alignItems: "center", justifyContent: "center" },
  nav: { borderTopWidth: 1, borderTopColor: "#1D221C", paddingTop: 10, paddingBottom: 8, flexDirection: "row", justifyContent: "space-around" },
  navItem: { alignItems: "center", gap: 3, minWidth: 65 },
  navLabel: { color: "#777E76", fontSize: 9 },
  navActive: { color: "#C8FF42", fontWeight: "700" }
});