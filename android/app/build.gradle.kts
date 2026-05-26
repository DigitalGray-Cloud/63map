plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.map63.app"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.map63.app"
        minSdk = 24
        targetSdk = 34
        versionCode = (System.getenv("APK_VERSION_CODE") ?: "2").toInt()
        versionName = System.getenv("APK_VERSION_CODE") ?: "2"
    }

    signingConfigs {
        create("release") {
            storeFile = file("keystore.jks")
            storePassword = System.getenv("KEY_STORE_PASSWORD") ?: "map63key"
            keyAlias = System.getenv("KEY_ALIAS") ?: "map63"
            keyPassword = System.getenv("KEY_PASSWORD") ?: "map63key"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
}
