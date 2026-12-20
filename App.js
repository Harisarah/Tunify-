import React, { useEffect, useState } from "react";
import {
  SafeAreaView, View, Text, TouchableOpacity, ScrollView, StyleSheet, Image,
  Alert, TextInput, ActivityIndicator, Linking
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from "expo-audio";
import { supabase } from "./supabase";

function formatTime(value) {
  const seconds = Math.max(0, Math.floor(Number(value) || 0));
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

const DOWNLOAD_DIR = FileSystem.documentDirectory + "tunify_downloads/";
const INDEX_FILE = DOWNLOAD_DIR + "library.json";

export default function App() {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [tracks, setTracks] = useState([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [tab, setTab] = useState("Home");
  const [query, setQuery] = useState("");
  const [url, setUrl] = useState("");
  const [onlineResults, setOnlineResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [downloading, setDownloading] = useState("");
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const selected = tracks[selectedIndex];


  useEffect(() => {
    let mounted = true;
    async function handleAuthUrl(incomingUrl) {
      if (!incomingUrl || !incomingUrl.startsWith("tunify://")) return;
      try {
        const query = incomingUrl.includes("?") ? incomingUrl.split("?")[1].split("#")[0] : "";
        const fragment = incomingUrl.includes("#") ? incomingUrl.split("#")[1] : "";
        const params = new URLSearchParams(query || fragment);
        const code = params.get("code");
        const access_token = params.get("access_token");
        const refresh_token = params.get("refresh_token");
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (access_token && refresh_token) {
          const { error } = await supabase.auth.setSession({ access_token, refresh_token });
          if (error) throw error;
        }
      } catch (error) {
        Alert.alert("Email confirmation", error.message || "The confirmation link could not be completed. Please request a new link.");
      }
    }
    Linking.getInitialURL().then(handleAuthUrl).catch(() => {});
    const linkSubscription = Linking.addEventListener("url", ({ url }) => handleAuthUrl(url));
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (mounted) { setSession(session); setAuthReady(true); }
    }).catch(() => { if (mounted) setAuthReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
    });
    return () => { mounted = false; subscription.unsubscribe(); linkSubscription.remove(); };
  }, []);

  async function submitAuth() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@") || password.length < 6) {
      Alert.alert("Check your details", "Enter a valid email and a password with at least 6 characters.");
      return;
    }
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: cleanEmail, password, options: { emailRedirectTo: "tunify://auth/callback" } });
        if (error) throw error;
        if (!data.session) Alert.alert("Check your email", "Confirm your email address, then return and sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) throw error;
      }
    } catch (error) {
      Alert.alert(authMode === "signup" ? "Couldn't create account" : "Login failed", error.message || "Please try again.");
    } finally { setAuthBusy(false); }
  }


  async function resendConfirmation() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      Alert.alert("Enter your email", "Type the email address you used to create your account.");
      return;
    }
    setAuthBusy(true);
    try {
      const { error } = await supabase.auth.resend({ type: "signup", email: cleanEmail, options: { emailRedirectTo: "tunify://auth/callback" } });
      if (error) throw error;
      Alert.alert("Confirmation sent", "Open the newest TUNIFY confirmation email and tap Confirm email address.");
    } catch (error) {
      Alert.alert("Couldn't resend confirmation", error.message || "Please try again.");
    } finally { setAuthBusy(false); }
  }

  async function resetPassword() {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      Alert.alert("Enter your email", "Type your account email above first.");
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    Alert.alert(error ? "Couldn't send reset email" : "Check your inbox", error?.message || "Password reset instructions have been sent.");
  }

  async function signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) Alert.alert("Sign out failed", error.message);
  }

  useEffect(() => {
    (async () => {
      try {
        await FileSystem.makeDirectoryAsync(DOWNLOAD_DIR, { intermediates: true });
        const info = await FileSystem.getInfoAsync(INDEX_FILE);
        if (info.exists) {
          const saved = JSON.parse(await FileSystem.readAsStringAsync(INDEX_FILE));
          if (Array.isArray(saved)) setTracks(saved);
        }
      } catch (e) {
        console.log("Could not restore downloaded library", e);
      } finally {
        setLoadingLibrary(false);
      }
    })();
  }, []);

  async function saveDownloadedLibrary(next) {
    const saved = next.filter(item => item.downloaded);
    await FileSystem.writeAsStringAsync(INDEX_FILE, JSON.stringify(saved));
  }

  async function addMusic() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["audio/*"], copyToCacheDirectory: true, multiple: true
      });
      if (result.canceled) return;
      const additions = result.assets.map((asset, index) => ({
        id: asset.uri + index, title: asset.name.replace(/\\.[^/.]+$/, ""),
        artist: "On your device", uri: asset.uri, source: "device"
      }));
      setTracks(old => {
        const next = [...old, ...additions];
        if (selectedIndex < 0 && additions.length) {
          setSelectedIndex(0);
          player.replace(additions[0].uri);
        }
        return next;
      });
    } catch (error) {
      Alert.alert("Couldn't add music", "Please choose an audio file stored on your phone.");
    }
  }

  async function addMp3Link() {
    const clean = url.trim();
    if (!(clean.startsWith("https://") || clean.startsWith("http://")) || ![".mp3", ".m4a", ".aac", ".wav", ".ogg"].some(ext => clean.toLowerCase().includes(ext))) {
      Alert.alert("Check the audio link", "Paste a direct HTTPS or HTTP audio-file URL ending in .mp3, .m4a, .aac, .wav or .ogg.");
      return;
    }
    const name = decodeURIComponent(clean.split("/").pop().split("?")[0].split("#")[0]) || "Online audio";
    const track = { id: "link-" + Date.now(), title: name.replace(/\\.[^/.]+$/, ""), artist: "Your audio link", uri: clean, source: "link" };
    setTracks(old => [...old, track]);
    setUrl("");
    Alert.alert("Added to Tunify", "Your audio link is in the library. Tap it to play.");
  }

  async function searchOnline() {
    const term = query.trim();
    if (!term) {
      Alert.alert("Search for music", "Enter a song title or artist name first.");
      return;
    }
    setSearching(true);
    setOnlineResults([]);
    try {
      const safeTerms = term.toLowerCase().split(/\\s+/).map(word => word.replace(/[^a-z0-9]/g, "")).filter(Boolean);
      const fieldQuery = safeTerms.length
        ? "(" + ["title", "creator"].map(field => field + ":(" + safeTerms.map(word => word + "*").join(" AND ") + ")").join(" OR ") + ")"
        : "title:*";
      const lucene = "mediatype:audio AND " + fieldQuery;
      const endpoint = "https://archive.org/advancedsearch.php?q=" + encodeURIComponent(lucene) +
        "&fl[]=identifier&fl[]=title&fl[]=creator&rows=60&page=1&output=json&sort[]=downloads%20desc";
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error("Search service returned " + response.status);
      const data = await response.json();
      const docs = (data.response && data.response.docs) || [];
      const checked = await Promise.all(docs.slice(0, 40).map(async item => {
        try {
          const metaResponse = await fetch("https://archive.org/metadata/" + encodeURIComponent(item.identifier));
          if (!metaResponse.ok) return null;
          const meta = await metaResponse.json();
          const license = String(meta.metadata?.licenseurl || meta.metadata?.license || meta.metadata?.rights || "");
          const normalizedLicense = license.toLowerCase();
          const allowed = normalizedLicense.includes("creativecommons.org/licenses/") ||
            normalizedLicense.includes("creativecommons.org/publicdomain/") ||
            normalizedLicense.includes("public domain") ||
            normalizedLicense.includes("public-domain");
          if (!allowed) return null;
          const audio = (meta.files || []).find(file => {
            const name = String(file.name || "").toLowerCase();
            return (name.endsWith(".mp3") || name.endsWith(".m4a") || name.endsWith(".ogg")) &&
              !name.includes("__ia_thumb") && !name.includes("_spectrogram");
          });
          if (!audio) return null;
          return {
            id: item.identifier,
            title: item.title || item.identifier,
            artist: item.creator || "Internet Archive contributor",
            license,
            fileName: audio.name,
            size: audio.size || null
          };
        } catch (e) {
          return null;
        }
      }));
      const results = checked.filter(Boolean);
      setOnlineResults(results);
      if (!results.length) {
        Alert.alert("No licensed matches found", "The Archive may not have a matching MP3 with a clearly recorded free licence. Try a shorter English title or artist name, or add your own MP3 link on Home. Commercial songs need permission from the rights holder.");
      }
    } catch (error) {
      Alert.alert("Online search unavailable", "Check your internet connection and try again.");
    } finally {
      setSearching(false);
    }
  }

  async function downloadTrack(item) {
    if (downloading) return;
    setDownloading(item.id);
    try {
      await FileSystem.makeDirectoryAsync(DOWNLOAD_DIR, { intermediates: true });
      const safeName = item.fileName.split("/").pop().replace(/[^a-zA-Z0-9._-]/g, "_");
      const localUri = DOWNLOAD_DIR + item.id.replace(/[^a-zA-Z0-9_-]/g, "_") + "_" + safeName;
      const exists = await FileSystem.getInfoAsync(localUri);
      if (!exists.exists) {
        const source = "https://archive.org/download/" + encodeURIComponent(item.id) + "/" + item.fileName.split("/").map(encodeURIComponent).join("/");
        const result = await FileSystem.downloadAsync(source, localUri);
        if (result.status < 200 || result.status >= 300) throw new Error("Download failed");
      }
      const track = {
        id: "archive-" + item.id, title: item.title, artist: item.artist,
        uri: localUri, source: "Internet Archive · CC/Public Domain",
        downloaded: true, license: item.license
      };
      setTracks(old => {
        const next = old.some(t => t.id === track.id) ? old : [...old, track];
        saveDownloadedLibrary(next).catch(() => {});
        return next;
      });
      Alert.alert("Download complete", item.title + " is saved in your Tunify library for offline listening.");
    } catch (error) {
      Alert.alert("Download failed", "Please check your connection or try another track.");
    } finally {
      setDownloading("");
    }
  }

  async function chooseArtwork() {
    if (!selected) {
      Alert.alert("Choose a song first", "Play or select a track before adding its poster.");
      return;
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["image/*"], copyToCacheDirectory: true, multiple: false
      });
      if (result.canceled || !result.assets?.[0]) return;
      const artworkUri = result.assets[0].uri;
      setTracks(old => old.map(track => track.id === selected.id ? { ...track, artworkUri } : track));
    } catch (error) {
      Alert.alert("Artwork unavailable", "Please choose an image from your phone.");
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
      Alert.alert("Add your music", "Choose a phone MP3, add your own audio link, or search online music.");
      return;
    }
    if (status.playing) player.pause();
    else player.play();
  }

  function nextTrack() {
    if (tracks.length) playTrack((selectedIndex + 1 + tracks.length) % tracks.length);
  }

  function previousTrack() {
    if (!tracks.length) return;
    if (status.currentTime > 3) player.seekTo(0);
    else playTrack((selectedIndex - 1 + tracks.length) % tracks.length);
  }

  const libraryTracks = tab === "Library" ? tracks : tracks.slice(0, 8);


  if (!authReady) {
    return <SafeAreaView style={styles.safe}><StatusBar style="light" /><View style={styles.authLoading}><ActivityIndicator size="large" color="#4BBBE8" /><Text style={styles.authHint}>Preparing your TUNIFY account…</Text></View></SafeAreaView>;
  }
  if (!session) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar style="light" />
        <View style={styles.authScreen}>
          <View style={styles.authLogo}><Ionicons name="musical-notes" size={35} color="#4BBBE8" /></View>
          <Text style={styles.authBrand}>TUNIFY<Text style={styles.dot}>.</Text></Text>
          <Text style={styles.authTag}>YOUR MUSIC. YOUR WORLD.</Text>
          <Text style={styles.authTitle}>{authMode === "login" ? "Welcome back" : "Create your account"}</Text>
          <Text style={styles.authHint}>{authMode === "login" ? "Sign in to continue to your music." : "Join TUNIFY and keep your music space yours."}</Text>
          <TextInput value={email} onChangeText={setEmail} placeholder="Email address" placeholderTextColor="#7F8992" autoCapitalize="none" keyboardType="email-address" autoCorrect={false} style={styles.authInput} />
          <TextInput value={password} onChangeText={setPassword} placeholder="Password (at least 6 characters)" placeholderTextColor="#7F8992" secureTextEntry style={styles.authInput} />
          <TouchableOpacity style={styles.authPrimary} onPress={submitAuth} disabled={authBusy}>
            {authBusy ? <ActivityIndicator color="#07111A" /> : <Text style={styles.authPrimaryText}>{authMode === "login" ? "SIGN IN" : "CREATE ACCOUNT"}</Text>}
          </TouchableOpacity>
          {authMode === "login" && <TouchableOpacity onPress={resetPassword} style={styles.authTextButton}><Text style={styles.authLink}>Forgot password?</Text></TouchableOpacity>}
          {authMode === "login" && <TouchableOpacity onPress={resendConfirmation} style={styles.authTextButton} disabled={authBusy}><Text style={styles.authLink}>Resend confirmation email</Text></TouchableOpacity>}
          <TouchableOpacity onPress={() => setAuthMode(authMode === "login" ? "signup" : "login")} style={styles.authTextButton}>
            <Text style={styles.authSwitch}>{authMode === "login" ? "New to TUNIFY? " : "Already have an account? "}<Text style={styles.authLink}>{authMode === "login" ? "Create account" : "Sign in"}</Text></Text>
          </TouchableOpacity>
          <Text style={styles.authFooter}>A private music space, made for you.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>TUNIFY<Text style={styles.dot}>.</Text></Text>
          <Text style={styles.tagline}>YOUR MUSIC. YOUR WORLD.</Text>
        </View>
        <TouchableOpacity style={styles.avatar} onPress={() => Alert.alert("Your account", session.user?.email || "", [{ text: "Sign out", style: "destructive", onPress: signOut }, { text: "Close" }])}>
          <Ionicons name="add" size={23} color="#4BBBE8" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {tab === "Now Playing" ? (
          <View style={styles.nowPlaying}>
            <Text style={styles.eyebrow}>NOW PLAYING</Text>
            <TouchableOpacity activeOpacity={0.9} style={styles.artwork} onPress={chooseArtwork}>
              {selected?.artworkUri ? (
                <Image source={{ uri: selected.artworkUri }} style={styles.posterImage} resizeMode="cover" />
              ) : (
                <View style={styles.artworkRing}>
                  <View style={styles.artworkDisc}>
                    <View style={styles.artworkCenter}>
                      <Ionicons name="musical-note" size={42} color="#4BBBE8" />
                    </View>
                  </View>
                </View>
              )}
              {!selected?.artworkUri && <View style={styles.posterHint}><Ionicons name="image-outline" size={14} color="#4BBBE8" /><Text style={styles.posterHintText}>ADD SONG POSTER</Text></View>}
            </TouchableOpacity>
            <Text numberOfLines={2} style={styles.nowTitle}>{selected ? selected.title : "Choose your music"}</Text>
            <Text numberOfLines={1} style={styles.nowArtist}>{selected ? selected.artist : "Your music. Your world."}</Text>
            <View style={styles.visualizer}>
              {[18,34,25,48,30,56,23,42,18,35,52,27,44,20,34,48,24].map((height,index) => (
                <View key={index} style={[styles.visualBar,{height}]} />
              ))}
            </View>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill,{width:status.duration > 0 ? Math.min(100,(status.currentTime / status.duration) * 100) + "%" : "0%"}]} />
            </View>
            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatTime(status.currentTime)}</Text>
              <Text style={styles.timeText}>{formatTime(status.duration)}</Text>
            </View>
            <View style={styles.nowControls}>
              <TouchableOpacity onPress={previousTrack} style={styles.nowSide}><Ionicons name="play-skip-back" size={27} color="#DCEAF2" /></TouchableOpacity>
              <TouchableOpacity onPress={togglePlayback} style={styles.nowPlay}>
                <Ionicons name={status.playing ? "pause" : "play"} size={30} color="#090B0A" />
              </TouchableOpacity>
              <TouchableOpacity onPress={nextTrack} style={styles.nowSide}><Ionicons name="play-skip-forward" size={27} color="#E9EDE5" /></TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.backLibrary} onPress={() => setTab("Library")}>
              <Ionicons name="list" size={18} color="#4BBBE8" />
              <Text style={styles.backLibraryText}>YOUR PLAYLIST</Text>
            </TouchableOpacity>
          </View>
        ) : tab === "Discover" ? (
          <>
            <Text style={styles.eyebrow}>DISCOVER LEGAL FREE MUSIC</Text>
            <Text style={styles.heading}>Find your next song.</Text>
            <Text style={styles.helper}>Search Creative Commons and public-domain MP3s from the Internet Archive.</Text>
            <View style={styles.inputRow}>
              <TextInput value={query} onChangeText={setQuery} placeholder="Search songs or artists" placeholderTextColor="#7F877B" style={styles.input} returnKeyType="search" onSubmitEditing={searchOnline} />
              <TouchableOpacity style={styles.actionButton} onPress={searchOnline} disabled={searching}>
                {searching ? <ActivityIndicator color="#090B0A" /> : <Ionicons name="search" size={20} color="#090B0A" />}
              </TouchableOpacity>
            </View>
            {searching && <Text style={styles.helper}>Searching licensed music…</Text>}
            {onlineResults.map(item => (
              <View key={item.id} style={styles.result}>
                <View style={styles.trackArt}><Ionicons name="musical-note" size={21} color="#4BBBE8" /></View>
                <View style={styles.trackText}>
                  <Text numberOfLines={2} style={styles.trackTitle}>{item.title}</Text>
                  <Text numberOfLines={1} style={styles.artist}>{item.artist}</Text>
                  <Text numberOfLines={1} style={styles.license}>Creative Commons / Public Domain</Text>
                </View>
                <TouchableOpacity style={styles.downloadButton} onPress={() => downloadTrack(item)} disabled={!!downloading}>
                  {downloading === item.id ? <ActivityIndicator color="#4BBBE8" /> : <Ionicons name="download-outline" size={21} color="#4BBBE8" />}
                </TouchableOpacity>
              </View>
            ))}
            <Text style={styles.helper}>Respect each track's licence and attribution terms. Music availability depends on the uploader's metadata.</Text>
            <TouchableOpacity onPress={() => Linking.openURL("https://archive.org/details/audio")}><Text style={styles.sourceLink}>Browse Internet Archive audio ↗</Text></TouchableOpacity>
          </>
        ) : tab === "Library" ? (
          <>
            <Text style={styles.eyebrow}>YOUR COLLECTION</Text>
            <Text style={styles.heading}>Your library.</Text>
            <TouchableOpacity style={styles.search} onPress={addMusic}>
              <Ionicons name="folder-open-outline" size={19} color="#4BBBE8" />
              <Text style={styles.searchText}>Add MP3 / audio files from your phone</Text>
            </TouchableOpacity>
            {libraryTracks.length === 0 ? <View style={styles.empty}><Ionicons name="musical-notes-outline" size={34} color="#4BBBE8" /><Text style={styles.emptyTitle}>Your library starts here</Text></View> :
              libraryTracks.map((track, index) => (
                <TouchableOpacity key={track.id} style={styles.track} onPress={() => playTrack(index)}>
                  <View style={[styles.trackArt, selectedIndex === index && styles.activeArt]}><Ionicons name="musical-note" size={21} color="#4BBBE8" /></View>
                  <View style={styles.trackText}><Text numberOfLines={1} style={styles.trackTitle}>{track.title}</Text><Text style={styles.artist}>{track.downloaded ? "Downloaded · Offline ready" : track.artist}</Text></View>
                  <Ionicons name={selectedIndex === index && status.playing ? "volume-high" : "play"} size={19} color={selectedIndex === index && status.playing ? "#4BBBE8" : "#A7B19F"} />
                </TouchableOpacity>
              ))}
          </>
        ) : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRail}>
              {["For you", "Music", "Albums", "Playlists", "Offline"].map((label, index) => (
                <TouchableOpacity key={label} style={[styles.categoryChip, index === 0 && styles.categoryChipActive]} onPress={() => index === 4 ? setTab("Library") : index === 2 ? setTab("Library") : index === 3 ? setTab("Library") : index === 1 ? setTab("Discover") : setTab("Home")}>
                  <Text style={[styles.categoryText, index === 0 && styles.categoryTextActive]}>{label}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity style={styles.searchPrompt} onPress={() => setTab("Discover")}>
              <Ionicons name="search" size={19} color="#A7B4BD" />
              <Text style={styles.searchPromptText}>Search songs, artists and albums</Text>
            </TouchableOpacity>

            <Text style={styles.eyebrow}>TUNIFY SELECTS</Text>
            <Text style={styles.heading}>Your sound, your space.</Text>
            <TouchableOpacity style={styles.featureCard} onPress={() => tracks.length ? playTrack(0) : addMusic()} activeOpacity={0.9}>
              {tracks[0]?.artworkUri ? <Image source={{uri:tracks[0].artworkUri}} style={styles.featureImage} resizeMode="cover" /> : (
                <View style={styles.featureArtwork}>
                  <Ionicons name="musical-notes" size={52} color="#4BBBE8" />
                  <Text style={styles.featureArtworkWord}>TUNIFY</Text>
                </View>
              )}
              <View style={styles.featureShade}>
                <Text style={styles.featureKicker}>MADE FOR YOUR MOMENT</Text>
                <Text style={styles.featureTitle}>{tracks.length ? "Pick up where you left off" : "Start your own soundtrack"}</Text>
                <Text style={styles.featureSub}>{tracks.length ? tracks[0].title : "Add music from your phone to begin"}</Text>
                <View style={styles.featureAction}><Ionicons name="play" size={15} color="#081019" /><Text style={styles.featureActionText}>{tracks.length ? "PLAY NOW" : "ADD YOUR MUSIC"}</Text></View>
              </View>
            </TouchableOpacity>

            <View style={styles.sectionRow}>
              <Text style={styles.section}>Your rotation</Text>
              <TouchableOpacity onPress={() => setTab("Library")}><Text style={styles.seeAll}>VIEW ALL</Text></TouchableOpacity>
            </View>
            {tracks.length === 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardRail}>
                <TouchableOpacity style={styles.discoverTile} onPress={addMusic}>
                  <View style={styles.tileArtwork}><Ionicons name="folder-open" size={34} color="#4BBBE8" /></View>
                  <Text style={styles.tileTitle}>From your phone</Text><Text style={styles.tileSub}>Add your tracks</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.discoverTile} onPress={() => setTab("Discover")}>
                  <View style={[styles.tileArtwork,styles.tileArtworkAlt]}><Ionicons name="radio" size={36} color="#B8D6E5" /></View>
                  <Text style={styles.tileTitle}>Discover music</Text><Text style={styles.tileSub}>Find free music</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.discoverTile} onPress={() => setTab("Library")}>
                  <View style={[styles.tileArtwork,styles.tileArtworkThird]}><Ionicons name="headset" size={36} color="#D6DDE2" /></View>
                  <Text style={styles.tileTitle}>Your library</Text><Text style={styles.tileSub}>All in one place</Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cardRail}>
                {tracks.map((track,index) => (
                  <TouchableOpacity key={track.id} style={styles.musicTile} onPress={() => playTrack(index)}>
                    {track.artworkUri ? <Image source={{uri:track.artworkUri}} style={styles.tilePoster} resizeMode="cover" /> : <View style={styles.tilePosterFallback}><Ionicons name="musical-note" size={34} color="#4BBBE8" /></View>}
                    <Text numberOfLines={1} style={styles.tileTitle}>{track.title}</Text>
                    <Text numberOfLines={1} style={styles.tileSub}>{track.artist}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <View style={styles.sectionRow}>
              <Text style={styles.section}>Albums & tracks</Text>
              <TouchableOpacity onPress={() => setTab("Library")}><Text style={styles.seeAll}>YOUR LIBRARY</Text></TouchableOpacity>
            </View>
            {loadingLibrary ? <ActivityIndicator color="#4BBBE8" /> : tracks.length === 0 ? (
              <TouchableOpacity style={styles.emptyHomeCard} onPress={addMusic}>
                <Ionicons name="albums-outline" size={30} color="#4BBBE8" />
                <View style={styles.trackText}><Text style={styles.trackTitle}>Your collection starts here</Text><Text style={styles.artist}>Choose music from your phone</Text></View>
                <Ionicons name="chevron-forward" color="#4BBBE8" size={18} />
              </TouchableOpacity>
            ) : tracks.slice(0,5).map((track,index) => (
              <TouchableOpacity key={track.id} style={styles.track} onPress={() => playTrack(index)}>
                {track.artworkUri ? <Image source={{uri:track.artworkUri}} style={styles.trackArtImage} /> : <View style={styles.trackArt}><Ionicons name="musical-note" size={21} color="#4BBBE8" /></View>}
                <View style={styles.trackText}><Text numberOfLines={1} style={styles.trackTitle}>{track.title}</Text><Text numberOfLines={1} style={styles.artist}>{track.artist}</Text></View>
                <Ionicons name="play" size={19} color="#A7B19F" />
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.addMusicRow} onPress={addMusic}><Ionicons name="add-circle-outline" size={20} color="#4BBBE8" /><Text style={styles.addMusicText}>Add music from device</Text></TouchableOpacity>
          </>
        )}
      </ScrollView>

      <TouchableOpacity activeOpacity={0.9} style={styles.playerBar} onPress={() => setTab("Now Playing")}>
        <View style={styles.miniArt}><Ionicons name="musical-note" color="#4BBBE8" size={18} /></View>
        <View style={styles.playerText}><Text numberOfLines={1} style={styles.playerTitle}>{selected ? selected.title : "Nothing playing"}</Text><Text style={styles.artist}>{selected ? selected.artist : "Choose a song to begin"}</Text></View>
        <TouchableOpacity onPress={previousTrack} style={styles.control}><Ionicons name="play-skip-back" size={19} color="#F1F0EC" /></TouchableOpacity>
        <TouchableOpacity onPress={togglePlayback} style={styles.playButton}><Ionicons name={status.playing ? "pause" : "play"} size={22} color="#090B0A" /></TouchableOpacity>
        <TouchableOpacity onPress={nextTrack} style={styles.control}><Ionicons name="play-skip-forward" size={19} color="#F1F0EC" /></TouchableOpacity>
      </TouchableOpacity>
      <View style={styles.nav}>
        {[["Home", "home"], ["Discover", "compass"], ["Library", "library"], ["Now Playing", "disc"]].map(([item, icon]) => (
          <TouchableOpacity key={item} style={styles.navItem} onPress={() => setTab(item)}>
            <Ionicons name={icon} size={20} color={tab === item ? "#4BBBE8" : "#777E76"} />
            <Text style={[styles.navLabel, tab === item && styles.navActive]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  authLoading:{flex:1,alignItems:"center",justifyContent:"center",gap:14},
  authScreen:{flex:1,justifyContent:"center",paddingHorizontal:28},
  authLogo:{width:76,height:76,borderRadius:24,alignSelf:"center",alignItems:"center",justifyContent:"center",backgroundColor:"#122B3A",borderWidth:1,borderColor:"#31576B",marginBottom:17},
  authBrand:{color:"#F1F0EC",fontSize:32,fontWeight:"800",letterSpacing:4,textAlign:"center"},
  authTag:{color:"#84929B",fontSize:9,letterSpacing:2.5,textAlign:"center",marginTop:5,marginBottom:42},
  authTitle:{color:"#F1F0EC",fontSize:27,fontWeight:"700",textAlign:"left"},
  authHint:{color:"#8998A1",fontSize:12,lineHeight:18,marginTop:8,marginBottom:22},
  authInput:{height:54,borderRadius:13,backgroundColor:"#111922",borderWidth:1,borderColor:"#293B47",paddingHorizontal:16,color:"#F1F0EC",fontSize:14,marginBottom:12},
  authPrimary:{height:54,borderRadius:14,backgroundColor:"#4BBBE8",alignItems:"center",justifyContent:"center",marginTop:7},
  authPrimaryText:{color:"#07111A",fontSize:12,fontWeight:"900",letterSpacing:1.5},
  authTextButton:{alignItems:"center",paddingVertical:13},
  authLink:{color:"#65C7EE",fontWeight:"700"},
  authSwitch:{color:"#AAB5BC",fontSize:12},
  authFooter:{color:"#66747D",fontSize:10,textAlign:"center",marginTop:34,letterSpacing:0.5},

  safe:{flex:1,backgroundColor:"#080B10"},
  header:{paddingHorizontal:20,paddingTop:28,paddingBottom:14,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
  brand:{color:"#F1F0EC",fontSize:27,fontWeight:"700",fontFamily:"Georgia",letterSpacing:2.4},
  dot:{color:"#4BBBE8"},
  tagline:{color:"#8D969D",fontSize:8,letterSpacing:2.3,marginTop:4},
  avatar:{width:42,height:42,borderRadius:21,borderWidth:1,borderColor:"#46513B",alignItems:"center",justifyContent:"center"},
  content:{paddingHorizontal:20,paddingTop:4,paddingBottom:30},
  eyebrow:{color:"#4BBBE8",fontSize:9,letterSpacing:2.1,marginTop:18,fontWeight:"700"},
  heading:{color:"#F1F0EC",fontSize:31,lineHeight:35,fontWeight:"800",marginTop:6,marginBottom:14},
  helper:{color:"#899187",fontSize:11,lineHeight:17,marginTop:12},
  search:{minHeight:58,borderRadius:14,backgroundColor:"#121820",flexDirection:"row",alignItems:"center",paddingHorizontal:17,gap:13,borderWidth:1,borderColor:"#202B34"},
  searchText:{color:"#B2B9AE",fontSize:12},
  categoryRail:{paddingTop:5,paddingBottom:12,gap:9},
  categoryChip:{paddingHorizontal:18,paddingVertical:10,borderRadius:22,backgroundColor:"#151D25",borderWidth:1,borderColor:"#26343E"},
  categoryChipActive:{backgroundColor:"#193B4D",borderColor:"#4BBBE8"},
  categoryText:{color:"#B4BEC5",fontSize:12,fontWeight:"600"},
  categoryTextActive:{color:"#66C8F0"},
  searchPrompt:{height:46,borderRadius:24,backgroundColor:"#111922",borderWidth:1,borderColor:"#253440",flexDirection:"row",alignItems:"center",paddingHorizontal:15,gap:10,marginTop:3,marginBottom:10},
  searchPromptText:{color:"#8E9AA3",fontSize:12},
  featureCard:{height:270,borderRadius:19,overflow:"hidden",backgroundColor:"#132333",borderWidth:1,borderColor:"#2B4658",marginTop:3},
  featureImage:{width:"100%",height:"100%",position:"absolute"},
  featureArtwork:{flex:1,alignItems:"center",justifyContent:"center",backgroundColor:"#102A3A"},
  featureArtworkWord:{color:"#AFC7D4",fontSize:28,fontWeight:"800",letterSpacing:6,marginTop:14},
  featureShade:{flex:1,justifyContent:"flex-end",padding:19,backgroundColor:"rgba(3,10,17,0.48)"},
  featureKicker:{color:"#71C9ED",fontSize:9,fontWeight:"800",letterSpacing:2},
  featureTitle:{color:"#F4F3EF",fontSize:23,fontWeight:"700",fontFamily:"Georgia",marginTop:7},
  featureSub:{color:"#D1D9DE",fontSize:12,marginTop:5},
  featureAction:{alignSelf:"flex-start",flexDirection:"row",alignItems:"center",gap:7,backgroundColor:"#4BBBE8",borderRadius:20,paddingHorizontal:13,paddingVertical:9,marginTop:13},
  featureActionText:{color:"#07111A",fontSize:9,fontWeight:"900",letterSpacing:1},
  cardRail:{gap:13,paddingRight:20},
  discoverTile:{width:145},
  tileArtwork:{height:145,borderRadius:15,backgroundColor:"#152C3C",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#28485A"},
  tileArtworkAlt:{backgroundColor:"#202832"},
  tileArtworkThird:{backgroundColor:"#1C2931"},
  musicTile:{width:145},
  tilePoster:{width:145,height:145,borderRadius:15,backgroundColor:"#17232C"},
  tilePosterFallback:{width:145,height:145,borderRadius:15,backgroundColor:"#142B3B",alignItems:"center",justifyContent:"center"},
  tileTitle:{color:"#F1F0EC",fontSize:12,fontWeight:"700",marginTop:9},
  tileSub:{color:"#8998A1",fontSize:10,marginTop:4},
  emptyHomeCard:{minHeight:76,backgroundColor:"#101922",borderWidth:1,borderColor:"#263A48",borderRadius:14,padding:14,flexDirection:"row",alignItems:"center",gap:12},
  trackArtImage:{width:46,height:46,borderRadius:9,backgroundColor:"#17232C"},
  addMusicRow:{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:14},
  addMusicText:{color:"#6BC5EA",fontSize:12,fontWeight:"600"},
  sectionRow:{marginTop:18,marginBottom:10,flexDirection:"row",justifyContent:"space-between",alignItems:"center"},
  section:{color:"#E8E7E2",fontSize:16,fontWeight:"700",marginTop:16,marginBottom:9},
  seeAll:{color:"#4BBBE8",fontSize:10,letterSpacing:1,fontWeight:"800"},
  empty:{borderWidth:1,borderColor:"#28323A",borderRadius:16,padding:28,alignItems:"center",gap:12,marginTop:12,backgroundColor:"#0D1319"},
  emptyTitle:{color:"#E8E7E2",fontSize:16,fontWeight:"700"},
  emptySub:{color:"#899187",fontSize:12,textAlign:"center"},
  track:{flexDirection:"row",alignItems:"center",paddingVertical:10,gap:12},
  result:{flexDirection:"row",alignItems:"center",paddingVertical:12,gap:12,borderBottomWidth:1,borderBottomColor:"#20271E"},
  trackArt:{width:46,height:46,borderRadius:10,backgroundColor:"#171F28",alignItems:"center",justifyContent:"center"},
  activeArt:{backgroundColor:"#17405A"},
  trackText:{flex:1,minWidth:0},
  trackTitle:{color:"#E8E7E2",fontSize:13,fontWeight:"600"},
  artist:{color:"#8B9288",fontSize:10,marginTop:3},
  license:{color:"#4BBBE8",fontSize:9,marginTop:4},
  playerBar:{marginHorizontal:14,marginTop:8,marginBottom:10,backgroundColor:"#111820",borderWidth:1,borderColor:"#293B47",borderRadius:16,padding:10,flexDirection:"row",alignItems:"center",gap:9,minHeight:64},
  miniArt:{width:34,height:34,borderRadius:8,backgroundColor:"#172B38",alignItems:"center",justifyContent:"center"},
  playerText:{flex:1,minWidth:0},
  playerTitle:{color:"#F2F4EF",fontSize:11,fontWeight:"700"},
  control:{padding:4},
  playButton:{width:34,height:34,borderRadius:17,backgroundColor:"#4BBBE8",alignItems:"center",justifyContent:"center"},
  nav:{borderTopWidth:1,borderTopColor:"#202A32",backgroundColor:"#090D12",paddingTop:12,paddingBottom:22,minHeight:76,flexDirection:"row",justifyContent:"space-around",alignItems:"center"},
  navItem:{alignItems:"center",justifyContent:"center",gap:5,minWidth:65,paddingVertical:4},
  navLabel:{color:"#7D8991",fontSize:10},
  navActive:{color:"#4BBBE8",fontWeight:"700"},
  inputRow:{flexDirection:"row",alignItems:"center",gap:9,marginTop:15},
  input:{flex:1,color:"#F1F0EC",fontSize:12,minHeight:44,paddingHorizontal:12,backgroundColor:"#171B17",borderRadius:11},
  actionButton:{width:46,height:44,borderRadius:11,backgroundColor:"#4BBBE8",alignItems:"center",justifyContent:"center"},
  linkBox:{flexDirection:"row",gap:9,alignItems:"center"},
  smallAction:{width:44,height:44,borderRadius:11,backgroundColor:"#4BBBE8",alignItems:"center",justifyContent:"center"},
  discoverCard:{flexDirection:"row",alignItems:"center",gap:13,backgroundColor:"#101923",borderWidth:1,borderColor:"#263D4B",borderRadius:14,padding:16,marginTop:13},
  downloadButton:{width:38,height:38,alignItems:"center",justifyContent:"center",borderRadius:10,backgroundColor:"#172B38"},
  sourceLink:{color:"#4BBBE8",fontSize:11,marginTop:12},
  nowPlaying:{alignItems:"center",paddingTop:6,paddingBottom:24},
  artwork:{width:260,height:260,maxWidth:"100%",borderRadius:20,backgroundColor:"#101820",alignItems:"center",justifyContent:"center",marginTop:20,marginBottom:22,borderWidth:1,borderColor:"#34434D",overflow:"hidden",shadowColor:"#000000",shadowOpacity:0.35,shadowRadius:20,elevation:10},
  posterImage:{width:"100%",height:"100%",borderRadius:22},
  posterHint:{position:"absolute",bottom:9,alignSelf:"center",flexDirection:"row",alignItems:"center",gap:6,backgroundColor:"rgba(4,13,20,0.88)",paddingHorizontal:14,paddingVertical:9,borderRadius:18,borderWidth:1,borderColor:"#315B70"},
  posterHintText:{color:"#4BBBE8",fontSize:9,letterSpacing:1,fontWeight:"800"},
  artworkRing:{width:170,height:170,borderRadius:85,borderWidth:1.5,borderColor:"#176B91",alignItems:"center",justifyContent:"center",backgroundColor:"#0B1016"},
  artworkDisc:{width:130,height:130,borderRadius:65,backgroundColor:"#18242D",alignItems:"center",justifyContent:"center",borderWidth:1,borderColor:"#4BBBE8"},
  artworkCenter:{width:66,height:66,borderRadius:33,backgroundColor:"#0B1016",alignItems:"center",justifyContent:"center",borderWidth:2,borderColor:"#4BBBE8"},
  nowTitle:{color:"#F1F0EC",fontSize:21,fontWeight:"700",fontFamily:"Georgia",textAlign:"center",marginTop:8},
  nowArtist:{color:"#9AA394",fontSize:11,marginTop:7},
  visualizer:{height:48,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:4,marginTop:12,marginBottom:12},
  visualBar:{width:4,borderRadius:4,backgroundColor:"#4BBBE8",opacity:0.95},
  progressTrack:{height:4,backgroundColor:"#26323B",borderRadius:4,alignSelf:"stretch",marginTop:10},
  progressFill:{height:4,backgroundColor:"#4BBBE8",borderRadius:4},
  timeRow:{alignSelf:"stretch",flexDirection:"row",justifyContent:"space-between",marginTop:8},
  timeText:{color:"#899187",fontSize:10},
  nowControls:{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:28,marginTop:18},
  nowSide:{padding:8},
  nowPlay:{width:62,height:62,borderRadius:31,backgroundColor:"#4BBBE8",alignItems:"center",justifyContent:"center"},
  backLibrary:{flexDirection:"row",alignItems:"center",gap:8,marginTop:16,padding:8},
  backLibraryText:{color:"#4BBBE8",fontSize:10,letterSpacing:1.5,fontWeight:"800"}
});