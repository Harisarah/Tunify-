import React, { useState } from "react";
import { SafeAreaView, View, Text, TouchableOpacity, ScrollView, StyleSheet, Alert } from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";

export default function App() {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [tracks, setTracks] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [tab, setTab] = useState("Home");
  const selected = tracks[selectedIndex];

  async function addMusic() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["audio/*"],
        copyToCacheDirectory: true,
        multiple: true
      });
      if (result.canceled) return;
      const additions = result.assets.map((asset, index) => ({
        id: asset.uri + index,
        title: asset.name.replace(/\\.[^/.]+$/, ""),
        artist: "On your device",
        uri: asset.uri
      }));
      setTracks(old => [...old, ...additions]);
      if (selectedIndex < 0 && additions.length) {
        setSelectedIndex(0);
        player.replace(additions[0].uri);
      }
    } catch (error) {
      Alert.alert("Couldn't add music", "Please choose an audio file stored on your phone.");
    }
  }

  async function playTrack(index) {
    const track = tracks[index];
    if (!track) return;
    setSelectedIndex(index);
    player.replace(track.uri);
    player.play();
  }

  function togglePlayback() {
    if (!selected) {
      Alert.alert("Add your music", "Tap the + button to choose MP3 or other audio files from your phone.");
      return;
    }
    if (status.playing) player.pause();
    else player.play();
  }

  function nextTrack() {
    if (!tracks.length) return;
    playTrack((selectedIndex + 1 + tracks.length) % tracks.length);
  }

  function previousTrack() {
    if (!tracks.length) return;
    if (status.currentTime > 3) {
      player.seekTo(0);
    } else {
      playTrack((selectedIndex - 1 + tracks.length) % tracks.length);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>TUNIFY<Text style={styles.dot}>.</Text></Text>
          <Text style={styles.tagline}>YOUR MUSIC. YOUR WORLD.</Text>
        </View>
        <TouchableOpacity style={styles.avatar} onPress={addMusic}>
          <Ionicons name="add" size={23} color="#C8FF42" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>YOUR PERSONAL MUSIC PLAYER</Text>
        <Text style={styles.heading}>Find your{"\n"}frequency.</Text>
        <TouchableOpacity style={styles.search} onPress={addMusic}>
          <Ionicons name="folder-open-outline" size={19} color="#C8FF42" />
          <Text style={styles.searchText}>Add MP3 / audio files from your phone</Text>
        </TouchableOpacity>

        <View style={styles.sectionRow}>
          <Text style={styles.section}>Your music</Text>
          <TouchableOpacity onPress={addMusic}><Text style={styles.seeAll}>+ ADD MUSIC</Text></TouchableOpacity>
        </View>
        {tracks.length === 0 ? (
          <TouchableOpacity style={styles.empty} onPress={addMusic}>
            <Ionicons name="musical-notes-outline" size={34} color="#C8FF42" />
            <Text style={styles.emptyTitle}>Your library starts here</Text>
            <Text style={styles.emptySub}>Tap to choose music stored on your phone.</Text>
          </TouchableOpacity>
        ) : tracks.map((track, index) => (
          <TouchableOpacity key={track.id} style={styles.track} onPress={() => playTrack(index)}>
            <View style={[styles.trackArt, selectedIndex === index && styles.activeArt]}>
              <Ionicons name="musical-note" size={21} color="#C8FF42" />
            </View>
            <View style={styles.trackText}>
              <Text numberOfLines={1} style={styles.trackTitle}>{track.title}</Text>
              <Text style={styles.artist}>{track.artist}</Text>
            </View>
            {selectedIndex === index && status.playing
              ? <Ionicons name="volume-high" size={19} color="#C8FF42" />
              : <Ionicons name="play" size={18} color="#A7B19F" />}
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.playerBar}>
        <View style={styles.miniArt}><Ionicons name="musical-note" color="#C8FF42" size={18} /></View>
        <View style={styles.playerText}>
          <Text numberOfLines={1} style={styles.playerTitle}>{selected ? selected.title : "Nothing playing"}</Text>
          <Text style={styles.artist}>{selected ? selected.artist : "Choose a song to begin"}</Text>
        </View>
        <TouchableOpacity onPress={previousTrack} style={styles.control}><Ionicons name="play-skip-back" size={19} color="#F3F5F0" /></TouchableOpacity>
        <TouchableOpacity onPress={togglePlayback} style={styles.playButton}>
          <Ionicons name={status.playing ? "pause" : "play"} size={22} color="#090B0A" />
        </TouchableOpacity>
        <TouchableOpacity onPress={nextTrack} style={styles.control}><Ionicons name="play-skip-forward" size={19} color="#F3F5F0" /></TouchableOpacity>
      </View>
      <View style={styles.nav}>
        {["Home", "Library"].map(item => (
          <TouchableOpacity key={item} style={styles.navItem} onPress={() => setTab(item)}>
            <Ionicons name={item === "Home" ? "home" : "library"} size={20} color={tab === item ? "#C8FF42" : "#777E76"} />
            <Text style={[styles.navLabel, tab === item && styles.navActive]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:{flex:1,backgroundColor:"#090B0A"},
  header:{paddingHorizontal:22,paddingTop:12,paddingBottom:10,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
  brand:{color:"#F3F5F0",fontSize:25,fontWeight:"900",letterSpacing:2},
  dot:{color:"#C8FF42"},
  tagline:{color:"#7F877B",fontSize:8,letterSpacing:2.1,marginTop:2},
  avatar:{width:42,height:42,borderRadius:21,borderWidth:1,borderColor:"#46513B",alignItems:"center",justifyContent:"center"},
  content:{paddingHorizontal:22,paddingBottom:24},
  eyebrow:{color:"#C8FF42",fontSize:10,letterSpacing:2,marginTop:23,fontWeight:"700"},
  heading:{color:"#F3F5F0",fontSize:37,lineHeight:41,fontWeight:"800",marginTop:8,marginBottom:20},
  search:{height:52,borderRadius:13,backgroundColor:"#171B17",flexDirection:"row",alignItems:"center",paddingHorizontal:15,gap:11},
  searchText:{color:"#B2B9AE",fontSize:12},
  sectionRow:{marginTop:29,marginBottom:14,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
  section:{color:"#F0F2ED",fontSize:18,fontWeight:"700"},
  seeAll:{color:"#C8FF42",fontSize:10,letterSpacing:1,fontWeight:"800"},
  empty:{borderWidth:1,borderColor:"#30382D",borderStyle:"dashed",borderRadius:16,padding:30,alignItems:"center",gap:10,marginTop:6},
  emptyTitle:{color:"#F0F2ED",fontSize:16,fontWeight:"700"},
  emptySub:{color:"#899187",fontSize:12,textAlign:"center"},
  track:{flexDirection:"row",alignItems:"center",paddingVertical:10,gap:12},
  trackArt:{width:46,height:46,borderRadius:10,backgroundColor:"#20271E",alignItems:"center",justifyContent:"center"},
  activeArt:{backgroundColor:"#303D2B"},
  trackText:{flex:1},
  trackTitle:{color:"#F0F2ED",fontSize:13,fontWeight:"600"},
  artist:{color:"#8B9288",fontSize:10,marginTop:3},
  playerBar:{marginHorizontal:10,marginBottom:8,backgroundColor:"#20271E",borderRadius:13,padding:8,flexDirection:"row",alignItems:"center",gap:8},
  miniArt:{width:35,height:35,borderRadius:7,backgroundColor:"#303D2B",alignItems:"center",justifyContent:"center"},
  playerText:{flex:1,minWidth:0},
  playerTitle:{color:"#F2F4EF",fontSize:11,fontWeight:"700"},
  control:{padding:4},
  playButton:{width:35,height:35,borderRadius:18,backgroundColor:"#C8FF42",alignItems:"center",justifyContent:"center"},
  nav:{borderTopWidth:1,borderTopColor:"#1D221C",paddingTop:10,paddingBottom:8,flexDirection:"row",justifyContent:"space-around"},
  navItem:{alignItems:"center",gap:3,minWidth:65},
  navLabel:{color:"#777E76",fontSize:9},
  navActive:{color:"#C8FF42",fontWeight:"700"}
});
