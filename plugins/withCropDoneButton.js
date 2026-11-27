// Expo config plugin: makes the Android crop screen (expo-image-picker ->
// android-image-cropper) show a clear "Done" button in the top-right corner
// instead of the library's default black "Crop" text.
//
// App resources override library resources with the same name, so we only
// need to redefine the cropper's string and expo-image-picker's colour.
// Changes take effect after a native rebuild (e.g. `eas build`), not via OTA.
const { withStringsXml, withAndroidColors, AndroidConfig } = require("expo/config-plugins");

const DEFAULTS = {
  label: "Done",
  color: "#4c5345", // FloraLens dark green
};

module.exports = function withCropDoneButton(config, props = {}) {
  const { label, color } = { ...DEFAULTS, ...props };

  config = withStringsXml(config, (cfg) => {
    cfg.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: "crop_image_menu_crop", translatable: "false" }, _: label }],
      cfg.modResults
    );
    return cfg;
  });

  config = withAndroidColors(config, (cfg) => {
    cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, {
      name: "expoCropToolbarActionTextColor",
      value: color,
    });
    return cfg;
  });

  return config;
};
