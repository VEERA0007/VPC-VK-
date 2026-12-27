plugins {
    id("com.android.application") version "8.9.1"
    id("org.jetbrains.kotlin.android") version "2.1.20"
}

android {
    namespace = "com.veera.parental"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.veera.parental"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "2.9.1.1"

        buildConfigField(
            "String",
            "VEERA_PARENT_URL",
            "\"https://ais-pre-hakhm5zprt2a57ceyg7gzl-994341374433.asia-east1.run.app/?mode=parent\""
        )
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
}
