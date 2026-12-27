import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as Browser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import logo from "../assets/splash.png";
import { offerFile, tellFileFailed } from "./files";
import {
  APP_RETURN,
  fromGoogle,
  GOOGLE_CANCELLED,
  isOwnPage,
  placeOf,
  SITE_URL,
  toGoogle,
} from "./links";
import { isLight, readMessage } from "./messages";
import { pageScript } from "./page-script";
import { listVoices, say, stopTalking } from "./voices";

/** Forest, Sage's usual theme. The page tells the app when a learner has chosen another one. */
const CREAM: [number, number, number] = [233, 240, 218];

/** Pages of Sage prove with this that a message is theirs. */
const KEY = Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join("");
const SCRIPT = pageScript(KEY);

/** Some networks block an address without an answer, and the app would seem to hang. */
const PATIENCE_MS = 30_000;

void SplashScreen.preventAutoHideAsync();

export function App() {
  return (
    <SafeAreaProvider>
      <Sage />
    </SafeAreaProvider>
  );
}

/** The website, in a window of its own. */
function Sage() {
  const web = useRef<WebView<object>>(null);
  const canGoBack = useRef(false);
  const insets = useSafeAreaInsets();
  const [colour, setColour] = useState(CREAM);
  const [state, setState] = useState<"opening" | "open" | "unreachable">("opening");
  /** A new number starts the web view again. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // The opening screen below looks the same, and also shows that something is happening.
    void SplashScreen.hideAsync();
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      // False closes the app, as people expect from the first page.
      if (!canGoBack.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => {
      back.remove();
      stopTalking();
    };
  }, []);

  useEffect(() => {
    if (state !== "opening") return;
    const timer = setTimeout(() => setState("unreachable"), PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  /** Runs in the page. The parts are written as JSON, so they can never be code. */
  const callPage = (name: "setVoices" | "spoken", ...parts: unknown[]) =>
    web.current?.injectJavaScript(
      `window.sageApp?.${name}(${parts.map((part) => JSON.stringify(part)).join(",")});true;`,
    );
  const goTo = (address: string) =>
    web.current?.injectJavaScript(`location.replace(${JSON.stringify(address)});true;`);

  function restart() {
    canGoBack.current = false;
    setState("opening");
    setAttempt((count) => count + 1);
  }

  async function continueWithGoogle(address: string) {
    const result = await Browser.openAuthSessionAsync(toGoogle(address), APP_RETURN).catch(
      () => null,
    );
    const page = result?.type === "success" ? fromGoogle(result.url) : null;
    goTo(page ?? GOOGLE_CANCELLED);
  }

  function mayOpen(address: string, isWholePage: boolean) {
    const place = placeOf(address, isWholePage);
    if (place === "google") void continueWithGoogle(address);
    if (place === "outside") Linking.openURL(address).catch(() => {});
    return place === "app";
  }

  async function answerPage({ nativeEvent }: WebViewMessageEvent) {
    if (!isOwnPage(nativeEvent.url)) return;
    canGoBack.current = nativeEvent.canGoBack;
    const message = readMessage(nativeEvent.data, KEY);
    switch (message?.type) {
      case "colour":
        // Sent as soon as a page can be seen, also when it came later than expected.
        setState("open");
        return setColour(message.rgb);
      case "file":
        return offerFile(message);
      case "file-failed":
        return tellFileFailed();
      case "voices":
        return callPage("setVoices", await listVoices());
      case "speak":
        return say(message.text, message.voice, (isDone) => callPage("spoken", message.id, isDone));
      case "quiet":
        return stopTalking();
    }
  }

  const backgroundColor = `rgb(${colour.join(",")})`;
  return (
    <View
      style={[
        styles.fill,
        {
          backgroundColor,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <StatusBar style={isLight(colour) ? "dark" : "light"} />
      {/* iPhones move the page above the keyboard themselves. */}
      <KeyboardAvoidingView
        style={styles.fill}
        behavior="padding"
        enabled={Platform.OS === "android"}
      >
        <WebView<object>
          key={attempt}
          ref={web}
          source={{ uri: SITE_URL }}
          style={{ flex: 1, backgroundColor }}
          // The website can see that it is in the app.
          applicationNameForUserAgent="SageApp/1"
          injectedJavaScriptBeforeContentLoaded={SCRIPT}
          onMessage={answerPage}
          // Every address is judged by mayOpen.
          originWhitelist={["*"]}
          onShouldStartLoadWithRequest={({ url, isTopFrame }) => mayOpen(url, isTopFrame !== false)}
          setSupportMultipleWindows
          onOpenWindow={({ nativeEvent }) => {
            if (mayOpen(nativeEvent.targetUrl, true)) goTo(nativeEvent.targetUrl);
          }}
          onNavigationStateChange={(page) => {
            canGoBack.current = page.canGoBack;
          }}
          onLoadEnd={() => setState((now) => (now === "opening" ? "open" : now))}
          onError={() => setState("unreachable")}
          onRenderProcessGone={restart}
          onContentProcessDidTerminate={restart}
          // The web view's own error page is hidden behind ours.
          renderError={() => <View style={StyleSheet.absoluteFill} />}
          allowsBackForwardNavigationGestures
          allowsInlineMediaPlayback
          mediaCapturePermissionGrantType="grantIfSameHostElseDeny"
          webviewDebuggingEnabled={__DEV__}
        />
      </KeyboardAvoidingView>
      {state !== "open" && (
        <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor }]}>
          {state === "opening" ? <Opening /> : <Unreachable onRetry={restart} />}
        </View>
      )}
    </View>
  );
}

function Opening() {
  return (
    <>
      <Image source={logo} style={styles.logo} alt="" />
      <ActivityIndicator color="#183d2b" accessibilityLabel="Opening Sage" />
    </>
  );
}

function Unreachable({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.card} accessibilityLiveRegion="polite">
      <Image source={logo} style={styles.smallLogo} alt="" />
      <Text style={styles.title} accessibilityRole="header">
        Sage could not open
      </Text>
      <Text style={styles.text}>
        Check your internet connection, then try again. Everything you saved is safe.
      </Text>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { alignItems: "center", justifyContent: "center", gap: 24, padding: 16 },
  logo: { width: 120, height: 120 },
  smallLogo: { width: 56, height: 56 },
  card: {
    width: "100%",
    maxWidth: 420,
    gap: 12,
    padding: 24,
    borderRadius: 24,
    backgroundColor: "#ffffff",
  },
  title: { fontSize: 24, fontWeight: "600", color: "#14251c" },
  text: { fontSize: 16, lineHeight: 24, color: "#44544a" },
  button: {
    minHeight: 48,
    marginTop: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 999,
    backgroundColor: "#183d2b",
  },
  pressed: { opacity: 0.85 },
  buttonText: { fontSize: 16, fontWeight: "600", color: "#ffffff" },
});
