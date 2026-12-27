import { Directory, File, Paths } from "expo-file-system";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { Alert, Platform } from "react-native";

/** Where the phone's folders open. Android allows no app to use the main folder or Download. */
const DOCUMENTS = "content://com.android.externalstorage.documents/document/primary%3ADocuments";

type PageFile = { name: string; mime: string; base64: string };

/** Offers a file that a page made. iPhones have "Save to Files" in their share window. */
export function offerFile(file: PageFile) {
  if (Platform.OS === "ios") return attempt(() => share(file));
  Alert.alert(
    "Your file is ready",
    file.name,
    [
      { text: "Cancel", style: "cancel" },
      { text: "Share", onPress: () => attempt(() => share(file)) },
      { text: "Save to phone", onPress: () => attempt(() => saveInFolder(file)) },
    ],
    { cancelable: true },
  );
}

export function tellFileFailed() {
  Alert.alert("Your file could not be saved", "Check your connection and try again.");
}

async function attempt(work: () => Promise<void>) {
  try {
    await work();
  } catch (error) {
    console.warn("Could not save a file:", error);
    tellFileFailed();
  }
}

async function share({ name, mime, base64 }: PageFile) {
  if (!(await isAvailableAsync())) throw new Error("Sharing is not available");
  const folder = new Directory(Paths.cache, "shared");
  // Files shared before are no longer needed.
  if (folder.exists) folder.delete();
  folder.create();
  const file = new File(folder, name);
  file.create();
  await file.write(base64, { encoding: "base64" });
  await shareAsync(file.uri, { mimeType: mime, dialogTitle: name });
}

async function saveInFolder({ name, mime, base64 }: PageFile) {
  let folder: Directory;
  try {
    folder = await Directory.pickDirectoryAsync(DOCUMENTS);
  } catch {
    // The learner went back without choosing a folder.
    return;
  }
  await folder.createFile(name, mime).write(base64, { encoding: "base64" });
  Alert.alert("Saved", `${name} is on your phone.`);
}
