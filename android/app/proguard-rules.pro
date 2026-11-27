# Keep kotlinx.serialization models & companion serializers
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.SerializationKt
-keep,includedescriptorclasses class com.bader.challenges.data.model.**$$serializer { *; }
-keepclassmembers class com.bader.challenges.data.model.** {
    *** Companion;
}
-keepclasseswithmembers class com.bader.challenges.data.model.** {
    kotlinx.serialization.KSerializer serializer(...);
}

# OkHttp & Okio
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-keepnames class okhttp3.internal.publicsuffix.PublicSuffixDatabase
