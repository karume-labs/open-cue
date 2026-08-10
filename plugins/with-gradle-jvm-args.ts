import { type ConfigPlugin, withGradleProperties } from "@expo/config-plugins";

/**
 * Patches android/gradle.properties with larger JVM heap and Metaspace limits.
 *
 * Motivation: large Expo/RN release builds (KSP annotation processing + Android Lint)
 * exhaust the default 512 MB Metaspace, causing `OutOfMemoryError: Metaspace` in
 * tasks like :expo-updates:kspReleaseKotlin and :expo-modules-core:lintVitalAnalyzeRelease.
 */
const withGradleJvmArgs: ConfigPlugin = (config) => {
  return withGradleProperties(config, (config) => {
    const props = config.modResults;

    // Remove any existing org.gradle.jvmargs entry so we don't duplicate it.
    const filtered = props.filter(
      (item) =>
        !(item.type === "property" && item.key === "org.gradle.jvmargs"),
    );

    filtered.push({
      type: "property",
      key: "org.gradle.jvmargs",
      value:
        "-Xmx4096m -XX:MaxMetaspaceSize=1g -XX:+HeapDumpOnOutOfMemoryError",
    });

    config.modResults = filtered;
    return config;
  });
};

export default withGradleJvmArgs;
