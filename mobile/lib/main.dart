import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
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

  runApp(const BeautifyApp());
}

class BeautifyApp extends StatelessWidget {
  const BeautifyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Beautify',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        brightness: Brightness.dark,
        colorScheme: ColorScheme.fromSeed(
          seedColor: const Color(0xFFFF5D8F),
          brightness: Brightness.dark,
        ),
        scaffoldBackgroundColor: const Color(0xFF0E1116),
      ),
      home: const HomePage(initialUrl: kBeautifyUrl),
    );
  }
}
