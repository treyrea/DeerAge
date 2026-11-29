const appJson = require("./app.json");

/**
 * Meta App ID and client token are EAS environment variables, read only when
 * the native project is generated. They are not EXPO_PUBLIC_ values, so Metro
 * does not inline them into the JavaScript bundle. The config plugin still
 * writes them into the native binary, which the Meta SDK requires.
 * An empty value here omits the plugin so a build without the secrets still
 * configures. Do not put these names in eas.json.
 * isAutoInitEnabled is false: the native Meta SDK does not start at launch.
 * JavaScript initializes it only after the hunter allows tracking.
 */
function facebookPlugin() {
  const appID = process.env.FACEBOOK_APP_ID?.trim() ?? "";
  const clientToken = process.env.FACEBOOK_CLIENT_TOKEN?.trim() ?? "";
  if (!appID || !clientToken) {
    console.warn(
      "[DeerAge] FACEBOOK_APP_ID or FACEBOOK_CLIENT_TOKEN is unset. The Meta SDK is omitted from this native build.",
    );
    return null;
  }
  return [
    "react-native-fbsdk-next",
    {
      appID,
      clientToken,
      displayName: "DeerAge",
      scheme: `fb${appID}`,
      advertiserIDCollectionEnabled: false,
      autoLogAppEventsEnabled: false,
      isAutoInitEnabled: false,
    },
  ];
}

module.exports = () => {
  const facebook = facebookPlugin();
  const plugins = facebook ? [...appJson.expo.plugins, facebook] : appJson.expo.plugins;
  return {
    expo: {
      ...appJson.expo,
      plugins,
    },
  };
};
