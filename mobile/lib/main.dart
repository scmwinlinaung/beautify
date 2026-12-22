import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';

import 'home_page.dart';

/// Deployed PWA URL — defaults to the production domain; override at build
/// time with --dart-define=BEAUTIFY_URL=… (empty string shows the one-off
/// URL entry screen instead).
const kBeautifyUrl = String.fromEnvironment(
  'BEAUTIFY_URL',
  defaultValue: 'https://beautify.asia',
);

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  if (!kIsWeb && Platform.isAndroid) {
    // Android WebView runs the PWA's service worker only when a
    // ServiceWorkerClient is attached. Workbox precache + the MediaPipe
    // model cache depend on it — without this every launch re-downloads
    // ~30 MB of models. Must run before the first WebView is created.
    try {
      await ServiceWorkerController.instance().setServiceWorkerClient(
            ServiceWorkerClient(shouldInterceptRequest: (request) async => null),
          );
    } catch (_) {
      // Older WebView versions without service worker support: HTTP cache
      // still applies, just slower first loads.
    }
  }

  // Dark glyphs on the light pink window (status bar / Android nav text).
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarBrightness: Brightness.light, // iOS: dark status text
    statusBarIconBrightness: Brightness.dark, // Android: dark icons
  ));

  runApp(const BeautifyApp());
}

class BeautifyApp extends StatelessWidget {
  const BeautifyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Beautify',
      debugShowCheckedModeBanner: false,
      // Light pink window matching the PWA home — no black flash or bars.
      theme: ThemeData(
        brightness: Brightness.light,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFFF5D8F),
          brightness: Brightness.light,
        ),
        scaffoldBackgroundColor: const Color(0xFFFFF5F8),
      ),
      home: const HomePage(initialUrl: kBeautifyUrl),
    );
  }
}
